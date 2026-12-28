import type {WeaponRules} from "@/game/rules/WeaponRules";
import type {ProjectileRules} from "@/game/rules/ProjectileRules";
import type {WarheadRules} from "@/game/rules/WarheadRules";

/** Antares Parser<bool>::TryParse examines the initial char. Absent or
 * unrecognized input leaves its Nullable flag unset; ordinary fire retains
 * existing damage unless an actual false value was supplied. */
export function parseAresApplyDamage(raw: unknown): boolean | undefined {
    if (typeof raw !== "string") return undefined;
    const first = raw.trim().charAt(0).toUpperCase();
    if (first === "1" || first === "T" || first === "Y") return true;
    if (first === "0" || first === "F" || first === "N") return false;
    return undefined;
}

interface OrdinaryShotContext {
    ordinaryProfiles: boolean;
    ownPrimaryOrSecondary: boolean;
    ordinaryGroundVehiclePair: boolean;
}

/** Bounded ordinary direct damage opt-out. Native also has special weapon
 * defaults and effects that require separate qualification. Don't change
 * those paths, even when such a weapon explicitly authors the same key. */
export function suppressAresOrdinaryShotDamage(
    weapon: WeaponRules, projectile: ProjectileRules, warhead: WarheadRules, context: OrdinaryShotContext,
): boolean {
    if (weapon.aresApplyDamage !== false || !context.ordinaryProfiles ||
        !context.ownPrimaryOrSecondary || !context.ordinaryGroundVehiclePair ||
        !Number.isFinite(weapon.damage) || weapon.damage <= 0) return false;
    if (weapon.isSonic || weapon.useFireParticles || weapon.ambientDamage || weapon.isLaser ||
        weapon.isMagBeam || weapon.isRadBeam || weapon.isElectricBolt || weapon.aresWeaponVisuals?.waveIsLaser ||
        weapon.aresWeaponVisuals?.waveIsBigLaser || weapon.useSparkParticles || weapon.radLevel ||
        weapon.areaFire || weapon.limboLaunch || weapon.spawner || weapon.suicide ||
        weapon.aresChronoPrison) return false;
    // The independent authored gates prove only invisible direct and finite
    // simple tracking projectiles. Do not assume spread/fanout or other
    // delivery types are equivalent to those.
    if (!projectile.isAntiGround || projectile.isAntiAir ||
        !(projectile.inviso || projectile.iniRot === 1) || projectile.arcing || projectile.inaccurate ||
        projectile.flakScatter || projectile.vertical || projectile.proximity || projectile.ranged ||
        projectile.airburst || projectile.airburstWeapon || projectile.splits ||
        projectile.shrapnelCount || projectile.shrapnelWeapon || projectile.attachedSystem) return false;
    // Allow plain conventional body damage only. No change to named/special
    // detonation, delayed kills, area spread, animations or status effects.
    if (warhead.cellSpread !== 0 || warhead.allowZeroDamage || warhead.aresAttachEffect ||
        warhead.aresExtension || warhead.animList?.length || warhead.preImpactAnim ||
        warhead.rippleRadius !== 0 || warhead.flashDuration > 0 ||
        warhead.sonic || warhead.parasite || warhead.ivanBomb || warhead.bombDisarm ||
        warhead.mindControl || warhead.isLocomotor || warhead.airstrike || warhead.psychedelic ||
        warhead.temporal || warhead.makesDisguise || warhead.electricAssault || warhead.nukeMaker ||
        warhead.causesDelayKill || warhead.culling || warhead.rocker || warhead.radiation ||
        warhead.psychicDamage || warhead.emEffect || warhead.empDuration || warhead.ironCurtainDuration ||
        warhead.paralyzes || warhead.killDriver || warhead.sonarDuration || warhead.disableWeaponsDuration ||
        warhead.relativeDamage || warhead.relativeDamageBuildings || warhead.relativeDamageAircraft ||
        warhead.relativeDamageInfantry || warhead.relativeDamageVehicles || warhead.relativeDamageTerrain ||
        warhead.wallAbsoluteDestroyer || warhead.wall || warhead.wood ||
        warhead.phobosShieldBreak || warhead.phobosShieldPenetrate ||
        warhead.phobosShieldBreakTypes?.length || warhead.phobosShieldAffectTypes?.length ||
        warhead.phobosShieldPenetrateTypes?.length || warhead.phobosShieldHitLimits ||
        warhead.phobosShieldAbsorbPercent !== undefined || warhead.phobosShieldPassPercent !== undefined)
        return false;
    return true;
}
