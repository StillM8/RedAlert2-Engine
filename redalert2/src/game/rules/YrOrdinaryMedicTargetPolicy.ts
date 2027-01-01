import type {MultiEngineerPolicy} from "./MultiEngineerPolicy";
import {isMountedStockYrLegacyProfile,type YrAreaArmorProfile} from "./YrOrdinaryAreaArmorPolicy";
import {WeaponType} from "@/game/WeaponType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {MovementZone} from "@/game/type/MovementZone";
import {LocomotorType} from "@/game/type/LocomotorType";
import {SpeedType} from "@/game/type/SpeedType";

export const YR_ORDINARY_MEDIC_TARGET_POLICY="yr-ordinary-medic-infantry-target-v1" as const;
export type YrOrdinaryMedicTargetPolicy="legacy"|typeof YR_ORDINARY_MEDIC_TARGET_POLICY;
export function resolveYrOrdinaryMedicTargetPolicy(profile:YrAreaArmorProfile|undefined,
    engineer:MultiEngineerPolicy,npatch:string,phobos:string):YrOrdinaryMedicTargetPolicy{
    return isMountedStockYrLegacyProfile(profile,engineer,npatch,phobos)?YR_ORDINARY_MEDIC_TARGET_POLICY:"legacy";
}
// Source-matched native InfantryClass::Can_Fire rejects a negative infantry
// healer firing at a non-infantry target. Scope: actual ordinary armed foot
// infantry, primary negative direct inviso weapon, allied ground vehicle.
export function permitsYrOrdinaryMedicTarget(game:any,source:any,target:any,cell:any,
    weaponType:WeaponType,weapon:any,projectile:any,warhead:any):boolean{
    if(game?.rules?.yrOrdinaryMedicTargetPolicy!==YR_ORDINARY_MEDIC_TARGET_POLICY||
        weaponType!==WeaponType.Primary||source?.primaryWeapon?.rules!==weapon||
        !Number.isSafeInteger(weapon?.damage)||weapon.damage>=0||weapon.damage< -0x7fffffff||
        !source?.isInfantry?.()||!target?.isVehicle?.()||cell!==target.tile||
        source.zone!==ZoneType.Ground||target.zone!==ZoneType.Ground||source.onBridge||target.onBridge||
        source.tile?.rampType!==0||target.tile?.rampType!==0||
        source.tile?.onBridgeLandType!==undefined||target.tile?.onBridgeLandType!==undefined||
        !source.rules?.organic||source.rules?.movementZone!==MovementZone.Infantry||
        source.rules?.locomotor!==LocomotorType.Infantry||source.rules?.speedType!==SpeedType.Foot||
        target.rules?.naval||target.rules?.underwater||target.rules?.movementZone!==MovementZone.Normal||
        target.rules?.locomotor!==LocomotorType.Vehicle||![SpeedType.Track,SpeedType.Wheel].includes(target.rules?.speedType)||
        source.owner?.isAi!==false||target.owner?.isAi!==false||source.owner?.isCombatant?.()!==true||target.owner?.isCombatant?.()!==true||
        game.areFriendly?.(target,source)!==true||target.phobosShieldTrait||
        !projectile?.inviso||!projectile.isAntiGround||projectile.isAntiAir||
        warhead?.cellSpread!==0||warhead.hasOnlyNonnegativeFiniteVerses?.()!==true||
        weapon.areaFire||weapon.limboLaunch||weapon.useFireParticles||weapon.isSonic||weapon.isLaser||
        weapon.isMagBeam||weapon.isElectricBolt||weapon.isRadBeam||weapon.spawner||weapon.suicide||weapon.radLevel||
        weapon.aresApplyDamage===false||weapon.aresChronoPrison||
        projectile.airburst||projectile.airburstWeapon||projectile.splits||projectile.shrapnelCount||projectile.shrapnelWeapon||
        projectile.arcing||projectile.inaccurate||projectile.proximity||projectile.ranged||projectile.vertical||
        warhead.allowZeroDamage||warhead.sonic||warhead.radiation||warhead.temporal||warhead.parasite||warhead.ivanBomb||
        warhead.bombDisarm||warhead.electricAssault||warhead.airstrike||warhead.psychedelic||warhead.mindControl||
        warhead.relativeDamage||warhead.relativeDamageInfantry||warhead.relativeDamageVehicles||warhead.aresAttachEffect||
        warhead.aresExtension||warhead.phobosShieldBreak||warhead.phobosShieldPenetrate)return true;
    const world=game.getWorld?.();
    const live=(o:any)=>o.isSpawned===true&&!o.isDestroyed&&!o.isDisposed&&!o.isCrashing&&!o.limboData&&
        world?.hasObjectId?.(o.id)===true&&world.getObjectById(o.id)===o;
    return !(live(source)&&live(target));
}
