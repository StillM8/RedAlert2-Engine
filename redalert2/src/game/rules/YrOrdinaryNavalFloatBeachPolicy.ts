import { ArmorType } from "@/game/type/ArmorType";
import { LandType } from "@/game/type/LandType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { NavalTargeting } from "@/game/type/NavalTargeting";
import { SpeedType } from "@/game/type/SpeedType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { WeaponType } from "@/game/WeaponType";
import type { MultiEngineerPolicy } from "./MultiEngineerPolicy";
import { isMountedStockYrLegacyProfile, isYrOrdinaryAreaArmorProjectile, type YrAreaArmorProfile } from "./YrOrdinaryAreaArmorPolicy";
import type { WeaponRules } from "./WeaponRules";
import type { ProjectileRules } from "./ProjectileRules";
import type { WarheadRules } from "./WarheadRules";

export const YR_ORDINARY_NAVAL_FLOATBEACH_POLICY = "yr-ordinary-visible-floatbeach-mode4-v1" as const;
export type YrOrdinaryNavalFloatBeachPolicy = typeof YR_ORDINARY_NAVAL_FLOATBEACH_POLICY | "legacy";

export function resolveYrOrdinaryNavalFloatBeachPolicy(profile: YrAreaArmorProfile | undefined,
    engineerPolicy: MultiEngineerPolicy, npatch: string, phobos: string): YrOrdinaryNavalFloatBeachPolicy {
    return isMountedStockYrLegacyProfile(profile, engineerPolicy, npatch, phobos)
        ? YR_ORDINARY_NAVAL_FLOATBEACH_POLICY : "legacy";
}

/** Conservative actual ordinary body/geometry witness. Use the existing
 * object's real authored data, occupied map tile and normal owner shroud; do
 * not make any object legal, visible, passable, in range or targetable. An
 * unqualified case retains the old selection (including retaliation). */
function ordinarySurfaceVehicle(obj: any, game: any): boolean {
    const r = obj?.rules, tile = obj?.tile, map = game?.map;
    return obj?.isVehicle?.() === true && !!r && !!tile &&
        obj.isSpawned === true && !obj.isDestroyed && !obj.isDisposed && !obj.isCrashing && !obj.limboData &&
        obj.owner?.isAi === false && obj.owner?.isCombatant?.() === true &&
        Number.isInteger(tile.rx) && Number.isInteger(tile.ry) && map?.tiles?.getByMapCoords?.(tile.rx, tile.ry) === tile &&
        map.isWithinBounds?.(tile) === true && map.getGroundObjectsOnTile?.(tile)?.includes?.(obj) === true &&
        tile.rampType === 0 && tile.onBridgeLandType === undefined && obj.onBridge === false &&
        typeof map.tileOccupation?.getBridgeOnTile === "function" && !map.tileOccupation.getBridgeOnTile(tile) && obj.tileElevation === 0 &&
        !r.organic && !r.consideredAircraft && !r.balloonHover && !r.teleporter && !r.spawned && !r.missileSpawn &&
        !obj.cloakableTrait && !obj.submergibleTrait && !obj.disguiseTrait && !obj.phobosShieldTrait &&
        !obj.phobosInnateEffectTrait && !obj.aresAttachEffectTrait && !obj.invulnerableTrait?.isActive?.() &&
        !obj.warpedOutTrait?.isActive?.() && !obj.berserkTrait?.isActive?.() && !obj.magnetizedTrait?.isActive?.() &&
        !obj.mindControllableTrait?.isActive?.() && !obj.parasiteableTrait?.isInfested?.();
}

/** A real two-slot witness, not a second weapon selector. The two callers'
 * normal targeting filters still run independently before preferring a slot. */
export function yrMode4FloatBeachWeaponPair(source: any, target: any, cell: any, game: any): readonly [any, any] | undefined {
    const r = source?.rules, t = target?.rules;
    if (game?.rules?.yrOrdinaryNavalFloatBeachPolicy !== YR_ORDINARY_NAVAL_FLOATBEACH_POLICY ||
        game.rules.multiEngineerPolicy !== "legacy" || game.rules.npatchEdition !== "none" || game.rules.phobosEdition !== "none" ||
        !r || !t || !cell || source === target || r.navalTargeting !== NavalTargeting.SealSpecial ||
        source.zone !== ZoneType.Ground || source.tile?.landType !== LandType.Clear || r.naval ||
        r.locomotor !== LocomotorType.Vehicle || r.movementZone !== MovementZone.Normal || r.speedType !== SpeedType.Track ||
        target.zone !== ZoneType.Water || cell.landType !== LandType.Water || target.tile !== cell ||
        t.naval !== true || t.organic !== false || t.underwater !== false || t.speedType !== SpeedType.FloatBeach ||
        t.locomotor !== LocomotorType.Ship || t.movementZone !== MovementZone.Amphibious ||
        !ordinarySurfaceVehicle(source, game) || !ordinarySurfaceVehicle(target, game) ||
        game.isValidTarget?.(target) !== true || game.areFriendly?.(source, target) !== false ||
        game.mapShroudTrait?.getPlayerShroud?.(source.owner)?.isShrouded?.(target.tile, target.tileElevation) !== false ||
        r.canRetaliate !== false || r.c4 || source.c4 || r.ivan || r.natural || r.attackCursorOnFriendlies || r.airstrikeTeamType ||
        r.weaponCount !== 0 || r.isGattling || r.gunner || source.gunnerTrait || r.deployer || r.deployFire ||
        r.isDesolator || source.deployerTrait || r.passengers || r.openTopped || source.transportTrait || source.openToppedTrait ||
        r.spawns || source.airSpawnTrait || source.ammoTrait || r.aresUnit?.reload?.noAmmoWeapon >= 0 ||
        r.phobosHasForcedWeaponSelection || r.phobosForceWeaponDisguised !== undefined ||
        source.attackTrait?.isDisabled?.() !== false) return undefined;
    const primary = source.primaryWeapon, secondary = source.secondaryWeapon;
    const available = source.attackTrait.getAvailableWeapons?.(source, false, false);
    if (!primary || !secondary || primary === secondary || !Array.isArray(available) || available.length !== 2 || available[0] !== primary || available[1] !== secondary ||
        source.armedTrait?.isEquippedWithWeapon?.(primary) !== true || source.armedTrait?.isEquippedWithWeapon?.(secondary) !== true ||
        primary.gameObject !== source || secondary.gameObject !== source || primary.type !== WeaponType.Primary || secondary.type !== WeaponType.Secondary)
        return undefined;
    const armor = target.rules.armor;
    if (!Number.isInteger(armor) || armor < ArmorType.None || armor > ArmorType.Special_2 ||
        ![primary, secondary].every(weapon => ordinaryPositiveDirectWeapon(weapon, armor) &&
            source.attackTrait.canTargetArmor?.(weapon.warhead.rules, target,
                { forceFire: false, passiveAcquire: false, retaliate: false }) === true)) return undefined;
    return [primary, secondary];
}

function ordinaryPositiveDirectWeapon(weapon: any, armor: ArmorType): boolean {
    const w = weapon?.rules as WeaponRules | undefined;
    const p = weapon?.projectileRules as ProjectileRules | undefined;
    const h = weapon?.warhead?.rules as WarheadRules | undefined;
    const versus = weapon?.warhead?.rules?.verses?.get?.(armor);
    // Shared existing conservative ordinary-positive projectile classifier;
    // this policy additionally holds any non-direct delivery, authored target
    // selection and unspecified or nonpositive body-armor match. It changes
    // no damage calculation or armor permissions.
    return !!w && !!p && !!h && typeof h.hasOnlyNonnegativeFiniteVerses === "function" &&
        isYrOrdinaryAreaArmorProjectile(w, p, h) && w.burst === 1 && !w.fireOnce && !w.neverUse && !w.sabotageCursor &&
        w.ammoCost === undefined && w.hasAuthoredPhobosTargetSelection?.() === false && weapon.targeting?.hasPhobosEffectFilter === false &&
        p.inviso === true && h.cellSpread === 0 && h.affectsEnemies === true &&
        Number.isFinite(versus) && versus > 0 && Number.isFinite(w.damage * versus) && w.damage * versus >= 1;
}
