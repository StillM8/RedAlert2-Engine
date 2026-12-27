import { WeaponType } from "@/game/WeaponType";

/** Authored ordinary ground-weapon cost only. Aircraft and the engine's
 * transport proxy/death paths retain their existing cycle-based behavior. */
export function authoredWeaponAmmo(owner: any, weapon: any): number | undefined {
    if (!weapon || owner?.isAircraft?.() || weapon.type === WeaponType.DeathWeapon ||
        owner?.openToppedTrait?.isPassengerWeapon?.(weapon)) return undefined;
    return weapon.rules?.ammoCost;
}

export function weaponHasAmmo(owner: any, weapon: any): boolean {
    const count = owner?.ammoTrait?.ammo ?? owner?.ammo;
    return count === undefined || count < 0 || count >= (authoredWeaponAmmo(owner, weapon) ?? 1);
}

/** An explicit feature opts the ordinary order path into waiting instead of
 * its legacy cancel-at-empty behavior. Do not alter aircraft exit/docking. */
export function hasManagedGroundAmmo(owner: any, weapon: any): boolean {
    if (owner?.isAircraft?.()) return false;
    const fallback = owner?.rules?.aresUnit?.reload?.noAmmoWeapon;
    return authoredWeaponAmmo(owner, weapon) !== undefined ||
        !!owner?.rules?.groundAmmoReload || fallback === 0 || fallback === 1;
}
