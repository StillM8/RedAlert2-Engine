import { weaponHasAmmo } from "@/extensions/ares/AresWeaponAmmo";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { ArmorType } from "@/game/type/ArmorType";
import { LandTargeting } from "@/game/type/LandTargeting";
import { NavalTargeting } from "@/game/type/NavalTargeting";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { WeaponType } from "@/game/WeaponType";
import type { WeaponRules } from "@/game/rules/WeaponRules";
import type { ProjectileRules } from "@/game/rules/ProjectileRules";
import type { WarheadRules } from "@/game/rules/WarheadRules";

/** Phobos v0.4.0.2 Parser<bool> recognizes initial 1/T/Y and 0/F/N.
 * For this default-false flag only an actual true spelling opts in. */
export function readPhobosNoSecondaryWeaponFallback(value: unknown): boolean {
    return typeof value === "string" && ["1", "T", "Y"].includes(value.trim().charAt(0).toUpperCase());
}

function ordinaryGroundVehicle(obj: any, game: any): boolean {
    const rules=obj?.rules, tile=obj?.tile, map=game?.map;
    return !!obj?.isVehicle?.() && !!rules && !!tile && obj.isSpawned === true &&
        Number.isInteger(tile.rx) && Number.isInteger(tile.ry) &&
        map?.tiles?.getByMapCoords(tile.rx,tile.ry) === tile && map.isWithinBounds(tile) === true &&
        tile.z === 0 && tile.rampType === 0 && obj.onBridge === false &&
        !map.tileOccupation.getBridgeOnTile(tile) &&
        !obj.isDestroyed && !obj.isDisposed && !obj.isCrashing && !obj.limboData &&
        obj.zone === ZoneType.Ground && obj.tileElevation === 0 &&
        rules.locomotor === LocomotorType.Vehicle && rules.movementZone === MovementZone.Normal &&
        rules.speedType === SpeedType.Track && !rules.naval && !rules.organic &&
        obj.owner?.isCombatant?.() === true && obj.veteranLevel === VeteranLevel.None &&
        !rules.spawned && !rules.missileSpawn && !rules.spawns && !obj.airSpawnTrait &&
        rules.weaponCount === 0 && !rules.isGattling && !rules.gunner && !obj.gunnerTrait &&
        !rules.deployer && !rules.deployFire && !rules.isDesolator && !obj.deployerTrait &&
        !rules.passengers && !rules.openTopped && !obj.transportTrait && !obj.openToppedTrait &&
        !rules.phobosShieldType && !obj.phobosShieldTrait && !obj.phobosInnateEffectTrait && !obj.aresAttachEffectTrait &&
        !obj.invulnerableTrait?.isActive?.() && !obj.warpedOutTrait?.isActive?.() &&
        !obj.berserkTrait?.isActive?.() && !obj.magnetizedTrait?.isActive?.() && !obj.mindControllableTrait?.isActive?.() &&
        !obj.parasiteableTrait?.isInfested?.() && !obj.cloakableTrait?.isCloaked?.() && !obj.disguiseTrait?.isDisguised?.() &&
        obj.crateBonuses?.firepower === 1 && obj.crateBonuses?.armor === 1;
}

function ordinaryDirectBodyWeapon(weapon: any, game: any): boolean {
    const w=weapon?.rules as WeaponRules | undefined;
    const p=weapon?.projectileRules as ProjectileRules | undefined;
    const h=weapon?.warhead?.rules as WarheadRules | undefined;
    if (!w || !p || !h || !Number.isSafeInteger(w.damage) || w.damage <= 0 ||
        w.aresApplyDamage === false || w.burst !== 1 || w.neverUse || w.isSonic || w.useFireParticles ||
        w.ambientDamage || w.isLaser || w.isMagBeam || w.isRadBeam || w.isElectricBolt ||
        w.aresWeaponVisuals?.waveIsLaser || w.aresWeaponVisuals?.waveIsBigLaser || w.useSparkParticles ||
        w.radLevel || w.areaFire || w.limboLaunch || w.spawner || w.suicide || w.aresChronoPrison ||
        w.hasAuthoredPhobosTargetSelection?.() !== false || weapon.targeting?.hasPhobosEffectFilter !== false) return false;
    // Only the proven conventional invisible direct ground projectile. A dual
    // AG+AA secondary remains an ordinary ground shot when the target is on
    // the ground; the native airborne AA exception is a different path.
    if (!p.inviso || !p.isAntiGround || p.arcing || p.inaccurate || p.flakScatter ||
        p.vertical || p.proximity || p.ranged || p.airburst || p.airburstWeapon ||
        p.splits || p.shrapnelCount || p.shrapnelWeapon || p.attachedSystem) return false;
    return h.cellSpread === 0 && Number.isFinite(h.percentAtMax) && h.percentAtMax >= 0 &&
        h.hasOnlyNonnegativeFiniteVerses?.() === true && h.affectsEnemies && !h.allowZeroDamage &&
        !h.aresExtension && !h.aresAttachEffect && !game.rules.phobosInnateEffects?.warhead(h.name) &&
        !h.animList?.length && !h.preImpactAnim && h.rippleRadius === 0 && !h.flashDuration &&
        !h.sonic && !h.parasite && !h.ivanBomb && !h.bombDisarm && !h.mindControl && !h.isLocomotor &&
        !h.airstrike && !h.psychedelic && !h.temporal && !h.makesDisguise && !h.electricAssault && !h.nukeMaker &&
        !h.causesDelayKill && !h.culling && !h.rocker && !h.radiation && !h.psychicDamage && !h.emEffect &&
        !h.empDuration && !h.ironCurtainDuration && !h.paralyzes && !h.killDriver && !h.sonarDuration &&
        !h.disableWeaponsDuration && !h.relativeDamage && !h.relativeDamageBuildings && !h.relativeDamageAircraft &&
        !h.relativeDamageInfantry && !h.relativeDamageVehicles && !h.relativeDamageTerrain &&
        !h.wall && !h.wallAbsoluteDestroyer && !h.wood && !h.phobosShieldBreak && !h.phobosShieldPenetrate &&
        !h.phobosShieldBreakTypes?.length && !h.phobosShieldAffectTypes?.length && !h.phobosShieldPenetrateTypes?.length &&
        !h.phobosShieldHitLimits && h.phobosShieldAbsorbPercent === undefined && h.phobosShieldPassPercent === undefined &&
        h.phobosParasiteRemoval !== "always" && !h.phobosRemoveDisguise && !h.phobosRemoveMindControl &&
        !h.phobosNonprovocative && !h.phobosPenetratesIronCurtain && !h.phobosPenetratesForceShield &&
        !h.phobosImpactSpySat && !h.phobosImpactBigGap && !h.impactMoney && !h.impactCreditDisplay;
}

/** Called only after the existing ordinary primary passed targeting but
 * failed the normal armor check, and an existing eligible secondary was
 * chosen. Do not unconditionally turn a dual weapon into a single weapon:
 * the native primary attached-effect failure and NoAmmo/special selection
 * exceptions must retain their independently qualified behavior. */
export function holdPhobosOrdinarySecondaryFallback(source:any,target:any,available:any[],game:any):boolean {
    const rules=source?.rules, primary=source?.primaryWeapon, secondary=source?.secondaryWeapon;
    if (game.rules?.phobosEdition !== "0.4.0.2" || game.rules?.npatchEdition !== "none" ||
        rules?.phobosNoSecondaryWeaponFallback !== true || source.owner?.isAi !== false ||
        !target || target === source || game.areFriendly(source,target) ||
        !ordinaryGroundVehicle(source,game) || !ordinaryGroundVehicle(target,game) ||
        rules.phobosHasForcedWeaponSelection || rules.phobosForceWeaponDisguised !== undefined ||
        rules.airstrikeTeamType || rules.ivan || rules.natural || rules.landTargeting !== LandTargeting.LandOk ||
        rules.navalTargeting !== NavalTargeting.UnderwaterNever || available.length !== 2 ||
        available[0] !== primary || available[1] !== secondary || !primary || !secondary ||
        primary.gameObject !== source || secondary.gameObject !== source ||
        primary.type !== WeaponType.Primary || secondary.type !== WeaponType.Secondary ||
        typeof rules.primary !== "string" || typeof rules.secondary !== "string" ||
        rules.primary.toLowerCase() !== primary.name.toLowerCase() || rules.secondary.toLowerCase() !== secondary.name.toLowerCase()) return false;
    const reload=rules.aresUnit?.reload;
    if (reload?.noAmmoWeapon === 0 || reload?.noAmmoWeapon === 1 ||
        (source.ammoTrait && source.ammo >= 0 && source.ammo <= (reload?.noAmmoAmount ?? 0)) ||
        !weaponHasAmmo(source,secondary)) return false;
    if (!ordinaryDirectBodyWeapon(primary,game) || !ordinaryDirectBodyWeapon(secondary,game)) return false;
    const armor=target.rules.armor;
    if (!Number.isInteger(armor) || armor < ArmorType.None || armor > ArmorType.Special_2 ||
        primary.warhead.rules.verses.get(armor) !== 0) return false;
    const secondaryVerse=secondary.warhead.rules.verses.get(armor), damage=secondary.rules.damage*secondaryVerse;
    return Number.isFinite(secondaryVerse) && secondaryVerse > 0 && Number.isFinite(damage) && damage >= 1;
}
