import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";

/** The qualified syntax is an entire signed decimal int32. Keep invalid
 * distinct from -1, which is a valid AddOnDeploy amount. */
function readInt32(ini: any, key: string): number | undefined {
    const raw = ini.getString(key).trim();
    const value = Number(raw);
    return /^[+-]?\d+$/.test(raw) && Number.isInteger(value) &&
        value >= -2147483648 && value <= 2147483647 ? value : undefined;
}

function ordinaryDeployAmmoRules(unit: any, game: any) {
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
        !Number.isSafeInteger(unit.ammo)) return undefined;
    return rules;
}

export function rejectsPhobosDeployAmmoUnlock(unit: any, game: any): boolean {
    const rules = ordinaryDeployAmmoRules(unit, game);
    if (!rules) return false;
    // Bunker ejection is the building's existing release path; a limboed
    // occupant is not a selected ground deployer. Conversion, transport
    // unloading and auto-deploy have their own unqualified native hooks.
    const minimum = readInt32(rules.ini, "Ammo.DeployUnlockMinimumAmount") ?? -1;
    const maximum = readInt32(rules.ini, "Ammo.DeployUnlockMaximumAmount") ?? -1;
    return (minimum >= 0 && unit.ammo < minimum) || (maximum >= 0 && unit.ammo > maximum);
}

/** Called only at a real player-order toggle, not when previewing, placing
 * an order, auto-undeploying, morphing, or restoring state. AmmoTrait owns
 * both the finite clamp and the reload clock. */
export function applyPhobosDeployAmmoDelta(unit: any, game: any): void {
    const rules = ordinaryDeployAmmoRules(unit, game);
    if (!rules) return;
    const delta = readInt32(rules.ini, "Ammo.AddOnDeploy");
    if (delta !== undefined && delta !== 0) unit.ammoTrait.ammo = unit.ammo + delta;
}
