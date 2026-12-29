import type {NpatchEdition} from "./Edition";
import {FactoryType} from "@/game/rules/TechnoRules";

/** #169 §3.24: a paid vehicle cannot receive player selections while it is
 * still inside the land production factory which is delivering it. A
 * vehicle parked by an ordinary move, or already clear of the footprint,
 * must not be confused with the factory's unique live delivery reference. */
export function isNpatchUndeliveredFactoryVehicle(edition:NpatchEdition|undefined, unit:any, world:any):boolean {
    if (edition!=="extended-169" || !unit?.isVehicle?.() || !world?.map?.tileOccupation)
        return false;
    for(const building of unit.owner?.buildings??[]) {
        const factory=building.factoryTrait;
        if (factory?.type===FactoryType.UnitType && factory.deliveringUnit===unit &&
            factory.unitIsInsideFactory(unit,building,world)) return true;
    }
    return false;
}
