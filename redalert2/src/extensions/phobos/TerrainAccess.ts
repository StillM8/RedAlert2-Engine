import { SpeedType } from "@/game/type/SpeedType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";

/** The documented ordinary controlled-unit cursor path, not a global ban on
 * attacking scenery. Terrain flags are normalized only for the selected build. */
export function isPhobosPassableTerrainMove(source: any, target: any): boolean {
    return !!target?.isTerrain?.() && target.isSpawned === true && !target.isDestroyed && !target.isDisposed &&
        target.rules?.phobosIsPassable === true &&
        source?.owner?.isAi === false && !source.rules?.spawned &&
        (source.isInfantry?.() || source.isVehicle?.()) && source.zone === ZoneType.Ground &&
        !source.rules?.naval && !source.rules?.consideredAircraft &&
        [SpeedType.Track, SpeedType.Foot, SpeedType.Wheel].includes(source.rules?.speedType);
}

/** Ordinary paid land structures only; deploy/initial spawns, wall/fence,
 * water-bound and upgrade placement keep their existing rules. */
export function canClearPhobosTerrainForPaidPlacement(building: any, terrain: any): boolean {
    return !building.wall && !building.laserFence && !building.waterBound && !building.undeploysInto &&
        !!terrain?.isTerrain?.() && terrain.isSpawned === true && !terrain.isDestroyed && !terrain.isDisposed &&
        terrain.rules?.phobosCanBeBuiltOn === true;
}
