import type {WeaponRules} from "@/game/rules/WeaponRules";
import type {ProjectileRules} from "@/game/rules/ProjectileRules";
import type {WarheadRules} from "@/game/rules/WarheadRules";
import {Coords} from "@/game/Coords";
import {ParadropTask} from "@/game/gameobject/task/ParadropTask";
import {StanceType} from "@/game/gameobject/infantry/StanceType";

/** Extended #169 B48, bounded to the proven ordinary positive-spread
 * ShrapnelWeapon child. Private provenance is supplied by its real
 * Projectile.createShrapnel path; a direct hit sharing the same warhead is
 * not a child. Special impact effects and mixed profiles are held. */
export function qualifiesNpatchOrdinaryShrapnelImpact(
    weapon:WeaponRules,projectile:ProjectileRules,warhead:WarheadRules,damage:number,
):boolean{
    if(!Number.isFinite(damage)||damage<=0||!Number.isFinite(weapon.damage)||weapon.damage<=0||
        !Number.isFinite(warhead.cellSpread)||warhead.cellSpread<=0||
        !Number.isFinite(warhead.percentAtMax)||warhead.percentAtMax<=0||
        !warhead.hasOnlyNonnegativeFiniteVerses?.())return false;
    if(weapon.isSonic||weapon.useFireParticles||weapon.ambientDamage||weapon.isLaser||
        weapon.isMagBeam||weapon.isRadBeam||weapon.isElectricBolt||weapon.aresWeaponVisuals?.waveIsLaser||
        weapon.aresWeaponVisuals?.waveIsBigLaser||weapon.useSparkParticles||weapon.radLevel||weapon.anim?.length||
        weapon.areaFire||weapon.limboLaunch||weapon.spawner||weapon.suicide||weapon.aresChronoPrison)return false;
    if(!projectile.inviso||!projectile.isAntiGround||projectile.isAntiAir||
        projectile.arcing||projectile.inaccurate||projectile.flakScatter||projectile.vertical||
        projectile.proximity||projectile.ranged||projectile.airburst||projectile.airburstWeapon||
        projectile.splits||projectile.shrapnelCount||projectile.shrapnelWeapon||projectile.attachedSystem)return false;
    if(warhead.allowZeroDamage||warhead.aresAttachEffect||warhead.aresExtension||
        warhead.animList?.length||warhead.preImpactAnim||warhead.infDeathAnim||warhead.infDeath||
        warhead.rippleRadius!==0||warhead.flashDuration>0||warhead.npatchFlatExplosion||
        warhead.npatchImpactRipple||warhead.npatchCameraShake||warhead.npatchBunkerPenetrationLevel||
        warhead.sonic||warhead.parasite||warhead.ivanBomb||warhead.bombDisarm||
        warhead.mindControl||warhead.isLocomotor||warhead.airstrike||warhead.psychedelic||
        warhead.temporal||warhead.makesDisguise||warhead.electricAssault||warhead.nukeMaker||
        warhead.causesDelayKill||warhead.culling||warhead.rocker||warhead.radiation||
        warhead.psychicDamage||warhead.emEffect||warhead.empDuration||warhead.ironCurtainDuration||
        warhead.paralyzes||warhead.killDriver||warhead.sonarDuration||warhead.disableWeaponsDuration||
        warhead.relativeDamage||warhead.relativeDamageBuildings||warhead.relativeDamageAircraft||
        warhead.relativeDamageInfantry||warhead.relativeDamageVehicles||warhead.relativeDamageTerrain||
        warhead.wallAbsoluteDestroyer||warhead.wall||warhead.wood||
        warhead.phobosShieldBreak||warhead.phobosShieldPenetrate||
        warhead.phobosShieldBreakTypes?.length||warhead.phobosShieldAffectTypes?.length||
        warhead.phobosShieldPenetrateTypes?.length||warhead.phobosShieldHitLimits||
        warhead.phobosShieldAbsorbPercent!==undefined||warhead.phobosShieldPassPercent!==undefined)return false;
    return true;
}

/** The live parachute lifecycle, not ZoneType (ordinary dropping infantry
 * can still use Ground). Only the proven flat, unbridged zero-level terrain
 * admits this correction; elevated and ramp/bridge geometry stay held.
 * World Y relative to the actual surface is unrounded, unlike the derived
 * tileElevation value near the last positive-height tick. */
export function isNpatchDescendingInfantry(object:any):boolean{
    const tile=object?.tile;
    if(!tile||tile.z!==0||tile.rampType!==0||tile.onBridgeLandType!==undefined||object.onBridge===true)return false;
    const height=object.position?.worldPosition?.y-Coords.tileHeightToWorld(tile.z);
    return object.isInfantry?.()===true && object.isSpawned===true &&
        !object.isDestroyed&&!object.isDisposed&&!object.isCrashing &&
        object.stance===StanceType.Paradrop &&
        object.unitOrderTrait?.getCurrentTask?.() instanceof ParadropTask &&
        Number.isFinite(height) && height>0;
}

/** Warhead's ordinary positive-spread interpolation lies between body
 * damage and its PercentAtMax endpoint. Hold any signed, nonfinite or
 * potentially sub-one (zero-HP/flash-only) victim route. */
export function isPositiveNpatchShrapnelBodyDamage(bodyDamage:number,percentAtMax:number):boolean {
    const atMax=bodyDamage*percentAtMax;
    return Number.isFinite(bodyDamage)&&Number.isFinite(atMax)&&Math.min(bodyDamage,atMax)>=1;
}
