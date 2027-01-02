import {ObjectType} from "@/engine/type/ObjectType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {captureOrdinarySuppressionStance,ORDINARY_SUPPRESSION_STANCE_KEY,selectedOrdinarySuppressionCheckpoint} from "@/game/rules/YrOrdinaryDerivedInfantryStancePolicy";
import type {WorldStateSnapshot} from "./WorldStateSnapshot";

const own=(o:any,key:string)=>!!o&&Object.prototype.hasOwnProperty.call(o,key);
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const records=(s:any):any[]=>[...(Array.isArray(s?.objects)?s.objects:[]),...(Array.isArray(s?.limboObjects)?s.limboObjects:[])];
function hasExactKeys(o:any,expected:readonly string[]):boolean {
    return !!o&&typeof o==="object"&&!Array.isArray(o)&&same(Object.keys(o).sort(),[...expected].sort());
}
function invalid(id?:unknown):never {throw Error(`Invalid or unqualified ordinary suppressed infantry stance checkpoint${id===undefined?"":" "+id}`);}
function candidateIds(game:any,state:unknown):Set<number> {
    const incoming=records(state),selected=selectedOrdinarySuppressionCheckpoint(game),ids=new Set<number>();
    for(const o of incoming){
        const offered=own(o?.core,ORDINARY_SUPPRESSION_STANCE_KEY);
        if(offered&&!selected)invalid(o?.id);
        if(offered||(selected&&o?.type===ObjectType.Infantry&&o?.core?.stance===StanceType.Prone))ids.add(o.id);
    }
    if(selected){
        // The independently replayed actor is authoritative: omitting the
        // wire field or whole row cannot bypass admission. Explicit Prone is
        // ambiguous as a saved legacy stance and has no qualified live action.
        const subjects=[...(game?.getWorld?.()?.getAllObjects?.()??[]),
            ...(game?.playerList?.getAll?.()??[]).flatMap((p:any)=>p.getOwnedObjects?.(true)??[])];
        for(const o of subjects)if(o?.isInfantry?.()&&o.stance===StanceType.Prone)ids.add(o.id);
    }
    return ids;
}
/** Semantic preflight against the actual replay-derived complete row. No
 * unknown raw stance is inferred from the effective getter or saved timer.
 * A marked row can only be restored against its actual unmutated frontier. */
export function preflightOrdinarySuppressionWorld(game:any,state:unknown,
    liveSnapshot:()=>WorldStateSnapshot,strict:boolean):Set<number> {
    const ids=candidateIds(game,state);if(!ids.size)return ids;
    if(!strict||!selectedOrdinarySuppressionCheckpoint(game)||(state as any)?.tick!==game.currentTick)invalid();
    const saved=records(state),live=liveSnapshot(),world=game.getWorld?.();
    for(const id of ids){
        if(!Number.isSafeInteger(id)||id<0||!world?.hasObjectId(id))invalid(id);
        const actor=world.getObjectById(id),proven=captureOrdinarySuppressionStance(game,actor);
        const offered=saved.filter(o=>o.id===id),actual=live.objects.filter(o=>o.id===id);
        if(!proven||offered.length!==1||actual.length!==1)invalid(id);
        const row=offered[0],marker=row.core?.[ORDINARY_SUPPRESSION_STANCE_KEY];
        if(row.spawned!==true||row.type!==ObjectType.Infantry||row.ownerIndex!==proven.ownerIndex||row.core?.stance!==StanceType.Prone||
            !hasExactKeys(marker,["version","actor","ownerIndex","underlying","effective","suppression"])||
            !hasExactKeys(marker?.suppression,["version","suppressionTicks","enabled"])||!same(marker,proven)||
            !same(actual[0].core[ORDINARY_SUPPRESSION_STANCE_KEY],proven)||!same(row,actual[0]))invalid(id);
    }
    return ids;
}
/** Both serialized envelopes can carry movement state. Check the actor's
 * exact duplicate MoveTrait wire before *either* world or extension restore;
 * pure action records (no checkpoint envelopes) continue to play normally. */
export function preflightOrdinarySuppressionResume(game:any,worldState:unknown,extensionState:unknown,
    liveSnapshot:()=>WorldStateSnapshot,validateExtension:(state:unknown)=>unknown):void {
    if(worldState===undefined&&extensionState===undefined)return;
    const ids=preflightOrdinarySuppressionWorld(game,worldState,liveSnapshot,true);
    if(!ids.size)return;
    const rows=(extensionState as any)?.moveStates;
    if(!Array.isArray(rows))invalid();
    // Structural extension validation is also early for the qualified pair;
    // it cannot fail after the world restorer has already changed the actor.
    validateExtension(extensionState);
    for(const id of ids){
        const actor=game.getWorld().getObjectById(id),entries=rows.filter((e:any)=>e?.objectId===id);
        if(entries.length!==1||!hasExactKeys(entries[0],["objectId","state"])||!actor.moveTrait?.captureState||!same(entries[0].state,actor.moveTrait.captureState()))invalid(id);
    }
}
