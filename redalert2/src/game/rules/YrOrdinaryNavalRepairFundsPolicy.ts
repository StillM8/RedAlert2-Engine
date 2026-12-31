import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { LandType } from "@/game/type/LandType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { FactoryType } from "@/game/rules/TechnoRules";
import { DockableTrait } from "@/game/gameobject/trait/DockableTrait";
import type { MultiEngineerPolicy } from "./MultiEngineerPolicy";
import { isMountedStockYrLegacyProfile, type YrAreaArmorProfile } from "./YrOrdinaryAreaArmorPolicy";

export const YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY = "yr-ordinary-naval-full-fee-repair-v1" as const;
export type YrOrdinaryNavalRepairFundsPolicy = typeof YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY | "legacy";
export function resolveYrOrdinaryNavalRepairFundsPolicy(profile: YrAreaArmorProfile | undefined,
    engineerPolicy: MultiEngineerPolicy, npatch: string, phobos: string): YrOrdinaryNavalRepairFundsPolicy {
    return isMountedStockYrLegacyProfile(profile, engineerPolicy, npatch, phobos)
        ? YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY : "legacy";
}

const positiveInt32 = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= 0x7fffffff;
/** Qualify only an already functioning, conventional human-owned surface
 * naval depot pulse, not a new docking or healing admission. The reference
 * whole-fee witness is conservative: both exact integer price and full step
 * must agree with the existing fully funded pulse, without guessing rounding.
 * A true answer holds only a deficient payment. No other pulse is changed. */
export function shouldHoldYrOrdinaryNavalRepairFunds(world: any, unit: any, host: any,
    step: number, percent: number, existingCostPerHp: number): boolean {
    const rules = world?.rules, r = unit?.rules, h = host?.rules, owner = unit?.owner,
        map = world?.map, shipTile = unit?.tile, hostTile = host?.tile, credits = owner?.credits;
    if (rules?.yrOrdinaryNavalRepairFundsPolicy !== YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY ||
        rules.multiEngineerPolicy !== "legacy" || rules.npatchEdition !== "none" || rules.phobosEdition !== "none" ||
        !r || !h || !owner || owner !== host.owner || owner.isAi !== false || owner.isCombatant?.() !== true ||
        !Number.isSafeInteger(credits) || credits <= 0 || !positiveInt32(step) ||
        !Number.isFinite(existingCostPerHp) || existingCostPerHp <= 0 || credits >= Math.max(1, Math.floor(existingCostPerHp * step)) || !unit.isVehicle?.() || !host.isBuilding?.() ||
        !unit.isSpawned || unit.isDestroyed || unit.isDisposed || unit.isCrashing || unit.limboData ||
        !host.isSpawned || host.isDestroyed || host.isDisposed || host.limboData || host.buildStatus !== BuildStatus.Ready ||
        !world.getWorld?.()?.hasObjectId?.(unit.id) || world.getWorld().getObjectById(unit.id) !== unit ||
        !world.getWorld().hasObjectId(host.id) || world.getWorld().getObjectById(host.id) !== host) return false;
    if (r.naval !== true || r.organic !== false || r.underwater !== false || r.speedType !== SpeedType.Float ||
        r.locomotor !== LocomotorType.Ship || r.movementZone !== MovementZone.Water || unit.zone !== ZoneType.Water ||
        r.consideredAircraft || r.balloonHover || r.teleporter || r.spawned || r.spawns || r.missileSpawn || r.passengers ||
        r.carryall || r.slaved || r.deployer || r.deploysInto || r.undeploysInto || r.operatorAny || r.operator?.length ||
        r.aresAntaresType?.convert || r.aresChronoPrison || r.aresAttachEffect ||
        r.manualReload || r.aresAntaresType?.fakeOf || unit.submergibleTrait || unit.cloakableTrait ||
        unit.disguiseTrait || unit.harvesterTrait || unit.transportTrait || unit.airSpawnTrait ||
        unit.phobosShieldTrait || unit.aresAttachEffectTrait || unit.parasiteableTrait?.isInfested?.() ||
        unit.invulnerableTrait?.isActive?.() || unit.warpedOutTrait?.isActive?.() ||
        unit.mindControllableTrait?.isActive?.() || unit.empTrait?.isUnderEMP?.()) return false;
    const dockable = unit.traits?.find?.(DockableTrait);
    if (h.naval !== true || h.waterBound !== true || h.unitRepair !== true || h.underwater || h.unitReload || h.refinery ||
        h.hospital || h.helipad || h.needsEngineer || h.cloning || h.grinding || h.phobosGroundDockRepair || h.deployTime ||
        h.aresBuilding?.factoryExplicitOnly || h.aresBuilding?.cloningFacility || h.aresBuilding?.isPassable ||
        host.getFoundation?.()?.custom || (host.factoryTrait && host.factoryTrait.type !== FactoryType.NavalUnitType) ||
        host.helipadTrait || host.unitReloadTrait || host.factoryTrait?.isCloningVats || !host.unitRepairTrait ||
        host.warpedOutTrait?.isActive?.() || host.empTrait?.isUnderEMP?.() ||
        (host.poweredTrait && !host.poweredTrait.isPoweredOn()) ||
        dockable?.dock !== host || dockable?.reservedDock || !host.dockTrait?.isDocked?.(unit) || !host.dockTrait?.occupiesDockTile?.(unit) ||
        host.dockTrait.getDockedUnits().length !== 1) return false;
    if (!shipTile || !hostTile || unit.onBridge || unit.tileElevation !== 0 ||
        map?.tiles?.getByMapCoords(shipTile.rx, shipTile.ry) !== shipTile ||
        map.tiles.getByMapCoords(hostTile.rx, hostTile.ry) !== hostTile ||
        !map.mapBounds.isWithinBounds(shipTile) || !map.mapBounds.isWithinBounds(hostTile) ||
        shipTile.landType !== LandType.Water || hostTile.landType !== LandType.Water || shipTile.rampType !== 0 ||
        map.tileOccupation.getBridgeOnTile(shipTile) || map.tileOccupation.getBridgeOnTile(hostTile) ||
        map.getTileZone(shipTile) !== ZoneType.Water || !map.getGroundObjectsOnTile(shipTile).includes(unit)) return false;
    const cost = r.cost, hp = unit.healthTrait?.getHitPoints?.(), max = unit.healthTrait?.getMaxHitPoints?.();
    if (!positiveInt32(cost) || !positiveInt32(max) || !positiveInt32(hp) || !positiveInt32(step) ||
        rules.general.repair.repairStep !== step || max - hp < step || max !== r.strength || unit.purchaseValue !== cost ||
        !Number.isFinite(percent) || percent <= 0 || percent > 1 || percent !== Math.fround(percent) ||
        max % step !== 0 || cost % (max / step) !== 0 ||
        r.aresUnit?.other?.factoryPlantMultiplier !== undefined && r.aresUnit.other.factoryPlantMultiplier !== 1) return false;
    // Reject any authored effective unit discount/premium provider, rather
    // than infer native raw cost from a discounted purchase price.
    for (const b of owner.buildings ?? []) {
        if (b.owner === owner && b.isSpawned && !b.isDestroyed && !b.isDisposed &&
            Number.isFinite(b.rules?.factoryPlantBonuses?.Units) && b.rules.factoryPlantBonuses.Units !== 1) return false;
    }
    const rawPerStep = cost / (max / step), fullFee = rawPerStep * percent;
    if (!positiveInt32(fullFee) || Math.fround(Math.fround(rawPerStep) * Math.fround(percent)) !== fullFee ||
        !Number.isFinite(existingCostPerHp) || existingCostPerHp <= 0 ||
        Math.max(1, Math.floor(existingCostPerHp * step)) !== fullFee || Math.floor(fullFee / existingCostPerHp) !== step) return false;
    return credits < fullFee;
}
