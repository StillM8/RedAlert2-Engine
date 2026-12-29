/** Offline XNA 2.12.10 AllianceHolder / yr-patches 326e828 projection.
 * The normal launcher writes symmetric team cliques, not arbitrary directed
 * alliances. Anything outside that bounded source contract is inconclusive. */
import { inspectCnCNetLaunch } from './CnCNetLaunchCheck';
import { projectResolvedCnCNetHouses, type ResolvedCnCNetHouse } from './CnCNetFixedSpawnPlan';
import type { GameOpts,CnCNetInitialAllianceSetup } from '@/game/gameopts/GameOpts';
import { OBS_COUNTRY_ID } from '@/game/gameopts/constants';

export interface CnCNetInitialAlliancePlan {
    houses: ResolvedCnCNetHouse[];
    groups: number[][]; // each group uses one-based MultiN identifiers, not engine indexes
    allowChanges: boolean;
}
export function projectCnCNetInitialAlliances(spawnIni:string): CnCNetInitialAlliancePlan {
    const launch=inspectCnCNetLaunch(spawnIni);
    const houses=projectResolvedCnCNetHouses(launch);
    const edges=houses.map(()=>new Set<number>());
    for(const [key,raw] of launch.houseSettings) {
        if(!/^\[multi[1-8]_alliances\]/.test(key)) continue;
        const match=/^\[multi([1-8])_alliances\]\.houseally(one|two|three|four|five|six|seven|eight)$/.exec(key);
        if(!match || +match[1]>houses.length) throw new Error('Unexpected native initial alliance field.');
        if(raw==='-1') continue; // native absent/default sentinel is ignored
        if(!/^\d+$/.test(raw) || !Number.isSafeInteger(+raw) || +raw>=houses.length)
            throw new Error('Invalid native alliance target house index.');
        const from=+match[1]-1,to=+raw;
        if(from===to || edges[from].has(to)) throw new Error('Self or duplicate native alliance target.');
        edges[from].add(to);
    }
    // Treat XNA team output as cliques. Native arbitrary directed links might
    // be meaningful, but our engine's symmetric alliances cannot represent them.
    const visited=new Set<number>(),groups:number[][]=[];
    for(let i=0;i<edges.length;i++) {
        if(visited.has(i)) continue;
        const group=[i,...edges[i]].sort((a,b)=>a-b);
        for(const member of group) {
            if(visited.has(member) || edges[member].size!==group.length-1 ||
                group.some(other=>other!==member&&!edges[member].has(other)))
                throw new Error('Non-clique native alliances cannot be represented safely.');
            visited.add(member);
        }
        if(group.length>1) groups.push(group.map(id=>id+1));
    }
    const permission=launch.extraSettings.get('alliesallowed');
    // Native LoadSpawn defaults to false when the key is absent.
    let allowChanges=false;
    if(permission!==undefined) {
        if(/^(yes|true|1)$/i.test(permission)) allowChanges=true;
        else if(!/^(no|false|0)$/i.test(permission)) throw new Error('Invalid native AlliesAllowed flag.');
    }
    return {houses,groups,allowChanges};
}

/** Project native MultiN to the explicitly provided engine roster. Country
 * and palette-index correspondence are package-specific and NOT inferred by
 * this binding. AI ordinals must be preserved by the caller's game options.
 * Canonical PlayerList order is humans then defined AI roster entries. */
export function bindCnCNetInitialAlliances(plan:CnCNetInitialAlliancePlan,opts:GameOpts): CnCNetInitialAllianceSetup {
    const humans=opts.humanPlayers;
    const ai=opts.aiPlayers.flatMap((p,i)=>p==null?[]:[{p,originalIndex:i}]);
    const roster=[
        ...humans.map(p=>({name:p.name,ai:false})),
        ...ai.map(({originalIndex})=>({name:`@@AI${originalIndex+1}@@`,ai:true})),
    ];
    if([...humans,...ai.map(x=>x.p)].some(p=>!p || p.countryId===OBS_COUNTRY_ID) ||
        new Set(roster.map(p=>p.name)).size!==roster.length ||
        plan.houses.length!==humans.length+ai.length)
        throw new Error('Engine roster does not bind uniquely to native houses.');
    const used=new Set<number>();
    const resolved=new Map<number,number>();
    for(const h of plan.houses) {
        const index=h.humanName!==undefined?humans.findIndex(p=>p.name===h.humanName):
            h.aiIndex!==undefined && Number.isSafeInteger(h.aiIndex) && h.aiIndex>=0 && h.aiIndex<ai.length
                ? humans.length+h.aiIndex : -1;
        if(index<0 || used.has(index) || resolved.has(h.multi))
            throw new Error('Engine roster does not bind uniquely to native houses.');
        used.add(index);resolved.set(h.multi,index);
    }
    const pairs:[number,number][]=[];
    for(const group of plan.groups) {
        for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){
            const a=resolved.get(group[i]),b=resolved.get(group[j]);
            if(a===undefined || b===undefined || a===b)throw new Error('Invalid native alliance group binding.');
            pairs.push(a<b?[a,b]:[b,a]);
        }
    }
    pairs.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    return {version:1,allowChanges:plan.allowChanges,roster,pairs};
}
