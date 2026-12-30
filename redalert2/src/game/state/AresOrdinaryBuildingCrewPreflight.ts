import {ObjectType} from "@/engine/type/ObjectType";
import {ORDINARY_BUILDING_CREW_STATE_KEY,readOrdinaryBuildingCrewRules} from "@/extensions/ares/AresOrdinaryBuildingCrew";
import type {WorldStateSnapshot} from "./WorldStateSnapshot";

/** Strict admission of the independently replayed exact ordinary crew
 * frontier. A forged/omitted provenance cannot silently turn a captured
 * structure into an original-owner structure. No unrelated trait rules. */
export function preflightOrdinaryBuildingCrew(parsed:WorldStateSnapshot,game:any,resolve:(id:number)=>any,strict:boolean):void {
    if(!strict)return;
    for(const state of [...parsed.objects,...parsed.limboObjects]){
        const recorded=state.traits.filter(t=>t.key===ORDINARY_BUILDING_CREW_STATE_KEY);
        if(state.type!==ObjectType.Building){
            if(recorded.length)throw Error("Invalid Ares ordinary building crew provenance object");
            continue;
        }
        const actual=resolve(state.id),trait=actual?.aresOrdinaryBuildingCrewTrait;
        const type=actual?.rules??(game.rules?.hasObject?.(state.name,ObjectType.Building)?game.rules.getObject(state.name,ObjectType.Building):undefined);
        const admitted=readOrdinaryBuildingCrewRules(type,game.rules);
        if(!admitted&&!trait&&!recorded.length)continue;
        if(!admitted||!trait||actual.name!==state.name||actual.owner?.playerListIndex!==state.ownerIndex||!state.spawned||!actual.isSpawned||recorded.length!==1)
            throw Error("Missing or unrelated Ares ordinary building crew provenance");
        trait.validateState(recorded[0].state);
        const live=trait.captureState(),saved=recorded[0].state as typeof live;
        if(saved.version!==live.version||saved.phase!==live.phase)throw Error("Ares ordinary building crew provenance does not match replayed owner history");
    }
}
