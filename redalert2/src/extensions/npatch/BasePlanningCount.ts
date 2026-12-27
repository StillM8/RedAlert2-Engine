import type {NpatchEdition} from "./Edition";

/** #169 §2.12 supplies planning entries, not a new production BuildLimit.
 * Keep one integer per registered type rather than expanding a mod-authored count. */
export interface NpatchPlanEntry { readonly sideId:string; readonly count:number }
export function readNpatchBasePlanningCounts(edition:NpatchEdition, ini:{getSection(name:string):{getString(key:string):string}|undefined},
    buildings:Iterable<string>, sides:{resolveByIndex(index:number):{id:string}|undefined}): ReadonlyMap<string,NpatchPlanEntry> {
    const plan=new Map<string,NpatchPlanEntry>();
    if(edition!=="extended-169")return plan;
    for(const name of buildings) {
        const section=ini.getSection(name); if(!section)continue;
        const index=section.getString("AIBasePlanningSide").trim();
        if(!/^\d+$/.test(index))continue;
        const side=sides.resolveByIndex(Number(index));
        if(!side)continue;
        const raw=section.getString("AIBasePlanningCount").trim();
        const value=/^\+?\d+$/.test(raw)?Number(raw):1;
        const count=Number.isSafeInteger(value)?Math.max(1,value):1;
        const limit=Number(section.getString("BuildLimit"));
        plan.set(name,{sideId:side.id,count:limit>0?Math.min(count,limit):count});
    }
    return plan;
}

/** A mission's proposed repeat may become stale between its pass and the
 * next queue update. Do not cancel another reason to build the same type. */
export function isNpatchPlanRequestFilled(target:number|undefined, name:string, player:string,
    game:{getVisibleUnits(player:string, kind:"self", filter:(o:{name:string})=>boolean):unknown[]}): boolean {
    return target!==undefined && game.getVisibleUnits(player,"self",o=>o.name===name).length>=target;
}
