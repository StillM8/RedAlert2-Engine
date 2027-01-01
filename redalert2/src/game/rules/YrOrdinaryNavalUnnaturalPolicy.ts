import { TerrainType } from "@/engine/type/TerrainType";
import { ArmorType } from "@/game/type/ArmorType";
import { LandType } from "@/game/type/LandType";
import { LandTargeting } from "@/game/type/LandTargeting";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { NavalTargeting } from "@/game/type/NavalTargeting";
import { SpeedType } from "@/game/type/SpeedType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import { LosHelper } from "@/game/gameobject/unit/LosHelper";
import { WeaponType } from "@/game/WeaponType";
import type { MultiEngineerPolicy } from "./MultiEngineerPolicy";
import { isMountedStockYrLegacyProfile, isYrOrdinaryAreaArmorProjectile, type YrAreaArmorProfile } from "./YrOrdinaryAreaArmorPolicy";
import type { WeaponRules } from "./WeaponRules";
import type { ProjectileRules } from "./ProjectileRules";
import type { WarheadRules } from "./WarheadRules";

export const YR_ORDINARY_NAVAL_UNNATURAL_POLICY = "yr-ordinary-water-unnatural-mode3-v1" as const;
export type YrOrdinaryNavalUnnaturalPolicy = typeof YR_ORDINARY_NAVAL_UNNATURAL_POLICY | "legacy";

export function resolveYrOrdinaryNavalUnnaturalPolicy(profile: YrAreaArmorProfile | undefined,
    engineerPolicy: MultiEngineerPolicy, npatch: string, phobos: string): YrOrdinaryNavalUnnaturalPolicy {
    return isMountedStockYrLegacyProfile(profile, engineerPolicy, npatch, phobos)
        ? YR_ORDINARY_NAVAL_UNNATURAL_POLICY : "legacy";
}

/** Exactly the real, currently occupied, flat Water hull, not a synthesized
 * zone or remembered Target cell. Hold movement, unusual states and bodies
 * outside the stationary conventional surface-ship witness. No state writes. */
function ordinarySurfaceWaterHull(obj: any, game: any): boolean {
    const r = obj?.rules, tile = obj?.tile, owner = obj?.owner, map = game?.map, world = game?.getWorld?.();
    if (obj?.isVehicle?.() !== true || !r || !tile || !owner || !world || !map ||
        obj.isSpawned !== true || obj.isDestroyed || obj.isDisposed || obj.isCrashing || obj.limboData ||
        !Number.isSafeInteger(obj.id) || obj.id < 0 || world.hasObjectId?.(obj.id) !== true || world.getObjectById?.(obj.id) !== obj ||
        owner.isAi !== false || owner.isCombatant?.() !== true || !Number.isSafeInteger(owner.playerListIndex) || owner.playerListIndex < 0 ||
        game.getAllPlayers?.()?.includes?.(owner) !== true || owner.getOwnedObjects?.(true)?.includes?.(obj) !== true ||
        game.isValidTarget?.(obj) !== true || obj.zone !== ZoneType.Water || tile.landType !== LandType.Water ||
        tile.terrainType !== TerrainType.Water || tile.z !== 0 || tile.rampType !== 0 || tile.onBridgeLandType !== undefined ||
        obj.onBridge !== false || obj.tileElevation !== 0 || !Number.isInteger(tile.rx) || !Number.isInteger(tile.ry) ||
        map.tiles?.getByMapCoords?.(tile.rx, tile.ry) !== tile || map.isWithinBounds?.(tile) !== true ||
        typeof map.tileOccupation?.getBridgeOnTile !== "function" || map.tileOccupation.getBridgeOnTile(tile) !== undefined ||
        map.tileOccupation.isTileOccupiedBy?.(tile, obj) !== true || obj.moveTrait?.isIdle?.() !== true ||
        obj.moveTrait.isDisabled?.() !== false || obj.moveTrait.isChronoAftereffectLocked?.() !== false ||
        r.naval !== true || r.organic !== false || r.underwater !== false || r.locomotor !== LocomotorType.Ship ||
        r.movementZone !== MovementZone.Water || r.speedType !== SpeedType.Float ||
        r.consideredAircraft || r.balloonHover || r.teleporter || r.spawned || r.missileSpawn || r.cloakable ||
        r.c4 || obj.c4 || r.ivan || r.attackCursorOnFriendlies || r.airstrikeTeamType ||
        r.weaponCount !== 0 || r.hasAuthoredTurretCount?.() !== false || r.turretCount !== (r.turret ? 1 : 0) ||
        r.isChargeTurret || r.isGattling || r.gunner || r.deployer || r.deployFire || r.isDesolator ||
        r.deploysInto || r.undeploysInto || r.passengers || r.openTopped || r.spawns || r.ammo !== -1 ||
        r.operatorAny || r.operator?.length || r.harvester || r.slaved || r.enslaves || r.opportunityFire || r.distributedFire ||
        r.aresUnit?.reload?.noAmmoWeapon >= 0 || r.aresChronoPrison || r.aresAttachEffect ||
        r.aresAntaresType?.convert || r.aresAntaresType?.fakeOf || r.phobosHasForcedWeaponSelection ||
        r.phobosForceWeaponDisguised !== undefined || obj.gunnerTrait || obj.deployerTrait || obj.transportTrait ||
        obj.openToppedTrait || obj.airSpawnTrait || obj.spawnLinkTrait || obj.carryallTrait || obj.ammoTrait ||
        obj.cloakableTrait || obj.submergibleTrait || obj.disguiseTrait || obj.phobosShieldTrait || obj.phobosInnateEffectTrait ||
        obj.aresAttachEffectTrait || obj.mindControllerTrait || obj.mindControllableTrait?.isActive?.() ||
        obj.invulnerableTrait?.isActive?.() || obj.warpedOutTrait?.isActive?.() || obj.berserkTrait?.isActive?.() ||
        obj.magnetizedTrait?.isActive?.() || obj.parasiteableTrait?.isInfested?.() || obj.parasiteableTrait?.isParalyzed?.() ||
        obj.empTrait?.isUnderEMP?.() || obj.temporalTrait?.getTarget?.() || obj.aresWarheadEffectTrait?.areWeaponsDisabled?.() ||
        obj.aresWarheadEffectTrait?.isRevealedBySonar?.() || obj.tntChargeTrait?.hasCharge?.() || obj.c4ChargeTrait?.hasCharge?.() ||
        obj.veteranLevel !== VeteranLevel.None || !(obj.healthTrait?.getHitPoints?.() > 0)) return false;
    const occupants = map.getGroundObjectsOnTile?.(tile);
    return Array.isArray(occupants) && occupants.length === 1 && occupants[0] === obj;
}

/** Read-only qualification of the exact conventional two-slot pair. Organic
 * targets already use the legacy secondary branch. Only the independently
 * observed nonorganic Unnatural case can prefer secondary here. No origin,
 * task, codec or permission state is added. The caller separately probes
 * both mounted WeaponTargeting instances through all other target checks. */
export function yrMode3UnnaturalWeaponPair(source: any, target: any, cell: any, game: any): readonly [any, any] | undefined {
    const r = source?.rules, t = target?.rules;
    if (game?.rules?.yrOrdinaryNavalUnnaturalPolicy !== YR_ORDINARY_NAVAL_UNNATURAL_POLICY ||
        game.rules.multiEngineerPolicy !== "legacy" || game.rules.npatchEdition !== "none" || game.rules.phobosEdition !== "none" ||
        !r || !t || !cell || source === target || r.navalTargeting !== NavalTargeting.OrganicSecondary ||
        r.landTargeting !== LandTargeting.LandNotOk || r.natural !== false || r.unnatural !== false ||
        t.natural !== false || t.organic !== false || t.unnatural !== true || target.tile !== cell || cell.landType !== LandType.Water ||
        !ordinarySurfaceWaterHull(source, game) || !ordinarySurfaceWaterHull(target, game) || source.tile === target.tile ||
        game.areFriendly?.(source, target) !== false || game.mapShroudTrait?.getPlayerShroud?.(source.owner)?.isShrouded?.(target.tile, target.tileElevation) !== false ||
        source.attackTrait?.isDisabled?.() !== false || source.veteranTrait?.getVeteranDamageMultiplier?.() !== 1 ||
        target.veteranTrait?.getVeteranArmorMultiplier?.() !== 1 || source.crateBonuses?.firepower !== 1 || target.crateBonuses?.armor !== 1)
        return undefined;
    const primary = source.primaryWeapon, secondary = source.secondaryWeapon;
    if (!primary || !secondary || primary === secondary || !primary.rules?.name || !secondary.rules?.name ||
        primary.rules === secondary.rules || primary.rules.name === secondary.rules.name ||
        primary.gameObject !== source || secondary.gameObject !== source ||
        primary.type !== WeaponType.Primary || secondary.type !== WeaponType.Secondary ||
        source.armedTrait?.isEquippedWithWeapon?.(primary) !== true || source.armedTrait?.isEquippedWithWeapon?.(secondary) !== true)
        return undefined;
    for (const passive of [false, true]) {
        const available = source.attackTrait.getAvailableWeapons?.(source, passive, false);
        if (!Array.isArray(available) || available.length !== 2 || available[0] !== primary || available[1] !== secondary) return undefined;
    }
    const armor = t.armor;
    if (!Number.isInteger(armor) || armor < ArmorType.None || armor > ArmorType.Special_2) return undefined;
    const range = new RangeHelper(game.map.tileOccupation), los = new LosHelper(game.map.tiles, game.map.tileOccupation);
    // The ordinary selection and per-shot task still apply their own gates.
    // Only admit the pair where both actual slots can already attack this
    // target in each independently supported armor mode and normal geometry.
    const modes = [{forceFire:false,passiveAcquire:false,retaliate:false},
        {forceFire:true,passiveAcquire:false,retaliate:false},
        {forceFire:false,passiveAcquire:true,retaliate:false},
        {forceFire:false,passiveAcquire:false,retaliate:true}];
    if (![primary, secondary].every(weapon => ordinaryPositiveDirectWeapon(weapon, armor) &&
        modes.every(mode => source.attackTrait.canTargetArmor?.(weapon.warhead.rules, target, mode) === true) &&
        source.attackTrait.canPassiveAcquire?.(target, game, source, weapon) === true &&
        range.isInWeaponRange(source, target, weapon, game.rules) && los.hasLineOfSight(source, target, weapon))) return undefined;
    return [primary, secondary];
}

function ordinaryPositiveDirectWeapon(weapon: any, armor: ArmorType): boolean {
    const w = weapon?.rules as WeaponRules | undefined;
    const p = weapon?.projectileRules as ProjectileRules | undefined;
    const h = weapon?.warhead?.rules as WarheadRules | undefined;
    const versus = weapon?.warhead?.rules?.verses?.get?.(armor);
    return !!w && !!p && !!h && typeof h.hasOnlyNonnegativeFiniteVerses === "function" &&
        isYrOrdinaryAreaArmorProjectile(w, p, h) && w.burst === 1 && !w.fireOnce && !w.neverUse && !w.sabotageCursor &&
        w.ammoCost === undefined && w.hasAuthoredPhobosTargetSelection?.() === false && weapon.targeting?.hasPhobosEffectFilter === false &&
        p.inviso === true && h.cellSpread === 0 && h.affectsEnemies === true && h.malicious === true &&
        !h.preImpactAnim && !h.phobosNonprovocative &&
        typeof versus === "number" && Number.isFinite(versus) && versus > .02 && Number.isFinite(w.damage * versus) && w.damage * versus >= 1;
}
