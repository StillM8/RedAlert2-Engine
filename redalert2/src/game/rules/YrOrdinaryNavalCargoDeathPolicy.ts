import { getAresPassengerRules } from "@/extensions/ares/AresPassengers";
import { ObjectType } from "@/engine/type/ObjectType";
import { TerrainType } from "@/engine/type/TerrainType";
import { Coords } from "@/game/Coords";
import { DeathType } from "@/game/gameobject/common/DeathType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { LandType } from "@/game/type/LandType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { YR_ORDINARY_AREA_ARMOR_POLICY, isYrOrdinaryAreaArmorProjectile } from "./YrOrdinaryAreaArmorPolicy";

export const YR_ORDINARY_NAVAL_CARGO_DEATH_MARKER = "yr-ordinary-naval-own-cell-cargo-death-v1" as const;

const positiveInt = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= 0x7fffffff;
const noFlags = (rules: any, names: string[]) => !!rules?.ini && names.every(name =>
    !rules.ini.has(name) || rules.ini.get(name) === "no");
function canonicalSize(rules: any, key: string, value: number): boolean {
    return positiveInt(value) && rules?.ini?.get?.(key) === String(value);
}
function ordinaryEffects(object: any): boolean {
    const r = object.rules;
    return !object.isCrashing && !object.invulnerableTrait?.isActive?.() && !object.warpedOutTrait?.isActive?.() &&
        !object.temporalTrait?.getTarget?.() && !object.mindControllableTrait?.isActive?.() &&
        !object.mindControllerTrait?.isActive?.() && !object.magnetizedTrait?.isActive?.() &&
        !object.berserkTrait?.isActive?.() && !object.empTrait?.isUnderEMP?.() && !object.tntChargeTrait?.hasCharge?.() &&
        !object.parasiteableTrait?.isInfested?.() && !object.cloakableTrait && !object.disguiseTrait &&
        !object.phobosShieldTrait && !object.phobosInnateEffectTrait && !object.aresAttachEffectTrait &&
        !r.aresAntaresType?.convert && !r.aresAntaresType?.fakeOf && !r.aresChronoPrison && !r.aresAttachEffect;
}

/** Matched YR Unit::Take_Damage checks Can_Enter_Cell on the dying
 * transport's own cell before releasing cargo, not on an adjacent shore.
 * An untethered ordinary foot passenger cannot enter water with zero Foot
 * movement cost. This stateless predicate only admits an independently
 * proved normal one-passenger case; no fabricated paid origin, ejection,
 * new holder, death timing, or generic transport/snapshot policy. */
export function shouldDestroyYrOrdinaryNavalCargo(game: any, carrier: any, hold: any,
    context: any, forceDestroy: boolean | undefined): boolean {
    const rules = game?.rules, r = carrier?.rules, owner = carrier?.owner,
        world = game?.getWorld?.(), map = game?.map, tile = carrier?.tile,
        source = context?.obj, weapon = context?.weapon;
    if (rules?.yrOrdinaryAreaArmorPolicy !== YR_ORDINARY_AREA_ARMOR_POLICY ||
        rules.multiEngineerPolicy !== "legacy" || rules.npatchEdition !== "none" || rules.phobosEdition !== "none" ||
        forceDestroy || !context?.ordinaryProjectileImpact || !context.yrOrdinaryUnmodifiedProjectile ||
        !source || !weapon || context.player !== source.owner || !source.owner?.isCombatant?.() ||
        source.type !== ObjectType.Vehicle || rules.vehicleRules.get(source.rules?.name) !== source.rules ||
        !source.isVehicle?.() || source.rules?.locomotor !== LocomotorType.Ship ||
        source.rules?.naval !== true || source.rules?.organic || source.rules?.underwater ||
        source.zone !== ZoneType.Water || source.onBridge || !source.isSpawned || source.isDestroyed ||
        source.isDisposed || !world?.hasObjectId(source.id) || world.getObjectById(source.id) !== source ||
        source.owner.getOwnedObjectById(source.id) !== source || source.primaryWeapon !== weapon ||
        weapon.gameObject !== source || weapon.warhead?.rules?.cellSpread !== 0 || !weapon.projectileRules?.inviso ||
        !isYrOrdinaryAreaArmorProjectile(weapon.rules, weapon.projectileRules, weapon.warhead.rules) ||
        weapon.rules.burst !== 1 || !owner?.isCombatant?.() || owner.isAi !== false ||
        game.areFriendly(source, carrier) !== false || !r || !carrier.isVehicle?.() || carrier.type !== ObjectType.Vehicle ||
        rules.vehicleRules.get(r.name) !== r || carrier.name !== r.name ||
        !carrier.isSpawned || carrier.isDestroyed !== true || carrier.isDisposed || carrier.limboData ||
        carrier.healthTrait?.getHitPoints?.() !== 0 || carrier.deathType !== DeathType.Normal ||
        !world.hasObjectId(carrier.id) || world.getObjectById(carrier.id) !== carrier ||
        owner.getOwnedObjectById(carrier.id) !== carrier || !owner.getOwnedObjects(true).includes(carrier) ||
        !ordinaryEffects(carrier) || !ordinaryEffects(source) || !r.ini || getAresPassengerRules(r) !== undefined) return false;
    if (r.naval !== true || r.ini.get("Naval") !== "yes" || r.organic !== false || r.underwater !== false ||
        r.locomotor !== LocomotorType.Hover || r.movementZone !== MovementZone.Amphibious || r.speedType !== SpeedType.Hover ||
        r.ini.get("MovementZone") !== "Amphibious" || r.ini.get("SpeedType") !== "Hover" ||
        r.ini.get("Locomotor") !== "{4A582742-9839-11d1-B709-00A024DDAFD1}" ||
        !canonicalSize(r, "Passengers", r.passengers) || !canonicalSize(r, "SizeLimit", r.sizeLimit) ||
        !Number.isFinite(r.weight) || r.weight <= 0 || r.ini.get("Weight") !== String(r.weight) ||
        !(r.weight < rules.general.shipSinkingWeight) ||
        carrier.isSinker || r.crashable || carrier.crashableTrait || r.explodes || carrier.explodes ||
        r.deathWeapon || carrier.armedTrait?.deathWeapon || r.consideredAircraft || r.balloonHover || r.openTopped ||
        r.gunner || carrier.gunnerTrait || carrier.openToppedTrait || r.teleporter || r.spawned || r.spawns ||
        r.missileSpawn || r.carryall || r.harvester || r.deployer || r.deploysInto || r.undeploysInto ||
        r.slaved || r.enslaves || r.operatorAny || r.operator?.length || carrier.submergibleTrait ||
        carrier.airSpawnTrait || carrier.aresCarryallTrait || carrier.crewedTrait || r.crewed ||
        carrier.veteranLevel !== VeteranLevel.None ||
        !noFlags(r, ["Organic", "Underwater", "Crashable", "Explodes", "Crewed", "ConsideredAircraft", "BalloonHover",
            "OpenTopped", "Gunner", "Teleporter", "Spawned", "MissileSpawn", "Carryall", "Harvester", "Deployer", "Slaved"])) return false;
    if (!tile || carrier.zone !== ZoneType.Water || carrier.onBridge || tile.onBridgeLandType !== undefined ||
        tile.landType !== LandType.Water || tile.terrainType !== TerrainType.Water || tile.z !== 0 || tile.rampType !== 0 ||
        map.tiles.getByMapCoords(tile.rx, tile.ry) !== tile || !map.mapBounds.isWithinBounds(tile) ||
        map.tileOccupation.getBridgeOnTile(tile) || map.getTileZone(tile, true) !== ZoneType.Water) return false;
    const height = Coords.tileHeightToWorld(carrier.tileElevation);
    if (!Number.isFinite(height) || height < 0 || height > 208 || carrier.position?.worldPosition?.y !== height ||
        !Number.isFinite(rules.general.hover.height) || rules.general.hover.height <= 0 || rules.general.hover.height > 208) return false;
    const occupants = map.tileOccupation.getObjectsOnTile(tile);
    if (occupants.length !== 1 || occupants[0] !== carrier) return false;
    const water = rules.getIni().getSection("Water");
    if (!water || !["0", "0%"].includes(water.get("Foot")) ||
        rules.getLandRules(LandType.Water).getSpeedModifier(SpeedType.Foot) !== 0 ||
        map.terrain.getPassableSpeed(tile, SpeedType.Foot, true, false, [], true) !== 0) return false;

    if (hold !== carrier.transportTrait || carrier.traits.getAll().filter((t: any) => t === hold).length !== 1 ||
        !hold.allowsManualEntry() || !hold.allowsManualUnload() || hold.getMaxCapacity() !== r.passengers ||
        hold.hasQueuedEntry() || hold.units.length !== 1) return false;
    const cargo = hold.units[0], cr = cargo?.rules;
    if (!cr || getAresPassengerRules(cr) !== undefined || !cargo.isInfantry?.() || cargo.type !== ObjectType.Infantry ||
        rules.infantryRules.get(cr.name) !== cr || cargo.name !== cr.name ||
        (!Number.isSafeInteger(cargo.id) || cargo.id <= 0) || cargo.owner !== owner || owner.getOwnedObjectById(cargo.id) !== cargo ||
        !owner.getOwnedObjects(true).includes(cargo) || cargo.isSpawned !== false || world.hasObjectId(cargo.id) ||
        cargo.isDestroyed || cargo.isDisposed || cargo.onBridge || cargo.zone !== ZoneType.Ground ||
        cargo.tileElevation !== 0 || cargo.limboData?.inTransport !== true || cargo.limboData.selected !== false ||
        Object.keys(cargo.limboData).some(k => !["selected", "controlGroup", "inTransport"].includes(k)) ||
        !positiveInt(cargo.healthTrait?.getHitPoints?.()) || !ordinaryEffects(cargo) ||
        cargo.unitOrderTrait?.isIdle?.() !== true || cargo.moveTrait?.isIdle?.() !== true ||
        cargo.moveTrait?.isDisabled?.() !== false || cargo.moveTrait?.isChronoAftereffectLocked?.() !== false ||
        cargo.stance !== StanceType.None || cargo.veteranLevel !== VeteranLevel.None || cargo.isPanicked ||
        cr.isHuman !== true || cr.organic !== true || cr.locomotor !== LocomotorType.Infantry ||
        cr.speedType !== SpeedType.Foot || cr.movementZone !== MovementZone.Infantry ||
        !canonicalSize(cr, "Size", cr.size) || cr.size > r.sizeLimit || cr.size > r.passengers ||
        hold.getOccupiedCapacity() !== cr.size || hold.getAvailableCapacity() !== r.passengers - cr.size ||
        cr.naval || cr.underwater || cr.consideredAircraft || cr.teleporter || cr.balloonHover || cr.crashable ||
        cr.engineer || cr.agent || cr.infiltrate || cr.occupier || cr.assaulter || cr.isCow || cr.fraidycat || cr.fearless ||
        cr.deployer || cr.deployFire || cr.deploysInto || cr.undeploysInto || cr.gunner || cr.passengers || cr.openTopped ||
        cr.harvester || cr.slaved || cr.enslaves || cr.spawns || cr.spawned || cr.missileSpawn || cr.vehicleThief ||
        cr.operatorAny || cr.operator?.length || cr.c4 || cr.ivan || cr.isBomber || cr.isDesolator ||
        cr.secondary || cr.elitePrimary || cr.eliteSecondary || cargo.secondaryWeapon || cr.ammo !== -1 || cargo.ammoTrait ||
        cr.dontScore || cr.insignificant || cr.explodes ||
        cargo.armedTrait?.deathWeapon || cargo.transportTrait || cargo.agentTrait || cargo.airSpawnTrait ||
        cargo.deployerTrait || cargo.aresGarrisonOccupantTrait || cargo.aresCarryallTrait ||
        !noFlags(cr, ["Cyborg", "Doggie", "JumpJet", "NotHuman", "Naval", "Underwater", "Engineer", "Agent", "Infiltrate",
            "Occupier", "Assaulter", "ConsideredAircraft", "Teleporter", "BalloonHover", "Crashable", "Deployer",
            "DeployFire", "Gunner", "OpenTopped", "Harvester", "Slaved", "Spawned", "MissileSpawn", "Insignificant", "DontScore", "Explodes"])) return false;
    if (cr.primary) {
        const primary = cargo.primaryWeapon;
        if (!primary || primary.gameObject !== cargo || primary.rules?.name !== cr.primary ||
            !primary.projectileRules?.inviso || primary.warhead?.rules?.cellSpread !== 0 ||
            !isYrOrdinaryAreaArmorProjectile(primary.rules, primary.projectileRules, primary.warhead.rules)) return false;
    } else if (cargo.primaryWeapon) return false;
    // No second physical holder or queued admission. All authoritative roster
    // owners are checked, not just the local player or the current water tile.
    const players = game.getAllPlayers?.();
    if (!Array.isArray(players) || !players.includes(owner) || !players.includes(source.owner)) return false;
    try {
        for (const player of players) {
            if (player.aresTunnelNetworksTrait?.isRegisteredOccupant?.(cargo)) return false;
            for (const obj of player.getOwnedObjects(true)) {
                if (obj !== carrier && obj.transportTrait &&
                    (obj.transportTrait.units.includes(cargo) || obj.transportTrait.captureState().loadQueueUnitIds.includes(cargo.id))) return false;
                if (obj.garrisonTrait?.getOccupantsInEntryOrder?.().includes(cargo) ||
                    obj.aresCarryallTrait?.captureState?.().cargoId === cargo.id) return false;
            }
        }
    } catch {
        // An ambiguous or malformed holder is not proof of ordinary cargo.
        return false;
    }
    return true;
}
