import { DeathType } from "@/game/gameobject/common/DeathType";

/**
 * Antares sabotage support.
 *
 * An infantry with `Saboteur=yes` infiltrates a building instead of capturing
 * it and disables the building. Antares decides whether the building may be
 * sabotaged with `BuildingTypeExt::IsSabotagable`:
 *
 *   civ_occupiable   = type->CanBeOccupied && type->TechLevel == -1
 *   default_sabotable = type->CanC4 && !civ_occupiable
 *   immune            = ImmuneToSaboteurs.Get(!default_sabotable)
 *
 * So a building is sabotageable by default when it accepts C4 and is not a
 * civilian-occupiable building, and `ImmuneToSaboteurs=yes` always makes it
 * immune.
 */
export function isAresBuildingSabotagable(buildingRules: {
    canC4?: boolean;
    canBeOccupied?: boolean;
    techLevel?: number;
    aresBuilding?: { immuneToSaboteurs?: boolean };
} | undefined): boolean {
    if (!buildingRules) {
        return false;
    }
    const civOccupiable = !!buildingRules.canBeOccupied && buildingRules.techLevel === -1;
    const defaultSabotagable = !!buildingRules.canC4 && !civOccupiable;
    const immune = buildingRules.aresBuilding?.immuneToSaboteurs ?? !defaultSabotagable;
    return !immune;
}

/**
 * Sabotage a building.
 *
 * The building is taken out of service: it is destroyed the way a demolition
 * destroys it, so it leaves the map without granting the saboteur ownership.
 */
export function applyAresSabotage(saboteur: any, building: any, game: any): boolean {
    if (!building || building.isDestroyed) {
        return false;
    }
    if (!isAresBuildingSabotagable(building.rules)) {
        return false;
    }
    building.deathType = DeathType.Demolish;
    game.destroyObject(building, { player: saboteur?.owner, obj: saboteur }, true);
    return true;
}
