import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { ObjectType } from "@/engine/type/ObjectType";
import { FactoryProduceUnitEvent } from "@/game/event/FactoryProduceUnitEvent";
import { EventType } from "@/game/event/EventType";
import { isOfflineSoloCampaignReplayOpts } from "@/game/gameopts/CampaignReplayOpts";
import { hasLanCanonicalHashMarker } from "@/game/gameopts/LanCanonicalHashPolicy";
import { YR_ORDINARY_AREA_ARMOR_POLICY } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import { resolveTriggerHousePlayer } from "./HouseReference";

export type StockCampaignBuiltInfantryRow = { owner: number; typeIndex: number };

function selected(context: any): boolean {
    return context?.campaignMode === true && context.soloCampaignSelection === true &&
        context.map?.mapFile?.isCampaign === true &&
        context.rules?.yrOrdinaryAreaArmorPolicy === YR_ORDINARY_AREA_ARMOR_POLICY &&
        context.rules.multiEngineerPolicy === "legacy" && context.rules.phobosEdition === "none" &&
        context.rules.npatchEdition === "none" && isOfflineSoloCampaignReplayOpts(context.gameOpts) &&
        !hasLanCanonicalHashMarker(context.gameOpts);
}

function ownerSlot(context: any, owner: any): number | undefined {
    const slot = owner?.playerListIndex, house = owner?.mapHouse, map = context.map.mapFile;
    if (!Number.isSafeInteger(slot) || slot < 0 || context.getAllPlayers?.()[slot] !== owner ||
        !house || owner.isNeutral || owner.isObserver || !map.houses?.includes(house) ||
        map.houses.filter((h: any) => h.name === house.name || h.index === house.index).length !== 1 ||
        context.getPlayerByHouseName?.(house.name) !== owner) return undefined;
    return slot;
}

function nativeInfantryType(context: any, index: number): any | undefined {
    if (!Number.isSafeInteger(index) || index < 0) return undefined;
    try {
        const rule = context.rules.getTechnoByInternalId(index, ObjectType.Infantry);
        if (rule?.index === index && context.rules.infantryRules?.get(rule.name) === rule) return rule;
    } catch { /* unresolved native type */ }
    return undefined;
}

// The parser substitutes zero for an absent parameter. Require the actual
// authored native one-operand encoding before changing a condition's policy.
function canonicalEvent(context: any, trigger: any, event: any): number | undefined {
    if (event?.type !== TriggerEventType.BuildInfantry || trigger.hasUnknownEvents ||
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
        const params = fields.slice(at, at + (arity === "2" ? 2 : 1));
        if (params.length !== (arity === "2" ? 2 : 1)) return undefined;
        at += params.length;
        if (i === event.eventIndex) {
            if (type !== String(TriggerEventType.BuildInfantry) || arity !== "0") return undefined;
            value = params[0];
        }
    }
    if (at !== fields.length || !/^(0|[1-9]\d*)$/.test(value ?? "") || event.params[1] !== value) return undefined;
    const index = Number(value);
    return nativeInfantryType(context, index) ? index : undefined;
}

/** Native HouseClass::Just_Built retains a category-local type after successful
 * production placement; TEVENT_BUILD_INFANTRY polls it even after enable.
 * The existing paid FactoryProduceUnit event denotes a real accepted normal
 * production delivery, not a free spawn, a completed queue alone or rally arrival.
 */
export class StockCampaignBuildInfantry {
    private readonly watchers = new Map<any, { owner: any; slot: number; typeIndex: number }>();
    private readonly owners = new Set<number>();
    private readonly last = new Map<number, number>();

    init(context: any): void {
        this.watchers.clear();
        this.owners.clear();
        this.last.clear();
        if (!selected(context)) return;
        for (const trigger of context.map.getTriggers?.() ?? []) {
            const owner = resolveTriggerHousePlayer(context, trigger);
            const slot = ownerSlot(context, owner);
            if (slot === undefined || trigger.houseName !== owner.mapHouse.name) continue;
            for (const event of trigger.events ?? []) {
                const typeIndex = canonicalEvent(context, trigger, event);
                if (typeIndex === undefined) continue;
                this.watchers.set(event, { owner, slot, typeIndex });
                this.owners.add(slot);
            }
        }
    }

    observe(context: any, event: unknown): void {
        if (!this.owners.size || !(event instanceof FactoryProduceUnitEvent) ||
            Object.getPrototypeOf(event) !== FactoryProduceUnitEvent.prototype ||
            event.type !== EventType.FactoryProduceUnit || event.paid !== true ||
            event.cloningSource !== undefined) return;
        const actor = event.target;
        if (actor?.type !== ObjectType.Infantry || actor.isInfantry?.() !== true) return;
        const slot = ownerSlot(context, actor.owner);
        if (slot === undefined || !this.owners.has(slot)) return;
        const index = actor.rules?.index, world = context.getWorld?.();
        const rule = nativeInfantryType(context, index);
        // Ambiguous actual paid infantry must never leave a stale matching
        // type behind. No synthetic receipt, actor reference or price heuristic.
        if (!rule || rule !== actor.rules ||
            !Number.isSafeInteger(actor.id) || !world?.hasObjectId?.(actor.id) ||
            world.getObjectById?.(actor.id) !== actor || actor.isSpawned !== true) {
            this.last.delete(slot);
            return;
        }
        this.last.set(slot, index);
    }

    check(event: any, owner: any): boolean | undefined {
        const watch = this.watchers.get(event);
        return watch ? watch.owner === owner && this.last.get(watch.slot) === watch.typeIndex : undefined;
    }

    capture(): StockCampaignBuiltInfantryRow[] | undefined {
        return this.last.size ? [...this.last].sort(([a], [b]) => a - b)
            .map(([owner, typeIndex]) => ({ owner, typeIndex })) : undefined;
    }

    /** The real replay constructs the latch. Never install offered state. */
    validateOffered(state: any): void {
        const actual = this.capture(), own = !!state && Object.prototype.hasOwnProperty.call(state, "stockBuiltInfantry");
        const offered = state?.stockBuiltInfantry;
        const valid = actual === undefined ? !own :
            own && Array.isArray(offered) && offered.length === actual.length &&
            offered.every((row: any, i: number) => row && typeof row === "object" &&
                Reflect.ownKeys(row).length === 2 && Object.keys(row).sort().join(",") === "owner,typeIndex" &&
                row.owner === actual[i]!.owner && row.typeIndex === actual[i]!.typeIndex);
        if (!valid) throw new Error("Cannot restore stock campaign Build Infantry latch without exact replay evidence");
    }
}
