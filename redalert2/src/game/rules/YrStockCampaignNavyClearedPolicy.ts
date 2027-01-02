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
    if (event?.type !== TriggerEventType.DestroyedAllUnitsNaval || trigger.hasUnknownEvents ||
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
            if (type !== String(TriggerEventType.DestroyedAllUnitsNaval) || arity !== "0") return undefined;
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
    const world = context.getWorld();
    let occupied = 0;
    for (const cargo of hold.units) {
        const r = cargo?.rules;
        if (!r || cargoSeen.has(cargo) || cargo.type !== ObjectType.Infantry ||
            cargo.isInfantry?.() !== true || cargo.owner !== owner || cargo.isSpawned !== false ||
            cargo.isDestroyed || cargo.isCrashing || cargo.isDisposed || cargo.limboData?.inTransport !== true ||
            cargo.unitOrderTrait?.isIdle?.() !== true || !Number.isSafeInteger(cargo.id) ||
            world.hasObjectId(cargo.id) || owner.getOwnedObjectById(cargo.id) !== cargo ||
            !owner.getOwnedObjectsByType(ObjectType.Infantry, true).includes(cargo) ||
            context.rules.infantryRules.get(r.name) !== r || r.locomotor !== LocomotorType.Infantry ||
            r.movementZone !== MovementZone.Infantry || r.speedType !== SpeedType.Foot ||
            r.consideredAircraft || r.naval || r.teleporter || r.spawns || cargo.transportTrait ||
            !Number.isSafeInteger(r.size) || r.size <= 0 ||
            !Number.isSafeInteger(vehicle.rules.sizeLimit) || r.size > vehicle.rules.sizeLimit) return false;
        cargoSeen.add(cargo);
        occupied += r.size;
    }
    return occupied <= count && hold.getOccupiedCapacity() === occupied &&
        hold.getAvailableCapacity() === count - occupied;
}

interface OrdinaryVehicleRow { object: any; counted: boolean; }
// Native Tracking_Add/Remove updates OwnedNavy only for score-counted
// RTTI_UNIT with Naval and MaxPassengers==0; CurUnits is a different counter.
// For this selected slice admit only proved conventional live bodies. A
// passenger-capable vessel is excluded even when empty or genuinely loaded,
// independent of its weapon/load/movement. The unproved special graph is
// not approximated by a permissive fallback count.
function ordinaryRoster(context: any, owner: any): OrdinaryVehicleRow[] | undefined {
    const world = context.getWorld?.();
    if (!world || !canonicalOwner(context, owner)) return undefined;
    const owned = owner.getOwnedObjectsByType(ObjectType.Vehicle, true);
    const live = world.getAllObjects().filter((object: any) =>
        object.type === ObjectType.Vehicle && object.owner === owner);
    if (!Array.isArray(owned) || live.length !== owned.length ||
        new Set(owned).size !== owned.length) return undefined;
    const roster: OrdinaryVehicleRow[] = [], cargoSeen = new Set<any>();
    for (const object of owned) {
        const r = object?.rules;
        if (!r || r.type !== ObjectType.Vehicle || r.insignificant !== false || r.dontScore !== false ||
            r.undeploysInto || r.deploysInto || r.deployer || r.underwater || r.consideredAircraft ||
            r.balloonHover || r.organic || r.teleporter || r.slaved || r.enslaves || r.harvester ||
            r.spawns || r.gunner || r.openTopped || r.crashable ||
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
            // Actual qualified ignored ground body is the conventional tracked
            // Drive/Normal unit, no passenger/airborne/morphing special cases.
            if (count !== 0 || object.transportTrait || r.locomotor !== LocomotorType.Vehicle ||
                r.movementZone !== MovementZone.Normal || r.speedType !== SpeedType.Track ||
                object.zone !== ZoneType.Ground) return undefined;
        }
        roster.push({ object, counted: naval && count === 0 });
    }
    return roster;
}

export interface StockCampaignNavyClearedWitness { readonly owner: any; readonly typeIndex: number; }

/** One canonical standing Event55, with initial authored/live vehicle
 * roster agreement. A naval factory building or actual aircraft is not an
 * RTTI_UNIT. No synthetic native position/counter/latch is serialized. */
export function stockCampaignNavyClearedWitness(
    context: any, trigger: any, event: any,
): StockCampaignNavyClearedWitness | undefined {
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
    const vehicles = authored.filter((o: any) => o.type === ObjectType.Vehicle && o.owner === owner.mapHouse.name);
    const matched = vehicles.map((o: any) => roster.filter(row => row.object.name === o.name &&
        row.object.tile?.rx === o.rx && row.object.tile?.ry === o.ry));
    if (vehicles.length !== roster.length || matched.some(m => m.length !== 1) ||
        new Set(matched.map(m => m[0])).size !== roster.length) return undefined;
    return Object.freeze({ owner, typeIndex: type });
}

/** Native Event55 polls OwnedNavy, with no time-based latch. A later
 * unproved roster holds false; never substitute the other Event56 count. */
export function stockCampaignNavyCleared(
    context: any, witness: StockCampaignNavyClearedWitness,
): boolean {
    if (!selected(context) || resolveNativeOwner(context, witness.typeIndex) !== witness.owner) return false;
    const roster = ordinaryRoster(context, witness.owner);
    return roster !== undefined && roster.every(row => !row.counted);
}
