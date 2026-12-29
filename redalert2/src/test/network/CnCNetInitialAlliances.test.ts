import { expect,test } from 'bun:test';
import { independentlyBoundOptions,playAllianceMatch,playNativeAllianceMatch,playOrdinaryAllianceControl,authoredAlliedSpawn } from '../helpers/CnCNetInitialAllianceScenario';
import { projectCnCNetInitialAlliances,bindCnCNetInitialAlliances } from '../../network/cncnet/CnCNetInitialAlliances';
import { Replay } from '../../network/gamestate/Replay';
import { mkdtemp,rm,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const engineRoster=[{name:'Amber',ai:false},{name:'Blue',ai:false},{name:'@@AI1@@',ai:true}];

test('native predetermined allies persist with alliance changes disabled; independent ordinary alliance shows same initial shroud and blocked action',()=>{
    const locked={starting:[true,false,false],blueSeesAmber:true,afterBreak:true,tick:6};
    expect(playOrdinaryAllianceControl()).toEqual(locked);
    expect(playNativeAllianceMatch(authoredAlliedSpawn())).toEqual(locked);
    expect(playNativeAllianceMatch(authoredAlliedSpawn(true))).toEqual(locked);
    // Native launch permission, not a stale lobby option, determines whether
    // the player's normal ToggleAlliance action may actually break the team.
    const editable={...locked,afterBreak:false};
    expect(playOrdinaryAllianceControl(true)).toEqual(editable);
    expect(playNativeAllianceMatch(authoredAlliedSpawn(false,true))).toEqual(editable);
    const noTeams=authoredAlliedSpawn(false,true).split('[Multi1_Alliances]')[0];
    expect(playNativeAllianceMatch(noTeams)).toEqual({starting:[false,false,false],blueSeesAmber:false,afterBreak:false,tick:6});
});

test('launcher color/AI ordinal selects actual initial team and resolved roster binding, even without fixed starts',()=>{
    const first=projectCnCNetInitialAlliances(authoredAlliedSpawn());
    expect(first.houses.map(h=>[h.multi,h.humanName??h.aiIndex,h.color])).toEqual([[1,'Blue',2],[2,'Amber',5],[3,0,1]]);
    expect(first.groups).toEqual([[1,2]]);
    expect(projectCnCNetInitialAlliances(authoredAlliedSpawn(true))).toEqual(first);
    expect(bindCnCNetInitialAlliances(first,independentlyBoundOptions())).toEqual({version:1,allowChanges:false,roster:engineRoster,pairs:[[0,1]]});
    const aiTeam=authoredAlliedSpawn().replace('[Multi2_Alliances]','[Multi3_Alliances]').replace('HouseAllyOne=1','HouseAllyOne=2');
    const aiPlan=projectCnCNetInitialAlliances(aiTeam.replace('Multi1=5','Multi1=-2'));
    expect(aiPlan.groups).toEqual([[1,3]]);
    expect(bindCnCNetInitialAlliances(aiPlan,independentlyBoundOptions()).pairs).toEqual([[1,2]]);
    expect(playNativeAllianceMatch(aiTeam)).toMatchObject({starting:[false,true,false],afterBreak:false});
    const hole=independentlyBoundOptions();
    hole.aiPlayers=[undefined,hole.aiPlayers[0]];
    expect(bindCnCNetInitialAlliances(aiPlan,hole).roster[2]).toEqual({name:'@@AI2@@',ai:true});
    const missing=independentlyBoundOptions();
    missing.humanPlayers[0].name='Mismatched';
    expect(()=>bindCnCNetInitialAlliances(first,missing)).toThrow('roster');
});

test('arbitrary directed, nonclique, malformed, self, duplicate and out-of-roster links are rejected',()=>{
    const s=authoredAlliedSpawn();
    expect(()=>projectCnCNetInitialAlliances(s.split('[Multi2_Alliances]')[0])).toThrow('Non-clique');
    const chain=s.replace('[Multi2_Alliances]\nHouseAllyOne=0','[Multi2_Alliances]\nHouseAllyOne=0\nHouseAllyTwo=2')+'[Multi3_Alliances]\nHouseAllyOne=1';
    expect(()=>projectCnCNetInitialAlliances(chain)).toThrow('Non-clique');
    expect(()=>projectCnCNetInitialAlliances(s.replace('HouseAllyOne=1','HouseAllyOne=0'))).toThrow('Self');
    expect(()=>projectCnCNetInitialAlliances(s.replace('HouseAllyOne=1','HouseAllyOne=1\nHouseAllyTwo=1'))).toThrow('duplicate');
    expect(()=>projectCnCNetInitialAlliances(s.replace('HouseAllyOne=1','HouseAllyOne=9'))).toThrow('target');
    expect(()=>projectCnCNetInitialAlliances(s+'[Multi4_Alliances]\nHouseAllyOne=0')).toThrow('Unexpected');
    expect(()=>projectCnCNetInitialAlliances(s+'[Multi9_Alliances]\nHouseAllyOne=0')).toThrow('Invalid alliance house');
    expect(()=>projectCnCNetInitialAlliances(s.replace('HouseAllyOne=1','HouseAllyNine=1'))).toThrow('Unexpected');
    expect(()=>projectCnCNetInitialAlliances(s.replace('AlliesAllowed=false','AlliesAllowed=maybe'))).toThrow('flag');
    expect(projectCnCNetInitialAlliances(s.replace('AlliesAllowed=false','')).allowChanges).toBe(false);
    expect(projectCnCNetInitialAlliances(s.replace('HouseAllyOne=1','HouseAllyOne=1\nHouseAllyTwo=-1')).groups).toEqual([[1,2]]);
});
test('runtime rejects invalid native setup instead of accidentally forming partially applied alliances',()=>{
    const opts=independentlyBoundOptions();
    for(const pairs of [[[0,1],[0,1]],[[0,1],[0,3]],[[1,0]],[[1,1]]]) {
        expect(()=>playAllianceMatch({...opts,cncNetInitialAlliances:{version:1,allowChanges:false,roster:engineRoster,pairs:pairs as [number,number][]}},false,true)).toThrow('Invalid native initial alliance pair');
    }
});

test('native alliance roster and pair plan survives project replay serialization and rejects stale reordered options',()=>{
    const opts=independentlyBoundOptions();
    opts.cncNetInitialAlliances=bindCnCNetInitialAlliances(projectCnCNetInitialAlliances(authoredAlliedSpawn()),opts);
    const replay=new Replay();replay.gameOpts=opts;
    const loaded=new Replay();loaded.unserialize(replay.serialize());
    expect(loaded.gameOpts.cncNetInitialAlliances).toEqual(opts.cncNetInitialAlliances);
    expect(playAllianceMatch(loaded.gameOpts,false,true)).toMatchObject({starting:[true,false,false],afterBreak:true});
    loaded.gameOpts.humanPlayers.reverse();
    expect(()=>playAllianceMatch(loaded.gameOpts,false,true)).toThrow('roster no longer matches');
});

test('local CLI compares semantic initial alliance groups without leaking player labels, returns 0, 1 or 2',async()=>{
    const root=await mkdtemp(join(tmpdir(),'ra2-native-alliances-'));
    try {
        const paths=[join(root,'first.ini'),join(root,'second.ini')];
        await writeFile(paths[0],authoredAlliedSpawn());
        await writeFile(paths[1],authoredAlliedSpawn(true));
        const run=async()=>{
            const p=Bun.spawn([process.execPath,new URL('../../../scripts/qualify-cncnet-replay.ts',import.meta.url).pathname,
                'initial-alliance-compare',...paths],{stdout:'pipe',stderr:'pipe'});
            return {code:await p.exited,out:await new Response(p.stdout).text(),err:await new Response(p.stderr).text()};
        };
        const yes=await run();expect(yes.code).toBe(0);expect(JSON.parse(yes.out)).toMatchObject({housesCompared:3,differences:[]});
        expect(yes.out).not.toContain('Amber');
        await writeFile(paths[1],authoredAlliedSpawn(true,true));
        const no=await run();expect(no.code).toBe(1);expect(JSON.parse(no.out).differences).toEqual(['alliance-change permission']);
        await writeFile(paths[1],authoredAlliedSpawn(true).split('[Multi2_Alliances]')[0]);
        const bad=await run();expect(bad.code).toBe(2);expect(bad.out).toBe('');expect(bad.err).toContain('Non-clique');
    } finally {await rm(root,{recursive:true,force:true});}
},15000);
