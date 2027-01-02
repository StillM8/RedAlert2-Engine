import { DestroyedAllUnitsLandCondition } from "./condition/DestroyedAllUnitsLandCondition";
import { DestroyedAllUnitsNavalCondition } from "./condition/DestroyedAllUnitsNavalCondition";
import { DestroyedAllBuildingsCondition } from "./condition/DestroyedAllBuildingsCondition";
import { StockCampaignBuildInfantry, type StockCampaignBuiltInfantryRow } from "./StockCampaignBuildInfantry";
import { indexTagsById } from "@/data/map/tag/TagIdIndex";
import { ObjectType } from "@/engine/type/ObjectType";
import type { PhobosMissionVariables, PhobosVariableSnapshot } from "@/extensions/phobos/MissionVariables";
import { variableKey } from "@/game/trigger/MissionVariableId";
import { fnv32aStrings } from "@/util/math";
import { scalarStateHash } from "@/util/stateHash";
import { TagRepeatType } from "@/data/map/tag/TagRepeatType";
import { TriggerActionType } from "@/data/map/trigger/TriggerActionType";
import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { EventType } from "@/game/event/EventType";
import { ObjectOwnerChangeEvent } from "@/game/event/ObjectOwnerChangeEvent";
import { ObjectDestroyEvent } from "@/game/event/ObjectDestroyEvent";
import { ObjectUnspawnEvent } from "@/game/event/ObjectUnspawnEvent";
import { GameObject } from "@/game/gameobject/GameObject";
import { TriggerExecutorFactory } from "@/game/trigger/TriggerExecutorFactory";
import {
    canRememberTriggerEvent,
    isPersistentTriggerEvent,
    isTemporalTriggerEvent,
    StatefulTriggerCondition,
    TriggerCondition,
    type TriggerConditionProgress,
} from "@/game/trigger/TriggerCondition";
import { TriggerConditionFactory } from "@/game/trigger/TriggerConditionFactory";
import { CompositeDisposable } from "@/util/disposable/CompositeDisposable";
import { Variable } from "@/data/map/Variable";
import { Trigger } from "@/data/map/trigger/Trigger";
import { TriggerExecutor } from "@/game/trigger/TriggerExecutor";
import { MapObject } from "@/data/map/MapObjects";
import { resolveHousePlayer, resolveTriggerHousePlayer } from "@/game/trigger/HouseReference";

type TriggerInstance = {
    trigger: Trigger;
    conditions: TriggerCondition[];
    targets: MapObject[];
    remainingTargets: Set<MapObject>;
    disabled: boolean;
    finished: boolean;
    eventMarks: Set<number>;
    markedForDestruction: boolean;
};

type TagRuntime = {
    id: string;
    tag: any;
    lifetime: TagRepeatType;
    targets: MapObject[];
    remainingTargets: Set<MapObject>;
    markedForDestruction: boolean;
    destroyed: boolean;
    firstTrigger?: any;
    triggerChain: any[];
    allowWin: boolean;
};

export const TRIGGER_MANAGER_STATE_VERSION = 1 as const;

export interface TriggerManagerConditionState {
    eventIndex: number;
    eventType: number;
    state: TriggerConditionProgress;
}

export interface TriggerManagerInstanceState {
    id: string;
    disabled: boolean;
    finished: boolean;
    remainingTargets: string[];
    eventMarks?: number[];
    markedForDestruction?: boolean;
    /** Absent in legacy v1 saves: keep the progress reconstructed by replay. */
    conditionProgress?: TriggerManagerConditionState[];
}

export interface TriggerManagerAllowWinHoldState {
    playerIndex?: number;
    house?: string;
    count: number;
}

// Replay-matched proof only: never fabricate an event or restore references
// from untrusted operands. Tuple order is event type, target ID/type/name,
// previous owner slot, current target owner slot.
type PendingOwnerChangeIdentity = [EventType.ObjectOwnerChange, number, number, string, number, number];
interface PendingOwnerChangeProof {
    version: 1;
    tick: number;
    events: PendingOwnerChangeIdentity[];
}
// Additional proof for the scripted-death qualification fixture: terminal
// infantry death with no attacker and nonincidental disposition, paired in
// order with unspawn of the same dead object. The payload cannot identify
// a unique source action, so eligibility is structural, not action provenance.
type PendingScriptedInfantryDeathIdentity =
    [EventType.ObjectDestroy, number, ObjectType.Infantry, string, number, null, false] |
    [EventType.ObjectUnspawn, number, ObjectType.Infantry, string, number];
interface PendingScriptedInfantryDeathProof {
    version: 1;
    tick: number;
    events: PendingScriptedInfantryDeathIdentity[];
}

export interface TriggerManagerState {
    version: typeof TRIGGER_MANAGER_STATE_VERSION;
    phobosVariables?: PhobosVariableSnapshot;
    stockBuiltInfantry?: StockCampaignBuiltInfantryRow[];
    instances: TriggerManagerInstanceState[];
    /** Completed one-shot actions may have no replay command (e.g. local unit selection). */
    retired?: { triggers: string[]; tags: string[] };
    globalVariables: [string, boolean][];
    localVariables: [string, boolean][];
    pendingEventCount: number;
    pendingOwnerChanges?: PendingOwnerChangeProof;
    pendingScriptedInfantryDeaths?: PendingScriptedInfantryDeathProof;
    pendingTagDestructions?: string[];
    allowWinHolds?: TriggerManagerAllowWinHoldState[];
}

type TriggerManagerRestorePlan = {
    applyPhobos?: ()=>void;
    preservePendingEvents: boolean;
    retiredTriggers: Set<string>;
    retiredTags: Set<string>;
    restores: Array<{
        instance: TriggerInstance;
        disabled: boolean;
        finished: boolean;
        remaining: Set<MapObject>;
        eventMarks: Set<number>;
        applyConditionProgress: Array<() => void>;
        markedForDestruction: boolean;
    }>;
    globalVariables: Map<string, Variable>;
    localVariables: Map<string, Variable>;
    pendingTagDestructions: Set<string>;
    allowWinHolds: Map<string | number, number>;
};

function compareText(left: string, right: string): number {
    return left < right ? -1 : left > right ? 1 : 0;
}

function keyOf(value: unknown): string {
    return value === undefined || value === null ? "" : String(value);
}

function tagLifetime(tag: any): TagRepeatType {
    const raw = Number(tag?.lifetime ?? tag?.repeatType ?? tag?.persistence ?? TagRepeatType.Volatile);
    if (raw === TagRepeatType.SemiPersistent || raw === TagRepeatType.Persistent) {
        return raw as TagRepeatType;
    }
    return TagRepeatType.Volatile;
}

function isSemiPersistentTag(tag: any): boolean {
    return tagLifetime(tag) === TagRepeatType.SemiPersistent;
}

function tagIdOf(value: any): string {
    if (value && typeof value === "object") {
        return keyOf(value.id);
    }
    return keyOf(value);
}

function triggerReferenceMatches(trigger: any, reference: string): boolean {
    const normalized = reference.toLocaleLowerCase("en-US");
    return keyOf(trigger?.id).toLocaleLowerCase("en-US") === normalized ||
        keyOf(trigger?.name).toLocaleLowerCase("en-US") === normalized;
}

function firstTagForTrigger(trigger: any): any {
    const seen = new Set<any>();
    let current = trigger;
    while (current && !seen.has(current)) {
        if (current.tag !== undefined && current.tag !== null) {
            return current.tag;
        }
        seen.add(current);
        current = current.attachedTrigger;
    }
    return undefined;
}

function triggerBelongsToTag(trigger: any, id: string): boolean {
    const seen = new Set<any>();
    let current = trigger;
    while (current && !seen.has(current)) {
        if (tagIdOf(current.tag) === id) {
            return true;
        }
        seen.add(current);
        current = current.attachedTrigger;
    }
    return false;
}

function isAllowWinAction(action: any): boolean {
    const type = action?.type;
    return type === TriggerActionType.AllowWin ||
        (typeof type === "string" &&
            (type.trim() === String(TriggerActionType.AllowWin) ||
                type.toLocaleLowerCase("en-US").replace(/[^a-z0-9]/g, "") === "allowwin"));
}

function triggerHasAllowWin(trigger: any): boolean {
    return (trigger?.actions ?? []).some(isAllowWinAction);
}

function allowWinKeyOf(player: any): string | number | undefined {
    if (player && Number.isSafeInteger(player.playerListIndex) && player.playerListIndex >= 0) {
        return player.playerListIndex;
    }
    const name = String(player?.name ?? player?.houseName ?? "").trim();
    return name ? `house:${name.toLocaleLowerCase("en-US")}` : undefined;
}

function mapObjectFingerprint(mapObject: any): string {
    return `${mapObject?.name ?? ""}|${mapObject?.type ?? ""}|${mapObject?.rx ?? -1}|${mapObject?.ry ?? -1}`;
}

function conditionEventIndex(condition: any, fallback: number): number {
    const value = condition?.event?.eventIndex;
    return Number.isSafeInteger(value) ? value : fallback;
}

function conditionIsTemporal(condition: any, event = condition?.event): boolean {
    if (typeof condition?.temporal === "boolean") {
        return condition.temporal;
    }
    return isTemporalTriggerEvent(event);
}

function conditionCanRemember(condition: any, event = condition?.event): boolean {
    if (!conditionIsTemporal(condition, event)) {
        return false;
    }
    if (typeof condition?.rememberable === "boolean") {
        return condition.rememberable;
    }
    if (typeof condition?.canRemember === "boolean") {
        return condition.canRemember;
    }
    if (event === undefined && condition?.temporal === true) {
        return true;
    }
    return canRememberTriggerEvent(event);
}

function aresSpecificEventPriority(instance: TriggerInstance): number {
    const eventTypes = instance.conditions.map((condition, index) =>
        Number(condition.event?.type ?? instance.trigger?.events?.[index]?.type));
    if (eventTypes.includes(TriggerEventType.ReverseEngineersType) ||
        eventTypes.includes(TriggerEventType.AbductedByHouse) ||
        eventTypes.includes(TriggerEventType.AbductsSomethingOfHouse) ||
        eventTypes.includes(TriggerEventType.DestroyedByHouse) ||
        eventTypes.includes(TriggerEventType.UnderEMPByHouse) ||
        eventTypes.includes(TriggerEventType.RemovedEMPByHouse) ||
        eventTypes.includes(TriggerEventType.DriverKilledByHouse) ||
        eventTypes.includes(TriggerEventType.VehicleTakenByHouse)) return 0;
    if (eventTypes.includes(TriggerEventType.ReverseEngineersAnything) ||
        eventTypes.includes(TriggerEventType.Abducted) ||
        eventTypes.includes(TriggerEventType.AbductsSomething) ||
        eventTypes.includes(TriggerEventType.DestroyedByAny) ||
        eventTypes.includes(TriggerEventType.UnderEMP) ||
        eventTypes.includes(TriggerEventType.RemovedEMP) ||
        eventTypes.includes(TriggerEventType.DriverKilled) ||
        eventTypes.includes(TriggerEventType.VehicleTaken)) return 1;
    return 2;
}

function triggerHasEventType(instance: TriggerInstance, type: TriggerEventType): boolean {
    return instance.conditions.some((condition, index) =>
        Number(condition.event?.type ?? instance.trigger?.events?.[index]?.type) === type);
}

function hasReverseEngineeringEvent(events: any[], kind: "type" | "anything"): boolean {
    return events.some((event) =>
        event?.type === EventType.AresReverseEngineering && event.kind === kind);
}

function hasOrderedEmpTriggerEvents(events: any[], instances: TriggerInstance[]): boolean {
    const hasSpecificDisable = instances.some(instance => triggerHasEventType(instance, TriggerEventType.UnderEMPByHouse));
    const hasGenericDisable = instances.some(instance => triggerHasEventType(instance, TriggerEventType.UnderEMP));
    const hasSpecificEnable = instances.some(instance => triggerHasEventType(instance, TriggerEventType.RemovedEMPByHouse));
    const hasGenericEnable = instances.some(instance => triggerHasEventType(instance, TriggerEventType.RemovedEMP));
    const hasDisableEvent = events.some(event => event?.type === EventType.AresEmpStateChange && event.underEMP === true);
    const hasEnableEvent = events.some(event => event?.type === EventType.AresEmpStateChange && event.underEMP === false);
    return (hasDisableEvent && hasSpecificDisable && hasGenericDisable) ||
        (hasEnableEvent && hasSpecificEnable && hasGenericEnable);
}

function hasOrderedDriverTriggerEvents(events: any[], instances: TriggerInstance[]): boolean {
    return events.some(event => event?.type === EventType.AresDriverKilled) &&
        instances.some(instance => triggerHasEventType(instance, TriggerEventType.DriverKilledByHouse)) &&
        instances.some(instance => triggerHasEventType(instance, TriggerEventType.DriverKilled));
}

function hasOrderedVehicleTakenEvents(events: any[], instances: TriggerInstance[]): boolean {
    const hasEntry = events.some(event => event?.type === EventType.EnterObject);
    return hasEntry &&
        instances.some(instance => triggerHasEventType(instance, TriggerEventType.EnteredBy)) &&
        (instances.some(instance => triggerHasEventType(instance, TriggerEventType.VehicleTakenByHouse)) ||
            instances.some(instance => triggerHasEventType(instance, TriggerEventType.VehicleTaken)));
}

function hasOrderedAbductionEvents(events: any[], instances: TriggerInstance[]): boolean {
    const hasAbduction = events.some(event => event?.type === EventType.AresAbduction);
    const hasAbductedPair = instances.some(instance => triggerHasEventType(instance, TriggerEventType.AbductedByHouse)) &&
        instances.some(instance => triggerHasEventType(instance, TriggerEventType.Abducted));
    const hasAbductsPair = instances.some(instance => triggerHasEventType(instance, TriggerEventType.AbductsSomethingOfHouse)) &&
        instances.some(instance => triggerHasEventType(instance, TriggerEventType.AbductsSomething));
    return hasAbduction && (hasAbductedPair || hasAbductsPair);
}

function conditionEventIndexes(instance: TriggerInstance): Set<number> {
    return new Set(instance.conditions.map((condition, index) => conditionEventIndex(condition, index)));
}

function statefulConditions(instance: TriggerInstance) {
    return (instance.conditions ?? []).flatMap((condition, index) =>
        condition instanceof StatefulTriggerCondition ? [{
            condition, eventIndex: conditionEventIndex(condition, index), eventType: condition.event.type as number,
        }] : []);
}

function captureConditionProgress(instance: TriggerInstance): TriggerManagerConditionState[] {
    // The manager evaluates conditions in reverse source order; the wire
    // identity is the authored event index, including for repeated event types.
    return statefulConditions(instance).sort((a, b) => a.eventIndex - b.eventIndex)
        .map(({ condition, eventIndex, eventType }) => ({ eventIndex, eventType, state: condition.captureProgress() }));
}

function prepareConditionProgress(instance: TriggerInstance, entry: TriggerManagerInstanceState): Array<() => void> {
    if (entry.conditionProgress === undefined) return [];
    const expected = new Map(statefulConditions(instance).map(owner => [owner.eventIndex, owner]));
    if (!Array.isArray(entry.conditionProgress) || entry.conditionProgress.length !== expected.size) {
        throw new Error(`Invalid condition progress for trigger ${entry.id}: incomplete event list`);
    }
    const apply: Array<() => void> = [];
    for (const item of entry.conditionProgress) {
        const owner = item && expected.get(item.eventIndex);
        if (!owner || !Number.isSafeInteger(item.eventIndex) || item.eventIndex < 0 ||
            item.eventType !== owner.eventType || !Number.isSafeInteger(item.eventType)) {
            throw new Error(`Invalid condition progress for trigger ${entry.id}: duplicate or mismatched event`);
        }
        apply.push(owner.condition.prepareProgressRestore(item.state));
        expected.delete(item.eventIndex);
    }
    return apply;
}

function resolveDifficulty(context: any): "easy" | "medium" | "hard" {
    const raw = context.triggerDifficulty ?? context.difficulty ?? context.gameDifficulty ??
        context.campaignDifficulty ?? context.localPlayer?.difficulty ??
        context.localPlayer?.aiDifficulty ?? context.gameOpts?.difficulty;
    if (typeof raw === "string") {
        const value = raw.trim().toLowerCase();
        if (["easy", "easiest"].includes(value)) return "easy";
        if (["hard", "hardest", "brutal"].includes(value)) return "hard";
        return "medium";
    }
    if (raw === 2) return "easy";
    if (raw === 0 || raw === 3 || raw === 5) return "hard";
    return "medium";
}

export function isTriggerEnabledForDifficulty(trigger: any, context: any): boolean {
    return trigger?.difficulties?.[resolveDifficulty(context)] !== false;
}

export class TriggerManager {
    private disposed = false;
    private disposables: CompositeDisposable;
    private triggerInstances: Map<string, TriggerInstance>;
    private readonly retiredTriggerIds = new Set<string>();
    private targetsByTag: Map<string, MapObject[]>;
    private tagRuntimes: Map<string, TagRuntime>;
    private conditionFactory: TriggerConditionFactory;
    private executorFactory: TriggerExecutorFactory;
    private pendingGameEvents: any[];
    phobosVariables?: PhobosMissionVariables;
    private globalVariables: Map<string, Variable>;
    private localVariables: Map<string, Variable>;
    private pendingTagDestructions: Set<string>;
    private pendingSemiDetachments: Map<string, MapObject[]>;
    private springingTags: Set<string>;
    private allowWinHolds: Map<string | number, number>;
    private context?: any;

    constructor() {
        this.disposables = new CompositeDisposable();
        this.triggerInstances = new Map();
        this.targetsByTag = new Map();
        this.tagRuntimes = new Map();
        this.conditionFactory = new TriggerConditionFactory();
        this.executorFactory = new TriggerExecutorFactory();
        this.pendingGameEvents = [];
        this.globalVariables = new Map();
        this.localVariables = new Map();
        this.pendingTagDestructions = new Set();
        this.pendingSemiDetachments = new Map();
        this.springingTags = new Set();
        this.allowWinHolds = new Map();
    }

    private readonly stockBuildInfantry = new StockCampaignBuildInfantry();

    validateStockBuildInfantry(state: unknown): void {
        this.stockBuildInfantry.validateOffered(state);
    }

    checkStockBuildInfantry(event: any, owner: any): boolean | undefined {
        return this.stockBuildInfantry.check(event, owner);
    }

    init(context: GameContext): void {
        this.triggerInstances.clear();
        this.retiredTriggerIds.clear();
        this.targetsByTag.clear();
        this.tagRuntimes.clear();
        this.pendingTagDestructions.clear();
        this.pendingSemiDetachments.clear();
        this.springingTags.clear();
        this.allowWinHolds.clear();
        this.globalVariables.clear();
        this.localVariables.clear();
        this.pendingGameEvents.length = 0;
        this.context = context;
        this.stockBuildInfantry.init(context);

        const authoredTags = [...(context.map.getTags?.() ?? [])];
        const findTag = indexTagsById(authoredTags);
        const initialObjects = context.map.getInitialMapObjects?.()?.["technos"] ?? [];
        for (const obj of initialObjects) {
            const id = keyOf(obj.tag);
            if (!id || id.toLocaleLowerCase("en-US") === "<none>") {
                continue;
            }
            const tile = context.map.tiles?.getByMapCoords?.(obj.rx, obj.ry);
            if (!tile) {
                continue;
            }
            const authoredTag = findTag(id);
            const candidates = context.map.getObjectsOnTile?.(tile)
                ?.filter((entry: any) => entry.name === obj.name && entry.type === obj.type) ?? [];
            // Infantry can share the same tile and type. Match the actual
            // placed attachment and authored subcell, never a different
            // infantry simply because it was spawned first on this tile.
            const mapObj = obj.type === ObjectType.Infantry && Number.isSafeInteger(obj.subCell)
                ? candidates.find((entry: any) => authoredTag &&
                    entry.tag === authoredTag && entry.position?.subCell === obj.subCell)
                : candidates[0];
            if (mapObj) {
                this.addTarget(authoredTag?.id ?? id, mapObj);
            }
        }
        for (const cellTag of context.map.getCellTags?.() ?? []) {
            const id = keyOf(cellTag.tagId);
            if (!id || id.toLocaleLowerCase("en-US") === "<none>") {
                continue;
            }
            const tile = context.map.tiles?.getByMapCoords?.(cellTag.coords.x, cellTag.coords.y);
            if (tile) {
                this.addTarget(findTag(id)?.id ?? id, tile);
            }
            else {
                console.warn(`CellTag out of bounds at (${cellTag.coords.x}, ${cellTag.coords.y}). Skipping.`);
            }
        }
        for (const tag of authoredTags) {
            this.ensureTagRuntime(tag, this.targetsByTag.get(tagIdOf(tag)));
        }
        for (const [id, variable] of (this.phobosVariables ? [] : context.map.getVariables?.() ?? [])) {
            const target = variable.isGlobal ? this.globalVariables : this.localVariables;
            const key = variableKey(id);
            if (key !== undefined) target.set(key, variable.clone());
        }
        for (const trigger of context.map.getTriggers?.() ?? []) {
            const tagRuntime = this.ensureTagRuntime(trigger.tag, this.targetsByTag.get(tagIdOf(trigger.tag)));
            this.triggerInstances.set(trigger.id, this.createTriggerInstance(trigger, context, tagRuntime));
        }
        this.indexTagChains(context);
        this.initializeAllowWinHolds(context);
        const subscribe = context.events?.subscribe;
        if (subscribe) {
            const subscription = subscribe.call(context.events, event => {
                this.stockBuildInfantry.observe(context, event);
                this.pendingGameEvents.push(event);
            });
            if (subscription) {
                this.disposables.add(subscription);
            }
        }
    }

    private addTarget(id: string, target: MapObject): void {
        if (!id || !target) {
            return;
        }
        let targets = this.targetsByTag.get(id);
        if (!targets) {
            targets = [];
            this.targetsByTag.set(id, targets);
        }
        if (!targets.includes(target)) {
            targets.push(target);
        }
    }

    private indexTagChains(context: any): void {
        const triggers = [...(context.map?.getTriggers?.() ?? [])];
        const grouped = new Map<string, any[]>();
        const incoming = new Set<any>();
        for (const trigger of triggers) {
            if (trigger?.attachedTrigger) {
                incoming.add(trigger.attachedTrigger);
            }
            const id = tagIdOf(firstTagForTrigger(trigger));
            if (!id) {
                continue;
            }
            const group = grouped.get(id) ?? [];
            group.push(trigger);
            grouped.set(id, group);
        }
        for (const [id, group] of grouped) {
            const runtime = this.tagRuntimes.get(id) ?? this.ensureTagRuntime(group[0]?.tag);
            if (!runtime) {
                continue;
            }
            const authoredFirst = runtime.tag?.triggerId
                ? group.find(trigger => triggerReferenceMatches(trigger, keyOf(runtime.tag.triggerId)))
                : undefined;
            const first = authoredFirst ?? group.find(trigger => !incoming.has(trigger)) ?? group[0];
            const chain: any[] = [];
            const seen = new Set<any>();
            let current = first;
            while (current && !seen.has(current)) {
                seen.add(current);
                if (tagIdOf(firstTagForTrigger(current)) !== id) {
                    break;
                }
                chain.push(current);
                current = current.attachedTrigger;
            }
            runtime.firstTrigger = first;
            runtime.triggerChain = chain;
            runtime.allowWin = chain.some(triggerHasAllowWin);
        }
    }

    private initializeAllowWinHolds(context: any): void {
        for (const runtime of this.tagRuntimes.values()) {
            if (!runtime.allowWin) {
                continue;
            }
            const first = runtime.firstTrigger ?? runtime.triggerChain[0];
            const player = first
                ? resolveTriggerHousePlayer(context, first) ?? context.resolveMapOwner?.(first.houseName)
                : undefined;
            const key = allowWinKeyOf(player);
            if (key !== undefined) {
                this.incrementAllowWinHold(key);
            }
        }
    }

    private resolveAllowWinPlayer(house: any, context: any = this.context): any | undefined {
        if (house && typeof house === "object" && allowWinKeyOf(house) !== undefined) {
            return house;
        }
        const game = context ?? this.context;
        if (!game) {
            return undefined;
        }
        return game.resolveMapOwner?.(house) ?? resolveHousePlayer(game, house);
    }

    private allowWinHoldKey(house: any, context: any = this.context): string | number | undefined {
        return allowWinKeyOf(this.resolveAllowWinPlayer(house, context));
    }

    getAllowWinHoldCount(house: any, context: any = this.context): number {
        const key = this.allowWinHoldKey(house, context);
        return key === undefined ? 0 : this.allowWinHolds.get(key) ?? 0;
    }

    hasAllowWinHold(house: any, context: any = this.context): boolean {
        return this.getAllowWinHoldCount(house, context) > 0;
    }

    private incrementAllowWinHold(key: string | number): void {
        this.allowWinHolds.set(key, (this.allowWinHolds.get(key) ?? 0) + 1);
    }

    private decrementAllowWinHold(key: string | number): void {
        const count = this.allowWinHolds.get(key) ?? 0;
        if (count <= 1) {
            this.allowWinHolds.delete(key);
        }
        else {
            this.allowWinHolds.set(key, count - 1);
        }
    }

    private allowWinHoldEntries(): TriggerManagerAllowWinHoldState[] {
        return [...this.allowWinHolds.entries()]
            .filter(([, count]) => count > 0)
            .map(([key, count]) => typeof key === "number"
                ? { playerIndex: key, count }
                : { house: key.replace(/^house:/, ""), count })
            .sort((left, right) => {
                const leftKey = left.playerIndex === undefined ? left.house ?? "" : `p:${left.playerIndex}`;
                const rightKey = right.playerIndex === undefined ? right.house ?? "" : `p:${right.playerIndex}`;
                return compareText(leftKey, rightKey);
            });
    }

    private ensureTagRuntime(tag: any, targets?: MapObject[]): TagRuntime | undefined {
        const id = tagIdOf(tag);
        if (!id) {
            return undefined;
        }
        let runtime = this.tagRuntimes.get(id);
        if (!runtime) {
            const authoredTag = tag && typeof tag === "object" ? tag : undefined;
            runtime = {
                id,
                tag: authoredTag,
                lifetime: tagLifetime(authoredTag ?? tag),
                targets: [],
                remainingTargets: new Set(),
                markedForDestruction: false,
                destroyed: false,
                triggerChain: [],
                allowWin: false,
            };
            this.tagRuntimes.set(id, runtime);
        }
        else if (!runtime.tag && tag && typeof tag === "object") {
            runtime.tag = tag;
            runtime.lifetime = tagLifetime(tag);
        }
        if (runtime.destroyed) {
            return runtime;
        }
        for (const target of targets ?? this.targetsByTag.get(id) ?? []) {
            if (!runtime.targets.includes(target)) {
                runtime.targets.push(target);
                runtime.remainingTargets.add(target);
            }
        }
        this.targetsByTag.set(id, runtime.targets);
        return runtime;
    }

    private createTriggerInstance(
        trigger: Trigger,
        context: GameContext,
        tagRuntime?: TagRuntime,
    ): TriggerInstance {
        const targets = [...(tagRuntime?.targets ?? this.targetsByTag.get(tagIdOf(firstTagForTrigger(trigger))) ?? [])];
        const conditions = trigger.events
            .map((event, index) => {
                const authoredEvent = Number.isSafeInteger(event.eventIndex) ? event : { ...event, eventIndex: index };
                const condition = this.conditionFactory.create(authoredEvent, trigger);
                condition.setTargets(targets);
                condition.init(context);
                return { condition, index };
            })
            .sort((left, right) => {
                const eventOrder = conditionEventIndex(right.condition, right.index) -
                    conditionEventIndex(left.condition, left.index);
                return eventOrder || Number(right.condition.blocking) - Number(left.condition.blocking) || left.index - right.index;
            })
            .map(entry => entry.condition);
        return {
            trigger,
            conditions,
            targets,
            remainingTargets: tagRuntime && isSemiPersistentTag(trigger.tag)
                ? tagRuntime.remainingTargets
                : new Set(),
            disabled: trigger.disabled,
            finished: false,
            eventMarks: new Set(),
            markedForDestruction: false,
        };
    }

    private normalizeInstance(instance: TriggerInstance): void {
        if (Array.isArray(instance.eventMarks)) {
            instance.eventMarks = new Set(instance.eventMarks);
        }
        else if (Array.isArray((instance as any).markedEvents)) {
            instance.eventMarks = new Set((instance as any).markedEvents);
        }
        else if (!(instance.eventMarks instanceof Set)) {
            instance.eventMarks = new Set();
        }
        if (typeof instance.markedForDestruction !== "boolean") {
            instance.markedForDestruction = Boolean(
                instance.trigger?.markedForDestruction || instance.trigger?.isToDelete,
            );
        }
        if (!(instance.remainingTargets instanceof Set)) {
            instance.remainingTargets = isSemiPersistentTag(firstTagForTrigger(instance.trigger))
                ? new Set(instance.targets ?? [])
                : new Set();
        }
        const runtime = this.ensureTagRuntime(firstTagForTrigger(instance.trigger), instance.targets ?? []);
        if (runtime && !runtime.destroyed) {
            if (runtime.lifetime === TagRepeatType.SemiPersistent) {
                const sameTagInstances = [...this.triggerInstances.values()].filter(candidate =>
                    triggerBelongsToTag(candidate.trigger, runtime.id));
                if (sameTagInstances.length <= 1 && instance.remainingTargets !== runtime.remainingTargets) {
                    if (instance.remainingTargets.size === 0 && instance.targets.length > 0 &&
                        runtime.targets.length === instance.targets.length) {
                        runtime.remainingTargets = new Set(instance.targets);
                    }
                    else {
                        runtime.remainingTargets = instance.remainingTargets;
                    }
                    runtime.targets = [...instance.targets];
                    this.targetsByTag.set(runtime.id, runtime.targets);
                }
                instance.remainingTargets = runtime.remainingTargets;
            }
            instance.targets = [...runtime.targets];
            for (const condition of instance.conditions) {
                condition.setTargets?.(instance.targets);
            }
        }
    }

    private isUnavailable(instance: TriggerInstance, context: any): boolean {
        return instance.finished || instance.markedForDestruction || instance.disabled ||
            !isTriggerEnabledForDifficulty(instance.trigger, context);
    }

    /** Metadata-only scope guard: does not normalize any instance, read event
     * payloads or hash/capture state. Routine queued game events alone do not
     * establish authored script state in an otherwise empty manager. */
    hasScriptedTriggerState(): boolean {
        return Boolean(this.triggerInstances.size || this.retiredTriggerIds.size ||
            this.targetsByTag.size || this.tagRuntimes.size || this.globalVariables.size ||
            this.localVariables.size || this.pendingTagDestructions.size ||
            this.pendingSemiDetachments.size || this.springingTags.size ||
            this.allowWinHolds.size || this.phobosVariables || this.stockBuildInfantry.capture());
    }

    getHash(): number {
        const parts: (string | number)[] = ["TriggerManager"];
        for (const id of [...this.triggerInstances.keys()].sort(compareText)) {
            const instance = this.triggerInstances.get(id)!;
            this.normalizeInstance(instance);
            const remaining = [...instance.remainingTargets]
                .map(mapObjectFingerprint)
                .sort(compareText);
            const eventMarks = [...instance.eventMarks].sort((left, right) => left - right);
            parts.push(
                id,
                instance.disabled ? 1 : 0,
                instance.finished ? 1 : 0,
                instance.markedForDestruction ? 1 : 0,
                `rt:${remaining.join(",")}`,
                `em:${eventMarks.join(",")}`,
            );
            const progress = captureConditionProgress(instance);
            if (progress.length) parts.push(scalarStateHash("conditionProgress", progress));
        }
        for (const id of [...this.globalVariables.keys()].sort(compareText)) {
            parts.push(`gv:${id}:${this.globalVariables.get(id)!.value ? 1 : 0}`);
        }
        for (const id of [...this.localVariables.keys()].sort(compareText)) {
            parts.push(`lv:${id}:${this.localVariables.get(id)!.value ? 1 : 0}`);
        }
        parts.push(`pt:${[...this.pendingTagDestructions].sort(compareText).join(",")}`);
        parts.push(`aw:${this.allowWinHoldEntries().map(entry => entry.playerIndex === undefined
            ? `${entry.house}:${entry.count}`
            : `${entry.playerIndex}:${entry.count}`).join(",")}`);
        parts.push(scalarStateHash("pendingGameEvents", this.pendingGameEvents));
        const stockBuiltInfantry = this.stockBuildInfantry.capture();
        if (stockBuiltInfantry) parts.push(scalarStateHash("stock-build-infantry-v1", stockBuiltInfantry));
        const retired = this.retiredState();
        if (retired) parts.push(scalarStateHash("retired", retired));
        if (this.phobosVariables) parts.push(scalarStateHash("phobos-variables-v1",this.phobosVariables.snapshot()));
        return fnv32aStrings(parts);
    }

    private retiredState() {
        const triggers = [...this.retiredTriggerIds].sort(compareText);
        const tags = [...this.tagRuntimes.values()].filter(tag => tag.destroyed).map(tag => tag.id).sort(compareText);
        return triggers.length || tags.length ? { triggers, tags } : undefined;
    }

    private pendingOwnerChangeProof(): PendingOwnerChangeProof | undefined {
        const context = this.context;
        if (!context?.campaignMode || !context?.soloCampaignSelection ||
            !Number.isSafeInteger(context.currentTick) || context.currentTick < 0 ||
            !this.pendingGameEvents.length) return undefined;
        const players = context.getAllPlayers?.();
        const world = context.getWorld?.();
        if (!Array.isArray(players) || !world) return undefined;
        const playerSlot = (player: any): number => {
            const slot = player?.playerListIndex;
            return Number.isSafeInteger(slot) && slot >= 0 && players[slot] === player ? slot : -1;
        };
        const events: PendingOwnerChangeIdentity[] = [];
        for (const event of this.pendingGameEvents) {
            if (!(event instanceof ObjectOwnerChangeEvent) ||
                Object.getPrototypeOf(event) !== ObjectOwnerChangeEvent.prototype ||
                event.type !== EventType.ObjectOwnerChange ||
                Reflect.ownKeys(event).length !== 3 ||
                Object.keys(event).sort().join(",") !== "prevOwner,target,type") return undefined;
            const target = event.target, id = target?.id;
            if (!Number.isSafeInteger(id) || id < 0 || !world.hasObjectId?.(id) ||
                world.getObjectById?.(id) !== target || target.isTechno?.() !== true ||
                !Number.isSafeInteger(target.type) || typeof target.name !== "string") return undefined;
            const prevOwner = playerSlot(event.prevOwner), owner = playerSlot(target.owner);
            if (prevOwner < 0 || owner < 0 ||
                players[owner].getOwnedObjectById?.(id) !== target) return undefined;
            events.push([EventType.ObjectOwnerChange,id,target.type,target.name,prevOwner,owner]);
        }
        return { version: 1, tick: context.currentTick, events };
    }

    private pendingScriptedInfantryDeathProof(): PendingScriptedInfantryDeathProof | undefined {
        const context = this.context;
        if (!context?.campaignMode || !context?.soloCampaignSelection ||
            !Number.isSafeInteger(context.currentTick) || context.currentTick < 0 ||
            !this.pendingGameEvents.length || this.pendingGameEvents.length % 2 !== 0) return undefined;
        const players = context.getAllPlayers?.(), world = context.getWorld?.();
        if (!Array.isArray(players) || !world) return undefined;
        const events: PendingScriptedInfantryDeathIdentity[] = [];
        const ids = new Set<number>();
        const liveInstances = [...this.triggerInstances.values()];
        for (let i=0;i<this.pendingGameEvents.length;i+=2) {
            const destroy = this.pendingGameEvents[i], unspawn = this.pendingGameEvents[i+1];
            if (!(destroy instanceof ObjectDestroyEvent) ||
                Object.getPrototypeOf(destroy) !== ObjectDestroyEvent.prototype ||
                destroy.type !== EventType.ObjectDestroy ||
                Reflect.ownKeys(destroy).length !== 4 ||
                Object.keys(destroy).sort().join(",") !== "attackerInfo,incidental,target,type" ||
                destroy.attackerInfo !== undefined || destroy.incidental !== false ||
                !(unspawn instanceof ObjectUnspawnEvent) ||
                Object.getPrototypeOf(unspawn) !== ObjectUnspawnEvent.prototype ||
                unspawn.type !== EventType.ObjectUnspawn ||
                Reflect.ownKeys(unspawn).length !== 2 ||
                Object.keys(unspawn).sort().join(",") !== "gameObject,type" ||
                unspawn.gameObject !== destroy.target) return undefined;
            const target = destroy.target, id = target?.id;
            if (!(target instanceof GameObject) || target.type !== ObjectType.Infantry ||
                target.isTechno() !== true || target.isInfantry() !== true ||
                target.isDestroyed !== true || target.isDisposed !== true || target.isSpawned !== false ||
                target.limboData || !Number.isSafeInteger(id) || id < 0 || ids.has(id) ||
                typeof target.name !== "string" || world.hasObjectId?.(id) !== false ||
                players.some(player=>typeof player.getOwnedObjectById !== "function" ||
                    player.getOwnedObjectById(id) !== undefined)) return undefined;
            const owner = target.owner?.playerListIndex;
            if (!Number.isSafeInteger(owner) || owner < 0 || players[owner] !== target.owner) return undefined;
            // The dead object cannot be looked up or recreated by a saved ID.
            // Require an active pending trigger's actual retained target and
            // reject competing target references with the same ID.
            const hasCompetingRef = (targets:any[]) => targets.some(other=>other?.id === id && other !== target);
            if (!liveInstances.some(instance => {
                const runtime = this.tagRuntimes.get(tagIdOf(firstTagForTrigger(instance.trigger)));
                return !instance.disabled && !instance.finished && !instance.markedForDestruction &&
                    !instance.trigger.hasUnknownEvents && !instance.trigger.hasUnknownActions &&
                    instance.trigger.events.some(event=>event.type===TriggerEventType.DestroyedByAny) &&
                    instance.targets.some(ref => Object.is(ref, target)) && !!runtime && !runtime.destroyed &&
                    runtime.targets.some(ref => Object.is(ref, target));
            }) ||
                liveInstances.some(instance => hasCompetingRef(instance.targets)) ||
                [...this.tagRuntimes.values()].some(runtime=>hasCompetingRef(runtime.targets)))
                return undefined;
            ids.add(id);
            events.push([EventType.ObjectDestroy,id,ObjectType.Infantry,target.name,owner,null,false],
                [EventType.ObjectUnspawn,id,ObjectType.Infantry,target.name,owner]);
        }
        return { version:1, tick:context.currentTick, events };
    }

    private matchesPendingProof(
        proof: PendingOwnerChangeProof | PendingScriptedInfantryDeathProof | undefined,
        actual: PendingOwnerChangeProof | PendingScriptedInfantryDeathProof | undefined,
        count:number,
    ): boolean {
        return Boolean(proof && actual && typeof proof === "object" &&
            Reflect.ownKeys(proof).length === 3 &&
            Object.keys(proof).sort().join(",") === "events,tick,version" && proof.version === actual.version &&
            proof.tick === actual.tick && Array.isArray(proof.events) &&
            count === actual.events.length && proof.events.length === actual.events.length &&
            Object.keys(proof.events).length === actual.events.length &&
            Reflect.ownKeys(proof.events).length === actual.events.length + 1 &&
            actual.events.every((row,index) => {
                const represented = proof.events[index];
                return Array.isArray(represented) && represented.length === row.length &&
                    Object.keys(represented).length === row.length &&
                    Reflect.ownKeys(represented).length === row.length + 1 &&
                    row.every((value,column) => represented[column] === value);
            }));
    }

    /** Strict checkpoints may not rewrite the independently replayed lifecycle of
     * authored campaign permission actions. This projection deliberately does
     * not govern unrelated trigger instances or noncampaign profiles. */
    validateCampaignRedeployTriggers(saved:unknown):void {
        const definitions=(this.context?.map?.getTriggers?.() ?? []).filter((t:any)=>
            t.actions?.some((a:any)=>a.type===510));
        if(!definitions.length)return;
        const ids=new Set<string>(definitions.map((t:any)=>keyOf(t.id)));
        const tags=new Set<string>(definitions.map((t:any)=>tagIdOf(firstTagForTrigger(t))).filter(Boolean));
        const reject=():never=>{throw Error("Phobos campaign redeploy trigger lifecycle mismatch");};
        const selected=(xs:any,within:Set<string>)=>{
            if(!Array.isArray(xs))return reject();
            return xs.filter(x=>within.has(x)).sort(compareText);
        };
        function projection(s:any){
            if(!s||!Array.isArray(s.instances))return reject();
            return [s.instances.filter((r:any)=>r&&ids.has(r.id)).sort((a:any,b:any)=>compareText(a.id,b.id)),
                selected(s.retired?.triggers??[],ids),selected(s.retired?.tags??[],tags),
                selected(s.pendingTagDestructions??[],tags)];
        }
        // JSON object field order is not a checkpoint invariant; sequence,
        // duplicates and every replay-known per-instance value are.
        const encode=(value:any)=>JSON.stringify(value,(_k,v)=>v&&typeof v==="object"&&!Array.isArray(v)?
            Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
        if(encode(projection(saved))!==encode(projection(this.captureState())))reject();
    }

    captureState(): TriggerManagerState {
        const stockBuiltInfantry = this.stockBuildInfantry.capture();
        const retired = this.retiredState();
        const pendingOwnerChanges = this.pendingOwnerChangeProof();
        const pendingScriptedInfantryDeaths = pendingOwnerChanges ? undefined : this.pendingScriptedInfantryDeathProof();
        return {
            ...(retired ? {retired} : {}),
            ...(stockBuiltInfantry ? {stockBuiltInfantry} : {}),
            version: TRIGGER_MANAGER_STATE_VERSION,
            ...(this.phobosVariables ? {phobosVariables:this.phobosVariables.snapshot()} : {}),
            instances: [...this.triggerInstances.entries()]
                .sort(([left], [right]) => compareText(left, right))
                .map(([id, instance]) => {
                    this.normalizeInstance(instance);
                    const conditionProgress = captureConditionProgress(instance);
                    return {
                        id,
                        ...(conditionProgress.length ? { conditionProgress } : {}),
                        disabled: instance.disabled,
                        finished: instance.finished,
                        remainingTargets: [...instance.remainingTargets]
                            .map(mapObjectFingerprint)
                            .sort(compareText),
                        eventMarks: [...instance.eventMarks].sort((left, right) => left - right),
                        markedForDestruction: instance.markedForDestruction,
                    };
                }),
            globalVariables: [...this.globalVariables.entries()]
                .sort(([left], [right]) => compareText(left, right))
                .map(([id, variable]) => [id, variable.value] as [string, boolean]),
            localVariables: [...this.localVariables.entries()]
                .sort(([left], [right]) => compareText(left, right))
                .map(([id, variable]) => [id, variable.value] as [string, boolean]),
            pendingEventCount: this.pendingGameEvents.length,
            ...(pendingOwnerChanges ? { pendingOwnerChanges } : {}),
            ...(pendingScriptedInfantryDeaths ? { pendingScriptedInfantryDeaths } : {}),
            pendingTagDestructions: [...this.pendingTagDestructions].sort(compareText),
            allowWinHolds: this.allowWinHoldEntries(),
        };
    }

    restoreState(state: unknown, options: { strict?: boolean } = {}): void {
        const plan = this.prepareRestoreState(state, options);
        // Apply only after all keys, condition state and referenced world targets validated.
        // No gameplay actions or victory side effects should run a second time.
        for (const id of plan.retiredTriggers) this.retireTrigger(id);
        for (const id of plan.retiredTags) {
            const runtime = this.tagRuntimes.get(id)!;
            if (!runtime.destroyed) {
                this.detachAllTargets(runtime);
                runtime.destroyed = true; runtime.markedForDestruction = false;
                if (runtime.tag && typeof runtime.tag === "object") runtime.tag.markedForDestruction = true;
                this.targetsByTag.delete(id);
            }
        }
        for (const restore of plan.restores) {
            restore.instance.disabled = restore.disabled;
            restore.instance.finished = restore.finished;
            restore.instance.remainingTargets = restore.remaining;
            restore.instance.eventMarks = restore.eventMarks;
            for (const apply of restore.applyConditionProgress) apply();
            restore.instance.markedForDestruction = restore.markedForDestruction;
            if (restore.markedForDestruction && restore.instance.trigger &&
                typeof restore.instance.trigger === "object") {
                restore.instance.trigger.markedForDestruction = true;
            }
        }
        const restoredByTag = new Map<string, Set<MapObject>>();
        for (const restore of plan.restores) {
            const id = tagIdOf(firstTagForTrigger(restore.instance.trigger));
            if (id && !restoredByTag.has(id)) {
                restoredByTag.set(id, restore.remaining);
            }
        }
        for (const instance of this.triggerInstances.values()) {
            const id = tagIdOf(firstTagForTrigger(instance.trigger));
            const runtime = this.ensureTagRuntime(firstTagForTrigger(instance.trigger), instance.targets ?? []);
            const restore = plan.restores.find(entry => entry.instance === instance);
            if (runtime) {
                if (runtime.lifetime === TagRepeatType.SemiPersistent) {
                    const restored = id ? restoredByTag.get(id) : restore?.remaining;
                    if (restored) {
                        for (const target of runtime.targets) {
                            if (!restored.has(target)) {
                                this.clearTargetAttachment(runtime, target);
                            }
                        }
                        runtime.remainingTargets = restored;
                        runtime.targets = runtime.targets.filter(target => restored.has(target));
                        this.targetsByTag.set(runtime.id, runtime.targets);
                    }
                    instance.remainingTargets = runtime.remainingTargets;
                }
                else if (restore) {
                    instance.remainingTargets = restore.remaining;
                }
                instance.targets = [...runtime.targets];
                for (const condition of instance.conditions) {
                    condition.setTargets?.(instance.targets);
                }
            }
        }
        plan.applyPhobos?.();
        this.globalVariables.clear();
        for (const [id, variable] of plan.globalVariables) this.globalVariables.set(id, variable);
        this.localVariables.clear();
        for (const [id, variable] of plan.localVariables) this.localVariables.set(id, variable);
        this.allowWinHolds.clear();
        for (const [key, count] of plan.allowWinHolds) {
            this.allowWinHolds.set(key, count);
        }
        if (!plan.preservePendingEvents) this.pendingGameEvents.length = 0;
        this.pendingTagDestructions.clear();
        this.pendingSemiDetachments.clear();
        for (const id of plan.pendingTagDestructions) {
            this.pendingTagDestructions.add(id);
            const runtime = this.tagRuntimes.get(id);
            if (runtime) {
                runtime.markedForDestruction = true;
                if (runtime.tag && typeof runtime.tag === "object") {
                    runtime.tag.markedForDestruction = true;
                }
            }
        }
    }

    validateState(state: unknown, options: { strict?: boolean } = {}): void {
        this.prepareRestoreState(state, options);
    }

    private prepareRestoreState(
        state: unknown,
        options: { strict?: boolean },
    ): TriggerManagerRestorePlan {
        if (!state || typeof state !== "object") {
            throw new Error("Invalid trigger manager state: expected an object");
        }
        const candidate = state as TriggerManagerState;
        this.stockBuildInfantry.validateOffered(candidate);
        if (candidate.version !== TRIGGER_MANAGER_STATE_VERSION) {
            throw new Error(`Unsupported trigger manager state version: ${String((state as any).version)}`);
        }
        if (!Array.isArray(candidate.instances) ||
            !Array.isArray(candidate.globalVariables) ||
            !Array.isArray(candidate.localVariables)) {
            throw new Error("Invalid trigger manager state: collections must be arrays");
        }
        if (!Number.isSafeInteger(candidate.pendingEventCount) || candidate.pendingEventCount < 0) {
            throw new Error("Invalid trigger manager state: pendingEventCount");
        }
        const strict = options.strict === true;
        const hasOwnerChangeProof = candidate.pendingOwnerChanges !== undefined;
        const hasScriptedDeathProof = candidate.pendingScriptedInfantryDeaths !== undefined;
        const requiresPendingProof = candidate.pendingEventCount > 0 ||
            hasOwnerChangeProof || hasScriptedDeathProof ||
            (this.context?.campaignMode === true && this.context?.soloCampaignSelection === true &&
                this.pendingGameEvents.length > 0);
        const preservePendingEvents = strict && requiresPendingProof && (
            hasOwnerChangeProof && !hasScriptedDeathProof &&
                this.matchesPendingProof(candidate.pendingOwnerChanges,this.pendingOwnerChangeProof(),candidate.pendingEventCount) ||
            hasScriptedDeathProof && !hasOwnerChangeProof &&
                this.matchesPendingProof(candidate.pendingScriptedInfantryDeaths,this.pendingScriptedInfantryDeathProof(),candidate.pendingEventCount)
        );
        if (strict && requiresPendingProof && !preservePendingEvents) {
            throw new Error(
                "Cannot restore trigger state: in-flight trigger events are not restorable without an exact ordered replay proof",
            );
        }
        const pendingTagDestructions = new Set<string>();
        for (const id of candidate.pendingTagDestructions ?? []) {
            if (typeof id !== "string" || id.length === 0) {
                throw new Error("Invalid trigger manager state: pending tag destruction");
            }
            if (pendingTagDestructions.has(id)) {
                if (strict) {
                    throw new Error(`Invalid trigger manager state: duplicate pending tag ${id}`);
                }
                continue;
            }
            pendingTagDestructions.add(id);
        }
        if (candidate.allowWinHolds !== undefined && !Array.isArray(candidate.allowWinHolds)) {
            throw new Error("Invalid trigger manager state: allow-win holds");
        }
        const allowWinHolds = new Map<string | number, number>();
        const seenAllowWinHolds = new Set<string>();
        for (const entry of candidate.allowWinHolds ?? []) {
            if (!entry || typeof entry !== "object" ||
                !Number.isSafeInteger(entry.count) || entry.count <= 0 ||
                (entry.playerIndex !== undefined &&
                    (!Number.isSafeInteger(entry.playerIndex) || entry.playerIndex < 0)) ||
                (entry.house !== undefined &&
                    (typeof entry.house !== "string" || entry.house.length === 0)) ||
                (entry.playerIndex === undefined && entry.house === undefined)) {
                throw new Error("Invalid trigger manager state: allow-win hold");
            }
            const resolvedPlayer = entry.playerIndex !== undefined
                ? this.context?.getAllPlayers?.()?.[entry.playerIndex]
                : this.resolveAllowWinPlayer(entry.house);
            const key = entry.playerIndex !== undefined
                ? entry.playerIndex
                : allowWinKeyOf(resolvedPlayer) ??
                    `house:${entry.house!.trim().toLocaleLowerCase("en-US")}`;
            const keyText = String(key);
            if (seenAllowWinHolds.has(keyText)) {
                if (strict) {
                    throw new Error(`Invalid trigger manager state: duplicate allow-win hold ${keyText}`);
                }
                continue;
            }
            seenAllowWinHolds.add(keyText);
            if (entry.playerIndex !== undefined) {
                if (!resolvedPlayer && strict) {
                    throw new Error(`Cannot restore trigger state: allow-win player ${entry.playerIndex} is unresolved`);
                }
            }
            else if (!resolvedPlayer && strict) {
                throw new Error(`Cannot restore trigger state: allow-win house ${entry.house} is unresolved`);
            }
            allowWinHolds.set(key, entry.count);
        }
        const seenTriggers = new Set<string>();
        for (const entry of candidate.instances) {
            if (!entry || typeof entry !== "object" || typeof entry.id !== "string" || entry.id.length === 0) {
                throw new Error("Invalid trigger manager state: trigger id");
            }
            const validEventMarks = entry.eventMarks === undefined ||
                (Array.isArray(entry.eventMarks) &&
                    entry.eventMarks.every(mark => Number.isSafeInteger(mark) && mark >= 0));
            const validDestructionMark = entry.markedForDestruction === undefined ||
                typeof entry.markedForDestruction === "boolean";
            if (typeof entry.disabled !== "boolean" || typeof entry.finished !== "boolean" ||
                !Array.isArray(entry.remainingTargets) ||
                entry.remainingTargets.some(target => typeof target !== "string") ||
                !validEventMarks || !validDestructionMark) {
                throw new Error(`Invalid trigger manager state: trigger ${entry.id}`);
            }
            if (seenTriggers.has(entry.id)) {
                throw new Error(`Invalid trigger manager state: duplicate trigger ${entry.id}`);
            }
            seenTriggers.add(entry.id);
        }
        const normalizeVariables = (entries: [string | number, boolean][], scope: string): Map<string, Variable> => {
            const variables = new Map<string, Variable>();
            const inputTypes = new Map<string, Set<string>>();
            for (const entry of entries) {
                const key = Array.isArray(entry) ? variableKey(entry[0]) : undefined;
                if (key === undefined || typeof entry[1] !== "boolean")
                    throw new Error(`Invalid trigger manager state: ${scope} variable`);
                const type = typeof entry[0];
                const seen = inputTypes.get(key) ?? new Set<string>();
                if (seen.has(type))
                    throw new Error(`Invalid trigger manager state: duplicate ${scope} variable ${key}`);
                // Pre-fix saves could contain both a declared string and a numeric slot
                // written by a local script. Its runtime write wins in either tuple order.
                if (!seen.has("number")) variables.set(key, new Variable("No name", entry[1], scope === "global"));
                seen.add(type); inputTypes.set(key, seen);
            }
            return variables;
        };
        if (!!this.phobosVariables !== (candidate.phobosVariables !== undefined) ||
            (this.phobosVariables && (candidate.globalVariables.length || candidate.localVariables.length))) {
            throw new Error("Incompatible mission variable edition");
        }
        const applyPhobos = this.phobosVariables?.prepareRestore(candidate.phobosVariables);
        const globalVariables = normalizeVariables(candidate.globalVariables, "global");
        const localVariables = normalizeVariables(candidate.localVariables, "local");
        const restores: TriggerManagerRestorePlan["restores"] = [];
        for (const entry of candidate.instances) {
            const instance = this.triggerInstances.get(entry.id);
            if (!instance) {
                if (strict) {
                    throw new Error(`Cannot restore trigger state: trigger ${entry.id} is unresolved`);
                }
                continue;
            }
            const remaining = new Set<MapObject>();
            const seenTargets = new Set<string>();
            for (const fingerprint of entry.remainingTargets) {
                if (seenTargets.has(fingerprint)) {
                    if (strict) {
                        throw new Error(
                            `Cannot restore trigger state: duplicate target ${fingerprint}`,
                        );
                    }
                    continue;
                }
                seenTargets.add(fingerprint);
                const target = instance.targets.find(
                    (candidateTarget) => mapObjectFingerprint(candidateTarget) === fingerprint,
                );
                if (!target) {
                    if (strict) {
                        throw new Error(
                            `Cannot restore trigger state: target ${fingerprint} is unresolved`,
                        );
                    }
                    continue;
                }
                remaining.add(target);
            }
            const validEventIndexes = conditionEventIndexes(instance);
            const eventMarks = new Set<number>();
            for (const mark of entry.eventMarks ?? []) {
                if (!validEventIndexes.has(mark)) {
                    if (strict) {
                        throw new Error(`Cannot restore trigger state: event mark ${mark} is unresolved`);
                    }
                    continue;
                }
                if (instance.conditions.some((condition, index) =>
                    condition instanceof DestroyedAllBuildingsCondition &&
                    condition.usesStockStandingOwnership() && conditionEventIndex(condition, index) === mark)) {
                    throw new Error("Cannot restore stock campaign standing Buildings Cleared as a latched event mark");
                }
                if (instance.conditions.some((condition, index) =>
                    condition instanceof DestroyedAllUnitsNavalCondition &&
                    condition.usesStockStandingOwnership() && conditionEventIndex(condition, index) === mark)) {
                    throw new Error("Cannot restore stock campaign standing Navy Cleared as a latched event mark");
                }
                if (instance.conditions.some((condition, index) =>
                    condition instanceof DestroyedAllUnitsLandCondition &&
                    condition.usesStockStandingOwnership() && conditionEventIndex(condition, index) === mark)) {
                    throw new Error("Cannot restore stock campaign standing Land Cleared as a latched event mark");
                }
                if (eventMarks.has(mark)) {
                    if (strict) {
                        throw new Error(`Cannot restore trigger state: duplicate event mark ${mark}`);
                    }
                    continue;
                }
                eventMarks.add(mark);
            }
            restores.push({
                instance,
                disabled: entry.disabled,
                finished: entry.finished,
                remaining,
                eventMarks,
                applyConditionProgress: prepareConditionProgress(instance, entry),
                markedForDestruction: entry.markedForDestruction ?? false,
            });
        }
        const retiredTriggers = new Set<string>(), retiredTags = new Set<string>();
        if (candidate.retired !== undefined) {
            const retired = candidate.retired;
            if (!retired || !Array.isArray(retired.triggers) || !Array.isArray(retired.tags))
                throw new Error("Invalid trigger manager state: retired collections");
            for (const id of retired.triggers) {
                if (typeof id !== "string" || !id || retiredTriggers.has(id) || seenTriggers.has(id) ||
                    (!this.triggerInstances.has(id) && !this.retiredTriggerIds.has(id)))
                    throw new Error("Invalid trigger manager state: retired trigger " + id);
                retiredTriggers.add(id);
            }
            for (const id of retired.tags) {
                if (typeof id !== "string" || !id || retiredTags.has(id) || !this.tagRuntimes.has(id) ||
                    pendingTagDestructions.has(id) || restores.some(r => triggerBelongsToTag(r.instance.trigger, id)))
                    throw new Error("Invalid trigger manager state: retired tag " + id);
                retiredTags.add(id);
            }
            if (strict && ([...this.retiredTriggerIds].some(id => !retiredTriggers.has(id)) ||
                [...this.tagRuntimes.values()].some(tag => tag.destroyed && !retiredTags.has(tag.id))))
                throw new Error("Cannot restore trigger state: cannot revive a retired trigger or tag");
        }
        if (strict && [...this.triggerInstances.keys()].some(id => !seenTriggers.has(id) && !retiredTriggers.has(id))) {
            throw new Error("Cannot restore trigger state: trigger snapshot is incomplete");
        }
        return { applyPhobos, preservePendingEvents, retiredTriggers, retiredTags, restores, globalVariables, localVariables, pendingTagDestructions, allowWinHolds };
    }

    /** Exact actual destruction/owner events already dispatched this tick,
     * before the team controller runs and normal trigger processing consumes
     * them. No event is synthesized, removed or reordered. */
    stockTeamAttackWaypointEvents(actor:unknown,target:unknown):(ObjectDestroyEvent|ObjectOwnerChangeEvent)[] {
        return this.pendingGameEvents.filter(event=>(event instanceof ObjectDestroyEvent||
            event instanceof ObjectOwnerChangeEvent)&&(event.target===actor||event.target===target));
    }
    update(context: GameContext): void {
        const events = this.pendingGameEvents.splice(0, this.pendingGameEvents.length);
        const hasSpecificReverseEvent = hasReverseEngineeringEvent(events, "type");
        const hasGenericReverseEvent = hasReverseEngineeringEvent(events, "anything");
        const orderedInstances = [...this.triggerInstances.values()];
        const hasDestroyedObjects = events.some((event) => event?.type === EventType.ObjectDestroy);
        const hasSpecificDestroyedByHouseTrigger = orderedInstances.some((instance) =>
            triggerHasEventType(instance, TriggerEventType.DestroyedByHouse));
        const hasGenericDestroyedTrigger = orderedInstances.some((instance) =>
            triggerHasEventType(instance, TriggerEventType.DestroyedByAny));
        const hasSpecificDestroyedEvent = hasDestroyedObjects &&
            hasSpecificDestroyedByHouseTrigger && hasGenericDestroyedTrigger;
        const hasOrderedAresEvents =
            (hasSpecificReverseEvent && hasGenericReverseEvent) ||
            hasSpecificDestroyedEvent ||
            hasOrderedEmpTriggerEvents(events, orderedInstances) ||
            hasOrderedDriverTriggerEvents(events, orderedInstances) ||
            hasOrderedVehicleTakenEvents(events, orderedInstances) ||
            hasOrderedAbductionEvents(events, orderedInstances);
        if (hasOrderedAresEvents) {
            orderedInstances.sort((left, right) =>
                aresSpecificEventPriority(left) - aresSpecificEventPriority(right));
        }
        let previousAresPriority: number | undefined;
        for (const instance of orderedInstances) {
            const aresPriority = aresSpecificEventPriority(instance);
            if (hasOrderedAresEvents && previousAresPriority !== undefined && aresPriority > previousAresPriority) {
                // Ares specific-house events precede their generic counterparts
                // (80 before 79, 85 before 7, 63 before 62, 65 before 64,
                // 68 before 67, 70 before 69, 72 before 71, and 74 before 73.
                // Flush volatile tag work between the passes so a specific
                // trigger can suppress its fallback.
                this.flushSemiDetachments();
                this.processDeferredDestruction();
            }
            previousAresPriority = aresPriority;
            this.normalizeInstance(instance);
            if (this.isUnavailable(instance, context)) {
                continue;
            }
            // Dropping an unknown event must not turn a conjunction into an
            // easier condition (or an empty, always-true conjunction).
            // Do not partially execute a script or consume its tag when an
            // action was dropped during parsing.
            if (instance.trigger.hasUnknownEvents || instance.trigger.hasUnknownActions) {
                continue;
            }
            const runtime = this.ensureTagRuntime(firstTagForTrigger(instance.trigger), instance.targets ?? []);
            if (runtime?.destroyed) {
                continue;
            }
            const tagId = runtime?.id ?? tagIdOf(firstTagForTrigger(instance.trigger));
            if (tagId && this.springingTags.has(tagId)) {
                continue;
            }
            const lifetime = runtime?.lifetime ?? tagLifetime(firstTagForTrigger(instance.trigger));
            const persistent = lifetime === TagRepeatType.Persistent;
            if (!persistent) {
                const persistentEventIndexes = new Set(instance.conditions
                    .map((condition, index) => ({ condition, index }))
                    .filter(({ condition, index }) => isPersistentTriggerEvent(
                        condition.event ?? instance.trigger?.events?.[index],
                    ))
                    .map(({ condition, index }) => conditionEventIndex(condition, index)));
                for (const mark of instance.eventMarks) {
                    if (!persistentEventIndexes.has(mark)) {
                        instance.eventMarks.delete(mark);
                    }
                }
            }
            let allConditionsMet = true;
            let returnedTargets = false;
            const triggeredTargets: MapObject[] = [];
            for (let index = 0; index < instance.conditions.length; index++) {
                const condition = instance.conditions[index];
                const event = condition.event ?? instance.trigger?.events?.[index];
                const eventIndex = conditionEventIndex(condition, index);
                const rememberEvent = persistent || isPersistentTriggerEvent(event);
                const result = rememberEvent && instance.eventMarks.has(eventIndex)
                    ? true
                    : condition.check(context, events);
                if (typeof result === "boolean") {
                    if (!result) {
                        allConditionsMet = false;
                    }
                    else if (rememberEvent && conditionCanRemember(condition, event)) {
                        instance.eventMarks.add(eventIndex);
                    }
                }
                else if (Array.isArray(result)) {
                    if (result.length) {
                        returnedTargets = true;
                        triggeredTargets.push(...result);
                        if (rememberEvent && conditionCanRemember(condition, event)) {
                            instance.eventMarks.add(eventIndex);
                        }
                    }
                    else {
                        allConditionsMet = false;
                    }
                }
                else {
                    allConditionsMet = false;
                }
            }
            if (!allConditionsMet) {
                continue;
            }
            if (lifetime === TagRepeatType.SemiPersistent &&
                (!runtime || !this.prepareSemiPersistentFiring(runtime, triggeredTargets, returnedTargets, events))) {
                continue;
            }
            const targets = this.resolveActionTargets(instance, triggeredTargets, returnedTargets, events);
            instance.conditions.forEach(condition => condition.reset?.());
            if (tagId) {
                this.springingTags.add(tagId);
            }
            try {
                this.executeActions(instance.trigger, targets, context);
            }
            finally {
                if (tagId) {
                    this.springingTags.delete(tagId);
                }
            }
            this.completeFiring(instance, runtime, lifetime);
        }
        this.flushSemiDetachments();
        this.processDeferredDestruction();
    }

    private prepareSemiPersistentFiring(
        runtime: TagRuntime,
        triggeredTargets: MapObject[],
        returnedTargets: boolean,
        events: any[],
    ): boolean {
        if (runtime.remainingTargets.size === 0) {
            return false;
        }
        const matchingTargets = returnedTargets
            ? triggeredTargets.filter(target => runtime.remainingTargets.has(target))
            : this.offerTargets(events, runtime);
        if (runtime.remainingTargets.size === 1) {
            return true;
        }
        if (matchingTargets.length) {
            const pending = this.pendingSemiDetachments.get(runtime.id) ?? [];
            for (const target of matchingTargets) {
                if (!pending.includes(target)) {
                    pending.push(target);
                }
            }
            this.pendingSemiDetachments.set(runtime.id, pending);
            return false;
        }
        return false;
    }

    private offerTargets(events: any[], runtime: TagRuntime): MapObject[] {
        for (const event of events) {
            for (const candidate of [event?.target, event?.source, event?.object]) {
                if (candidate && runtime.remainingTargets.has(candidate)) {
                    return [candidate];
                }
            }
        }
        return [];
    }

    private flushSemiDetachments(): void {
        for (const id of [...this.pendingSemiDetachments.keys()].sort(compareText)) {
            const runtime = this.tagRuntimes.get(id);
            const targets = this.pendingSemiDetachments.get(id) ?? [];
            if (runtime && !runtime.destroyed) {
                this.detachTargets(runtime, targets);
            }
        }
        this.pendingSemiDetachments.clear();
    }

    private resolveActionTargets(
        instance: TriggerInstance,
        triggeredTargets: MapObject[],
        returnedTargets: boolean,
        events: any[],
    ): MapObject[] {
        if (returnedTargets) {
            const targets = triggeredTargets.filter(target => instance.targets.includes(target));
            if (targets.length) {
                return targets;
            }
        }
        for (const event of events) {
            for (const candidate of [event?.target, event?.source, event?.object]) {
                if (candidate && instance.targets.includes(candidate)) {
                    return [candidate];
                }
            }
        }
        return [...instance.targets];
    }

    private markInstanceForDestruction(instance: TriggerInstance): void {
        instance.finished = true;
        instance.markedForDestruction = true;
        if (instance.trigger && typeof instance.trigger === "object") {
            instance.trigger.markedForDestruction = true;
        }
    }

    private completeFiring(
        instance: TriggerInstance,
        runtime: TagRuntime | undefined,
        lifetime: TagRepeatType,
    ): void {
        if (lifetime === TagRepeatType.Persistent) {
            return;
        }
        this.markInstanceForDestruction(instance);
        this.markTagForDestruction(runtime?.id ?? tagIdOf(firstTagForTrigger(instance.trigger)), runtime);
    }

    private markTagForDestruction(id: string, runtime?: TagRuntime): void {
        if (!id) {
            return;
        }
        const tagRuntime = runtime ?? this.tagRuntimes.get(id) ?? this.ensureTagRuntime(id);
        if (!tagRuntime) {
            return;
        }
        tagRuntime.markedForDestruction = true;
        if (tagRuntime.tag && typeof tagRuntime.tag === "object") {
            tagRuntime.tag.markedForDestruction = true;
        }
        this.pendingTagDestructions.add(id);
    }

    private clearTargetAttachment(runtime: TagRuntime, target: MapObject): void {
        const currentTag = (target as any)?.tag;
        if (currentTag === runtime.tag || tagIdOf(currentTag) === runtime.id) {
            try {
                (target as any).tag = undefined;
            }
            catch {
            }
        }
    }

    private detachAllTargets(runtime: TagRuntime): void {
        this.detachTargets(runtime, runtime.targets);
    }

    private detachTargets(runtime: TagRuntime, targets: MapObject[]): void {
        const removed = new Set(targets);
        for (const target of removed) {
            runtime.remainingTargets.delete(target);
            this.clearTargetAttachment(runtime, target);
        }
        runtime.targets = runtime.targets.filter(target => !removed.has(target));
        this.targetsByTag.set(runtime.id, runtime.targets);
        this.syncTagInstances(runtime);
    }

    private syncTagInstances(runtime: TagRuntime): void {
        for (const instance of this.triggerInstances.values()) {
            if (!triggerBelongsToTag(instance.trigger, runtime.id)) {
                continue;
            }
            instance.targets = [...runtime.targets];
            instance.remainingTargets = runtime.lifetime === TagRepeatType.SemiPersistent
                ? runtime.remainingTargets
                : new Set();
            for (const condition of instance.conditions) {
                condition.setTargets?.(instance.targets);
            }
        }
    }

    private firstLiveTrigger(runtime: TagRuntime): any | undefined {
        for (const trigger of runtime.triggerChain) {
            const instance = [...this.triggerInstances.values()].find(candidate =>
                candidate.trigger === trigger || keyOf(candidate.trigger?.id) === keyOf(trigger?.id));
            if (instance && !instance.markedForDestruction && !instance.finished) {
                return instance.trigger;
            }
        }
        if (runtime.triggerChain.length) {
            return undefined;
        }
        const fallback = [...this.triggerInstances.values()].find(instance =>
            !instance.markedForDestruction && !instance.finished &&
            triggerBelongsToTag(instance.trigger, runtime.id));
        return fallback?.trigger;
    }

    private releaseAllowWinHold(runtime: TagRuntime): void {
        const allowWin = runtime.allowWin || runtime.triggerChain.some(triggerHasAllowWin) ||
            [...this.triggerInstances.values()].some(instance =>
                triggerBelongsToTag(instance.trigger, runtime.id) && triggerHasAllowWin(instance.trigger));
        if (!allowWin) {
            return;
        }
        const liveTrigger = this.firstLiveTrigger(runtime);
        if (!liveTrigger) {
            return;
        }
        const player = this.context
            ? resolveTriggerHousePlayer(this.context, liveTrigger) ??
                this.context.resolveMapOwner?.(liveTrigger.houseName)
            : undefined;
        const key = allowWinKeyOf(player);
        if (key !== undefined) {
            this.decrementAllowWinHold(key);
        }
    }

    private retireTrigger(id: string): void {
        if (this.triggerInstances.delete(id)) this.retiredTriggerIds.add(id);
    }

    private processDeferredDestruction(): void {
        const markedTriggerIds = [...this.triggerInstances.entries()]
            .filter(([, instance]) => instance.markedForDestruction)
            .map(([id]) => id)
            .sort(compareText);
        for (const id of markedTriggerIds) {
            this.retireTrigger(id);
        }
        const tagIds = [...this.pendingTagDestructions].sort(compareText);
        for (const id of tagIds) {
            const runtime = this.tagRuntimes.get(id);
            if (runtime) {
                this.releaseAllowWinHold(runtime);
            }
            const triggerIds = [...this.triggerInstances.entries()]
                .filter(([, instance]) => triggerBelongsToTag(instance.trigger, id))
                .map(([triggerId]) => triggerId)
                .sort(compareText);
            for (const triggerId of triggerIds) {
                this.retireTrigger(triggerId);
            }
            if (runtime) {
                this.detachAllTargets(runtime);
                runtime.destroyed = true;
                runtime.markedForDestruction = false;
            }
            this.targetsByTag.delete(id);
            this.pendingTagDestructions.delete(id);
        }
    }

    private executeActions(trigger: Trigger, targets: MapObject[], context: GameContext): void {
        for (const action of trigger.actions ?? []) {
            const executor = this.executorFactory.create(action, trigger);
            executor.execute(context, targets as any);
        }
    }

    private matchingTriggerInstances(reference: unknown): TriggerInstance[] {
        const id = keyOf(reference);
        return [...this.triggerInstances.entries()]
            .filter(([, instance]) => triggerReferenceMatches(instance.trigger, id))
            .sort(([left], [right]) => compareText(left, right))
            .map(([, instance]) => instance);
    }

    setTriggerEnabled(triggerId: string, enabled: boolean): void {
        for (const instance of this.matchingTriggerInstances(triggerId)) {
            instance.disabled = !enabled;
            if (enabled) {
                instance.conditions.forEach(condition => condition.reset?.());
            }
        }
    }

    forceTrigger(triggerId: string, context: GameContext): void {
        for (const instance of this.matchingTriggerInstances(triggerId)) {
            this.normalizeInstance(instance);
            if (this.isUnavailable(instance, context) || instance.trigger.hasUnknownActions) {
                continue;
            }
            this.executeActions(instance.trigger, instance.targets, context);
        }
    }

    destroyTrigger(triggerId: string): void {
        for (const instance of this.matchingTriggerInstances(triggerId)) {
            this.markInstanceForDestruction(instance);
        }
    }

    destroyTag(tagId: string): void {
        for (const instance of this.triggerInstances.values()) {
            this.ensureTagRuntime(firstTagForTrigger(instance.trigger), instance.targets ?? []);
        }
        let id = keyOf(tagId);
        if (!id) {
            return;
        }
        let runtime = this.tagRuntimes.get(id);
        if (!runtime) {
            const normalized = id.toLocaleLowerCase("en-US");
            runtime = [...this.tagRuntimes.values()].find(candidate =>
                candidate.id.toLocaleLowerCase("en-US") === normalized ||
                keyOf(candidate.tag?.name).toLocaleLowerCase("en-US") === normalized);
            if (runtime) {
                id = runtime.id;
            }
        }
        // A bad DestroyTag operand is not an authored tag and must not produce a save tombstone.
        if (!runtime || runtime.destroyed) return;
        this.markTagForDestruction(id, runtime);
        for (const instance of [...this.triggerInstances.values()]) {
            if (!triggerBelongsToTag(instance.trigger, id)) {
                continue;
            }
            let current = instance.trigger;
            const seen = new Set<any>();
            while (current && !seen.has(current)) {
                seen.add(current);
                const linkedTagId = tagIdOf(current.tag);
                if (linkedTagId) {
                    this.ensureTagRuntime(current.tag, this.targetsByTag.get(linkedTagId));
                }
                current = current.attachedTrigger;
            }
        }
    }

    /** Copy the defined ordinary boolean objective slots in the stock
     * 50-global namespace. Slots 0/1 have existing start/route semantics;
     * integer extension variables and non-stock IDs are not covered here. */
    getStockCampaignObjectiveGlobals(): Record<string, boolean> | undefined {
        if (this.disposed || this.phobosVariables) return undefined;
        const result: Record<string, boolean> = {};
        for (const [id, variable] of this.globalVariables) {
            const slot = Number(id);
            if (Number.isInteger(slot) && slot >= 2 && slot < 50 && id === String(slot) &&
                typeof variable.value === "boolean") result[id] = variable.value;
        }
        return result;
    }

    getGlobalVariable(id: string | number): boolean {
        if (this.phobosVariables) return Boolean((this.phobosVariables.read(true,id) ?? 0) & 0xff);
        const key = variableKey(id);
        return key !== undefined && !!this.globalVariables.get(key)?.value;
    }

    toggleGlobalVariable(id: string | number, value: boolean): void {
        if (this.phobosVariables) { this.phobosVariables.write(true,id,Number(value)); return; }
        const key = variableKey(id);
        if (key === undefined) return;
        const variable = this.globalVariables.get(key);
        if (variable === undefined) {
            this.globalVariables.set(key, new Variable("No name", value, true));
        }
        else {
            variable.value = value;
        }
    }

    getLocalVariable(id: string | number): boolean {
        if (this.phobosVariables) return Boolean((this.phobosVariables.read(false,id) ?? 0) & 0xff);
        const key = variableKey(id);
        return key !== undefined && !!this.localVariables.get(key)?.value;
    }

    toggleLocalVariable(id: string | number, value: boolean): void {
        if (this.phobosVariables) { this.phobosVariables.write(false,id,Number(value)); return; }
        const key = variableKey(id);
        if (key === undefined) return;
        const variable = this.localVariables.get(key);
        if (variable === undefined) {
            this.localVariables.set(key, new Variable("No name", value, false));
        }
        else {
            variable.value = value;
        }
    }

    dispose(): void {
        this.disposed = true;
        this.disposables.dispose();
    }
}
