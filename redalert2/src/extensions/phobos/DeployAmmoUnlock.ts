import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";

/** Pinned Phobos v0.4.0.2 UnitDeployConvertHelpers::RemoveDeploying.
 * An absent, malformed or negative integer disables that individual bound.
 * A zero bound is authored and meaningful. The finite magazine itself is
 * existing canonical AmmoTrait state, not a second resource or timer. */
function readBound(ini: any, key: string): number {
    const raw = ini.getString(key).trim();
    const value = Number(raw);
    return /^[+-]?\d+$/.test(raw) && Number.isInteger(value) &&
        value >= -2147483648 && value <= 2147483647 ? value : -1;
}

export function rejectsPhobosDeployAmmoUnlock(unit: any, game: any): boolean {
    const rules = unit?.rules;
    if (game?.rules?.phobosEdition !== "0.4.0.2" || game?.rules?.npatchEdition !== "none" ||
        unit?.owner?.isAi !== false || !unit.isVehicle?.() || !unit.isSpawned ||
        unit.isDestroyed || unit.isDisposed || unit.isMoving || unit.onBridge ||
        unit.tileElevation !== 0 || !unit.deployerTrait || unit.transportTrait ||
        !rules?.ini?.getBool("IsSimpleDeployer", false) ||
        rules.naval || rules.consideredAircraft || rules.locomotor !== LocomotorType.Vehicle ||
        ![SpeedType.Track, SpeedType.Wheel].includes(rules.speedType) ||
        ![MovementZone.Normal, MovementZone.Crusher, MovementZone.CrusherAll, MovementZone.Destroyer].includes(rules.movementZone) ||
        rules.deployFire || rules.deploysInto || rules.undeploysInto || rules.unloadingClass ||
        rules.aresAntaresType?.convert || !unit.ammoTrait ||
        !Number.isSafeInteger(rules.ammo) || rules.ammo <= 0 ||
        !Number.isSafeInteger(unit.ammo)) return false;
    // Bunker ejection is the building's existing release path; a limboed
    // occupant is not a selected ground deployer. Conversion, transport
    // unloading and auto-deploy have their own unqualified native hooks.
    const minimum = readBound(rules.ini, "Ammo.DeployUnlockMinimumAmount");
    const maximum = readBound(rules.ini, "Ammo.DeployUnlockMaximumAmount");
    return (minimum >= 0 && unit.ammo < minimum) || (maximum >= 0 && unit.ammo > maximum);
}
