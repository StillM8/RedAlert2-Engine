import { ObjectType } from "@/engine/type/ObjectType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";

/** Native Phobos Parser<bool> recognizes the first 1/T/Y or 0/F/N.
 * Invalid/absent keys leave the default false; do not inherit unrelated
 * engine boolean aliases such as "on". */
function includeSpawns(rules: any): boolean {
    const first = rules?.ini?.getString("Promote.IncludeSpawns").trim()[0]?.toUpperCase();
    return first === "1" || first === "T" || first === "Y";
}

function ordinaryPromotionRoute(unit: any): boolean {
    const r = unit?.rules;
    return !!r && !!unit.veteranTrait && r.trainable === true &&
        !unit.isDestroyed && !unit.isDisposed && !unit.isCrashing &&
        !unit.transportTrait && !r.passengers && !r.aresAntaresType?.convert &&
        !r.aresPromotionType?.veteranType && !r.aresPromotionType?.eliteType;
}

// These promotion effects create or mutate extra traits in the ordinary
// HandlePromotion path. This floor is not a second promotion event or an
// inferred special-ability/conversion implementation.
const specialPromotionAbilities = [
    VeteranAbility.CLOAK, VeteranAbility.EXPLODES, VeteranAbility.RADAR_INVISIBLE,
    VeteranAbility.SENSORS, VeteranAbility.FEARLESS, VeteranAbility.C4,
    VeteranAbility.GUARD_AREA, VeteranAbility.CRUSHER,
];

/** Pinned SpawnManagerClass_AI_PromoteSpawns raises a lower normalized
 * veterancy value, not a child's raw XP and not kill attribution. This
 * bounded branch uses only the live manager's actual ordinary stored or
 * linked aircraft, including newly regenerated aircraft. No independent
 * roster, XP counter, timer, native animation or save codec is introduced. */
export function applyPhobosSpawnVeterancyFloor(
    parent: any, spawns: readonly any[], storage: readonly any[], world: any,
): void {
    const rules = parent?.rules;
    const gameRules = world?.rules;
    if (gameRules?.phobosEdition !== "0.4.0.2" || gameRules?.npatchEdition !== "none" ||
        parent?.owner?.isAi !== false || !parent.isVehicle?.() ||
        !parent.isSpawned || parent.zone !== ZoneType.Ground || parent.onBridge ||
        parent.tileElevation !== 0 || !ordinaryPromotionRoute(parent) || !includeSpawns(rules) ||
        rules.naval || rules.consideredAircraft || rules.locomotor !== LocomotorType.Vehicle ||
        ![SpeedType.Track, SpeedType.Wheel].includes(rules.speedType) ||
        ![MovementZone.Normal, MovementZone.Crusher, MovementZone.CrusherAll, MovementZone.Destroyer].includes(rules.movementZone) ||
        !rules.spawns) return;
    const floor = parent.veteranTrait.getNormalizedPhobosSpawnVeterancy?.();
    if (floor === undefined || floor <= 0) return;
    const childType = gameRules.getObject(rules.spawns, ObjectType.Aircraft);
    for (const child of spawns) {
        const r = child?.rules;
        if (!ordinaryPromotionRoute(child) || child.owner !== parent.owner || !child.isAircraft?.() ||
            r !== childType || !r.spawned || r.missileSpawn || r.aresCustomMissile?.custom ||
            r.locomotor !== LocomotorType.Aircraft || r.speedType !== SpeedType.Winged ||
            r.movementZone !== MovementZone.Fly || !r.landable || r.airportBound || r.carryall ||
            r.spawns || r.weaponCount || !child.spawnLinkTrait ||
            specialPromotionAbilities.some(ability => r.veteranAbilities?.has(ability) || r.eliteAbilities?.has(ability))) continue;
        // A newly created (or returned) manager-owned storage member is
        // real even before a visible launch. Otherwise require the current
        // active link; a stale external reference must never get a floor.
        const stored = storage.includes(child) && !child.isSpawned && !!child.limboData;
        const linked = child.isSpawned && child.spawnLinkTrait.getParent() === parent;
        if (stored || linked) child.veteranTrait.raisePhobosSpawnVeterancyFloor?.(floor);
    }
}
