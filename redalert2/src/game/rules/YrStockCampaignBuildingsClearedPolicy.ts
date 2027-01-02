import { ObjectType } from "@/engine/type/ObjectType";
import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { isOfflineSoloCampaignReplayOpts } from "@/game/gameopts/CampaignReplayOpts";
import { hasLanCanonicalHashMarker } from "@/game/gameopts/LanCanonicalHashPolicy";
import { YR_ORDINARY_AREA_ARMOR_POLICY } from "./YrOrdinaryAreaArmorPolicy";
import { resolveTriggerHousePlayer } from "@/game/trigger/HouseReference";

export const YR_STOCK_CAMPAIGN_BUILDINGS_CLEARED_POLICY = "yr-stock-campaign-buildings-cleared-v1" as const;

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
    if (event?.type !== TriggerEventType.DestroyedAllBuildings || trigger.hasUnknownEvents ||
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
            if (type !== String(TriggerEventType.DestroyedAllBuildings) || arity !== "0") return undefined;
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

// Native Tracking_Add/Remove omit insignificant and DontScore units and
// classify certain undeploying buildings as CurUnits. Do not approximate any
// of those special counts. Validate actual live ownership indexes against the
// world; an unproven roster cannot establish a zero-building objective.
function ordinaryRoster(context: any, owner: any): any[] | undefined {
    const world = context.getWorld?.();
    if (!world || !canonicalOwner(context, owner)) return undefined;
    const owned = owner.getOwnedObjectsByType(ObjectType.Building, true);
    const live = world.getAllObjects().filter((object: any) =>
        object.type === ObjectType.Building && object.owner === owner);
    if (!Array.isArray(owned) || live.length !== owned.length ||
        new Set(owned).size !== owned.length) return undefined;
    for (const object of owned) {
        const r = object?.rules;
        if (!r || r.type !== ObjectType.Building || r.insignificant !== false || r.dontScore !== false ||
            r.undeploysInto || r.deploysInto || context.rules.buildingRules.get(r.name) !== r ||
            object.isBuilding?.() !== true || object.owner !== owner ||
            object.isSpawned !== true || object.isDestroyed || object.limboData ||
            !Number.isSafeInteger(object.id) || !world.hasObjectId(object.id) ||
            world.getObjectById(object.id) !== object || owner.getOwnedObjectById(object.id) !== object ||
            !live.includes(object)) return undefined;
    }
    return owned;
}

export interface StockCampaignBuildingsClearedWitness { readonly owner: any; readonly typeIndex: number; }

/** Native Event10 is a standing CurBuildings predicate. A canonical owner
 * with an independently proved ordinary initial roster is admitted; no
 * synthetic tracking counter or destruction-event latch is introduced. */
export function stockCampaignBuildingsClearedWitness(
    context: any, trigger: any, event: any,
): StockCampaignBuildingsClearedWitness | undefined {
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
    const structures = authored.filter((o: any) => o.type === ObjectType.Building && o.owner === owner.mapHouse.name);
    const matched = structures.map((o: any) => roster.filter(a => a.name === o.name &&
        a.tile?.rx === o.rx && a.tile?.ry === o.ry));
    if (structures.length !== roster.length || matched.some(m => m.length !== 1) ||
        new Set(matched.map(m => m[0])).size !== roster.length) return undefined;
    return Object.freeze({ owner, typeIndex: type });
}

/** Reevaluate the live predicate at every normal trigger poll. If a later
 * ownership/representation leaves the proved ordinary scope, hold false. */
export function stockCampaignBuildingsCleared(
    context: any, witness: StockCampaignBuildingsClearedWitness,
): boolean {
    if (!selected(context) || resolveNativeOwner(context, witness.typeIndex) !== witness.owner) return false;
    const roster = ordinaryRoster(context, witness.owner);
    return roster !== undefined && roster.length === 0;
}
