import { TransportTrait } from "@/game/gameobject/trait/TransportTrait";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { ObjectType } from "@/engine/type/ObjectType";
import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { isOfflineSoloCampaignReplayOpts } from "@/game/gameopts/CampaignReplayOpts";
import { hasLanCanonicalHashMarker } from "@/game/gameopts/LanCanonicalHashPolicy";
import { YR_ORDINARY_AREA_ARMOR_POLICY } from "./YrOrdinaryAreaArmorPolicy";
import { resolveTriggerHousePlayer } from "@/game/trigger/HouseReference";

function selected(context: any): boolean {
    return context?.campaignMode === true && context.soloCampaignSelection === true &&
        context.map?.mapFile?.isCampaign === true &&
        context.rules?.yrOrdinaryAreaArmorPolicy === YR_ORDINARY_AREA_ARMOR_POLICY &&
        context.rules.multiEngineerPolicy === "legacy" && context.rules.phobosEdition === "none" &&
        context.rules.npatchEdition === "none" && isOfflineSoloCampaignReplayOpts(context.gameOpts) &&
        !hasLanCanonicalHashMarker(context.gameOpts);
}
const normalize = (v: unknown) => String(v ?? "").trim().toLocaleLowerCase("en-US");

function canonicalOwner(context: any, owner: any): boolean {
    const slot = owner?.playerListIndex, house = owner?.mapHouse, map = context.map.mapFile;
    return Number.isSafeInteger(slot) && slot >= 0 && context.getAllPlayers?.()[slot] === owner &&
        !!house && !owner.isNeutral && !owner.isObserver && map.houses?.includes(house) &&
        map.houses.filter((h: any) => h.name === house.name || h.index === house.index).length === 1 &&
        context.getPlayerByHouseName?.(house.name) === owner;
}

// Require the actual native one-operand representation, not the adapter's
// zero/default or named/ambiguous legacy house resolution.
function canonicalTypeIndex(context: any, trigger: any, event: any): number | undefined {
    if (event?.type !== TriggerEventType.DestroyedAllUnitsLand || trigger.hasUnknownEvents ||
        event.triggerId !== trigger.id || !Number.isSafeInteger(event.eventIndex) || event.eventIndex < 0 ||
        event.params?.length !== 2 || event.params[0] !== 0) return undefined;
    const raw = context.map.mapFile.getSection("Events")?.get(trigger.id);
    if (typeof raw !== "string") return undefined;
    const fields = raw.split(",");
    if (!/^(0|[1-9]\d*)$/.test(fields[0])) return undefined;
    const count = Number(fields[0]);
    if (!Number.isSafeInteger(count) || count > fields.length) return undefined;
    let at = 1, value: string | undefined;
    for (let i = 0; i < count; i++) {
        const type = fields[at++], arity = fields[at++];
        if (!/^(0|[1-9]\d*)$/.test(type ?? "") || !/^(0|1|2)$/.test(arity ?? "")) return undefined;
        const n = arity === "2" ? 2 : 1;
        const params = fields.slice(at, at + n);
        if (params.length !== n) return undefined;
        at += n;
        if (i === event.eventIndex) {
            if (type !== String(TriggerEventType.DestroyedAllUnitsLand) || arity !== "0") return undefined;
            value = params[0];
        }
    }
    if (at !== fields.length || !/^(0|[1-9]\d*)$/.test(value ?? "") || event.params[1] !== value) return undefined;
    const index = Number(value);
    return Number.isSafeInteger(index) ? index : undefined;
}

function resolveNativeOwner(context: any, type: number): any | undefined {
    const country = context.rules.stockYrTriggerCountryTypes?.[type];
    const houses = context.map.mapFile.houses;
    if (!country || !Array.isArray(houses) ||
        houses.filter((h: any) => normalize(h.country) === country).length !== 1) return undefined;
    const matches = context.getAllPlayers().filter((p: any) =>
        normalize(p.country?.id) === country || normalize(p.mapHouse?.country) === country);
    if (matches.length !== 1) return undefined;
    const owner = matches[0];
    return canonicalOwner(context, owner) && normalize(owner.country?.id) === country &&
        normalize(owner.mapHouse.country) === country ? owner : undefined;
}

// Native defaults: Naval=false, MaxPassengers=0. Reject ambiguous encodings
// rather than letting the engine's Number/default parser invent a count.
function canonicalFlag(section: any, key: string): boolean | undefined {
    const value = section.get(key);
    if (value === undefined) return false;
    return typeof value === "string" && /^(yes|no)$/i.test(value)
        ? value.toLowerCase() === "yes" : undefined;
}
function canonicalPassengers(section: any): number | undefined {
    const raw = section.get("Passengers");
    if (raw === undefined) return 0;
    if (typeof raw !== "string" || !/^(0|[1-9]\d*)$/.test(raw)) return undefined;
    const count = Number(raw);
    return Number.isSafeInteger(count) && count <= 0x7fffffff ? count : undefined;
}

function ordinaryHold(context: any, owner: any, vehicle: any, count: number,
    cargoSeen: Set<any>): boolean {
    const hold = vehicle.transportTrait;
    if (count === 0) return !hold;
    if (!(hold instanceof TransportTrait) || Object.getPrototypeOf(hold) !== TransportTrait.prototype ||
        vehicle.traits.getAll().filter((t: any) => t instanceof TransportTrait).length !== 1 ||
        !vehicle.traits.getAll().includes(hold) || hold.getMaxCapacity() !== count ||
        !hold.allowsManualEntry() || !hold.allowsManualUnload() || hold.hasQueuedEntry() ||
        hold.captureState().crashPassengersResolved || !Array.isArray(hold.units) ||
        new Set(hold.units).size !== hold.units.length) return false;
    let occupied = 0;
    for (const cargo of hold.units) {
        const r = cargo?.rules;
        if (!ordinaryInfantry(context, owner, cargo, true) || cargoSeen.has(cargo) ||
            !Number.isSafeInteger(r.size) || r.size <= 0 ||
            !Number.isSafeInteger(vehicle.rules.sizeLimit) || r.size > vehicle.rules.sizeLimit) return false;
        cargoSeen.add(cargo);
        occupied += r.size;
    }
    return occupied <= count && hold.getOccupiedCapacity() === occupied &&
        hold.getAvailableCapacity() === count - occupied;
}

interface OrdinaryVehicleRow { object: any; counted: boolean; }
// Every proved ordinary RTTI_UNIT contributes CurUnits; only Naval and
// MaxPassengers==0 subtracts from that total via OwnedNavy. Do not infer
// native classification from a weapon, current cargo, or movement alone.
function ordinaryVehicles(context: any, owner: any, cargoSeen: Set<any>): OrdinaryVehicleRow[] | undefined {
    const world = context.getWorld?.();
    if (!world || !canonicalOwner(context, owner)) return undefined;
    const owned = owner.getOwnedObjectsByType(ObjectType.Vehicle, true);
    const live = world.getAllObjects().filter((object: any) =>
        object.type === ObjectType.Vehicle && object.owner === owner);
    if (!Array.isArray(owned) || live.length !== owned.length ||
        new Set(owned).size !== owned.length) return undefined;
    const roster: OrdinaryVehicleRow[] = [];
    for (const object of owned) {
        const r = object?.rules;
        if (!r || r.type !== ObjectType.Vehicle || r.insignificant !== false || r.dontScore !== false ||
            r.undeploysInto || r.deploysInto || r.deployer || r.underwater || r.consideredAircraft ||
            r.balloonHover || r.organic || r.teleporter || r.slaved || r.enslaves || r.harvester ||
            r.spawns || r.gunner || r.openTopped || r.crashable || hasUnsupportedState(object) ||
            context.rules.vehicleRules.get(r.name) !== r || object.isVehicle?.() !== true ||
            object.owner !== owner || object.isSpawned !== true ||
            object.isDestroyed || object.isCrashing || object.isDisposed || object.limboData || object.onBridge ||
            !Number.isSafeInteger(object.id) || !world.hasObjectId(object.id) ||
            world.getObjectById(object.id) !== object || owner.getOwnedObjectById(object.id) !== object ||
            !live.includes(object)) return undefined;
        const section = context.rules.getIni().getSection(r.name);
        if (!section || canonicalFlag(section, "DontScore") !== false ||
            canonicalFlag(section, "Insignificant") !== false) return undefined;
        const naval = canonicalFlag(section, "Naval"), count = canonicalPassengers(section);
        if (naval === undefined || naval !== r.naval || count === undefined || count !== r.passengers) return undefined;
        if (naval) {
            const ship = r.locomotor === LocomotorType.Ship && r.movementZone === MovementZone.Water &&
                r.speedType === SpeedType.Float && object.zone === ZoneType.Water;
            const ferry = count > 0 && r.locomotor === LocomotorType.Hover &&
                r.movementZone === MovementZone.Amphibious && r.speedType === SpeedType.Hover &&
                (object.zone === ZoneType.Water || object.zone === ZoneType.Ground);
            if ((!ship && !ferry) || !ordinaryHold(context, owner, object, count, cargoSeen)) return undefined;
        } else {
            // Qualified counted ground body is the conventional tracked
            // Drive/Normal unit, no passenger/airborne/morphing special cases.
            if (count !== 0 || object.transportTrait || r.locomotor !== LocomotorType.Vehicle ||
                r.movementZone !== MovementZone.Normal || r.speedType !== SpeedType.Track ||
                object.zone !== ZoneType.Ground) return undefined;
        }
        roster.push({ object, counted: !(naval && count === 0) });
    }
    return roster;
}


function hasUnsupportedState(object: any): boolean {
    return !!(object.mindControllableTrait?.isActive?.() || object.parasiteableTrait?.isInfested?.() ||
        object.parasiteableTrait?.isParalyzed?.() || object.warpedOutTrait?.isActive?.() ||
        object.magnetizedTrait?.isActive?.());
}

function ordinaryInfantry(context: any, owner: any, object: any, cargo: boolean): boolean {
    const world = context.getWorld(), r = object?.rules;
    if (!r || r.type !== ObjectType.Infantry || r.insignificant !== false || r.dontScore !== false ||
        r.locomotor !== LocomotorType.Infantry || r.movementZone !== MovementZone.Infantry ||
        r.speedType !== SpeedType.Foot || r.naval || r.consideredAircraft || r.teleporter ||
        r.spawns || r.enslaves || r.slaved || r.undeploysInto || r.deploysInto || r.deployer ||
        r.vehicleThief || r.agent || r.gunner || r.openTopped || r.crashable || r.balloonHover ||
        object.transportTrait || object.isDestroyed || object.isDisposed || object.isCrashing ||
        object.onBridge || hasUnsupportedState(object) ||
        context.rules.infantryRules.get(r.name) !== r || object.isInfantry?.() !== true ||
        object.owner !== owner || !Number.isSafeInteger(object.id) ||
        owner.getOwnedObjectById(object.id) !== object ||
        !owner.getOwnedObjectsByType(ObjectType.Infantry, true).includes(object)) return false;
    const section = context.rules.getIni().getSection(r.name);
    if (!section || canonicalFlag(section, "DontScore") !== false ||
        canonicalFlag(section, "Insignificant") !== false || canonicalFlag(section, "Naval") !== false ||
        canonicalPassengers(section) !== 0 || r.passengers !== 0) return false;
    if (cargo) return object.isSpawned === false && object.limboData?.inTransport === true &&
        object.unitOrderTrait?.isIdle?.() === true && !world.hasObjectId(object.id);
    return object.isSpawned === true && !object.limboData && object.zone === ZoneType.Ground &&
        world.hasObjectId(object.id) && world.getObjectById(object.id) === object;
}

function ordinaryBuildings(context: any, owner: any): any[] | undefined {
    const world = context.getWorld(), owned = owner.getOwnedObjectsByType(ObjectType.Building, true);
    const live = world.getAllObjects().filter((o: any) => o.type === ObjectType.Building && o.owner === owner);
    if (!Array.isArray(owned) || new Set(owned).size !== owned.length || live.length !== owned.length) return undefined;
    for (const o of owned) {
        const r = o?.rules, foundation = o?.getFoundation?.();
        if (!r || r.type !== ObjectType.Building || r.insignificant !== false || r.dontScore !== false ||
            r.undeploysInto || r.deploysInto || r.deployer || r.canBeOccupied || r.bunker || r.hospital ||
            r.passengers !== 0 || o.garrisonTrait || o.transportTrait || o.hospitalTrait || o.tankBunkerTrait ||
            !Number.isSafeInteger(foundation?.width) || foundation.width <= 0 ||
            !Number.isSafeInteger(foundation?.height) || foundation.height <= 0 ||
            context.rules.buildingRules.get(r.name) !== r || o.isBuilding?.() !== true ||
            o.owner !== owner || o.isSpawned !== true || o.isDestroyed || o.isDisposed || o.limboData ||
            !Number.isSafeInteger(o.id) || !world.hasObjectId(o.id) || world.getObjectById(o.id) !== o ||
            owner.getOwnedObjectById(o.id) !== o || !live.includes(o)) return undefined;
        const section = context.rules.getIni().getSection(r.name);
        // Native BuildingTypeClass::IsVehicle is true for a 1x1 undeployer;
        // House::Tracking_Add also counts resource-gatherer undeployers as
        // CurUnits. Hold every raw/resolved undeployer rather than infer one.
        if (!section || section.get("UndeploysInto") !== undefined || section.get("DeploysInto") !== undefined ||
            canonicalFlag(section, "DontScore") !== false || canonicalFlag(section, "Insignificant") !== false ||
            canonicalFlag(section, "InfantryAbsorb") !== false || canonicalFlag(section, "UnitAbsorb") !== false ||
            canonicalFlag(section, "CanBeOccupied") !== false || canonicalFlag(section, "Hospital") !== false ||
            canonicalFlag(section, "Armory") !== false || canonicalFlag(section, "Bunker") !== false ||
            canonicalPassengers(section) !== 0) return undefined;
    }
    return owned;
}

interface OrdinaryRoster { objects: any[]; counted: number; }
function ordinaryRoster(context: any, owner: any): OrdinaryRoster | undefined {
    const world = context.getWorld?.();
    if (!world || !canonicalOwner(context, owner)) return undefined;
    // Native aircraft have a separate counter. This narrow proved slice has
    // no actual aircraft or unresolved aircraft-like chassis in the house.
    if (owner.getOwnedObjectsByType(ObjectType.Aircraft, true).length ||
        world.getAllObjects().some((o: any) => o.type === ObjectType.Aircraft && o.owner === owner)) return undefined;
    const cargoSeen = new Set<any>(), buildings = ordinaryBuildings(context, owner),
        vehicles = ordinaryVehicles(context, owner, cargoSeen);
    if (!buildings || !vehicles) return undefined;
    const infantry = owner.getOwnedObjectsByType(ObjectType.Infantry, true);
    const live = world.getAllObjects().filter((o: any) => o.type === ObjectType.Infantry && o.owner === owner);
    if (!Array.isArray(infantry) || new Set(infantry).size !== infantry.length ||
        infantry.length !== live.length + cargoSeen.size ||
        [...cargoSeen].some(o => !infantry.includes(o)) ||
        infantry.some((o: any) => !ordinaryInfantry(context, owner, o, cargoSeen.has(o)) ||
            (!cargoSeen.has(o) && !live.includes(o)))) return undefined;
    // Ordinary same-owner vehicle-held infantry remain CurInfantry; native
    // EnterTransport only removes active tracking, unlike absorbed infantry.
    const objects = [...buildings, ...vehicles.map(row => row.object), ...infantry];
    const allOwned = owner.getOwnedObjects(true);
    if (!Array.isArray(allOwned) || new Set(allOwned).size !== allOwned.length ||
        allOwned.length !== objects.length || allOwned.some((o: any) => !objects.includes(o))) return undefined;
    return { objects, counted: vehicles.filter(row => row.counted).length + infantry.length };
}

export interface StockCampaignLandClearedWitness { readonly owner: any; readonly typeIndex: number; }

/** Selected ordinary native Event56 standing CurUnits minus OwnedNavy and
 * CurInfantry, not a transient casualty latch. Initial authored/live roster
 * reconciliation prevents inventing a count for unsupported state. */
export function stockCampaignLandClearedWitness(
    context: any, trigger: any, event: any,
): StockCampaignLandClearedWitness | undefined {
    if (!selected(context)) return undefined;
    const triggerOwner = resolveTriggerHousePlayer(context, trigger);
    if (!canonicalOwner(context, triggerOwner) || trigger.houseName !== triggerOwner.mapHouse.name) return undefined;
    const type = canonicalTypeIndex(context, trigger, event);
    if (type === undefined) return undefined;
    const owner = resolveNativeOwner(context, type);
    if (!owner) return undefined;
    const roster = ordinaryRoster(context, owner);
    const authored = context.map.getInitialMapObjects?.()?.technos;
    if (!roster || !Array.isArray(authored)) return undefined;
    const objects = authored.filter((o: any) =>
        (o.type === ObjectType.Building || o.type === ObjectType.Vehicle || o.type === ObjectType.Infantry ||
        o.type === ObjectType.Aircraft) && o.owner === owner.mapHouse.name);
    const matched = objects.map((o: any) => roster.objects.filter(row => row.type === o.type && row.name === o.name &&
        row.tile?.rx === o.rx && row.tile?.ry === o.ry));
    if (objects.length !== roster.objects.length || matched.some(m => m.length !== 1) ||
        new Set(matched.map(m => m[0])).size !== roster.objects.length) return undefined;
    return Object.freeze({ owner, typeIndex: type });
}

/** Later unproved state holds false; never synthesize a native counter or
 * reinterpret a positive-capacity naval transport as OwnedNavy. */
export function stockCampaignLandClearedCount(context: any, witness: StockCampaignLandClearedWitness): number | undefined {
    if (!selected(context) || resolveNativeOwner(context, witness.typeIndex) !== witness.owner) return undefined;
    return ordinaryRoster(context, witness.owner)?.counted;
}

export function stockCampaignLandCleared(context: any, witness: StockCampaignLandClearedWitness): boolean {
    return stockCampaignLandClearedCount(context, witness) === 0;
}
