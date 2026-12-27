import { isPhobosVariableEvent } from "@/extensions/phobos/MissionVariables";
import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { houseReferenceMatches, resolveTriggerHousePlayer } from "@/game/trigger/HouseReference";

const standingEventTypes = new Set<number>([
    TriggerEventType.NoEvent,
    TriggerEventType.AnyEvent,
    TriggerEventType.DestroyedAllUnits,
    TriggerEventType.DestroyedAllBuildings,
    TriggerEventType.DestroyedAll,
    TriggerEventType.CreditsExceed,
    TriggerEventType.ElapsedTime,
    TriggerEventType.DestroyedBuildings,
    TriggerEventType.DestroyedUnits,
    TriggerEventType.NoFactoriesLeft,
    TriggerEventType.GlobalIsSet,
    TriggerEventType.GlobalIsCleared,
    TriggerEventType.LowPower,
    TriggerEventType.BuildingExists,
    TriggerEventType.LocalIsSet,
    TriggerEventType.LocalIsCleared,
    TriggerEventType.AmbientLightBelow,
    TriggerEventType.AmbientLightAbove,
    TriggerEventType.ElapsedScenarioTime,
    TriggerEventType.DestroyedAllUnitsNaval,
    TriggerEventType.DestroyedAllUnitsLand,
    TriggerEventType.BuildingNotExists,
    TriggerEventType.PowerFull,
    TriggerEventType.TechTypeExists,
    TriggerEventType.TechTypeDoesNotExist,
    TriggerEventType.ReverseEngineered,
    TriggerEventType.PhobosHouseOwnsTechno,
    TriggerEventType.PhobosHouseLacksTechno,
    TriggerEventType.HouseOwnsTechnoType,
    TriggerEventType.HouseDoesNotOwnTechnoType,
    TriggerEventType.TechnoTypeDoesNotExistMoreThan,
]);

const persistentTriggerEventTypes = new Set<number>([
    TriggerEventType.EnemyInSpotlight,
    TriggerEventType.DriverKilled,
    TriggerEventType.DriverKilledByHouse,
    TriggerEventType.VehicleTaken,
    TriggerEventType.VehicleTakenByHouse,
    TriggerEventType.SuperWeaponActivated,
    TriggerEventType.SuperWeaponDeactivated,
    TriggerEventType.SuperWeaponActivatedNearWaypoint,
    TriggerEventType.ReverseEngineersAnything,
    TriggerEventType.ReverseEngineersType,
    TriggerEventType.DestroyedByHouse,
    TriggerEventType.AllKeepAlivesDestroyed,
    TriggerEventType.AllKeepAliveBuildingsDestroyed,
]);

function eventType(event: any): number {
    const raw = event?.type;
    if (typeof raw === "number") {
        return raw;
    }
    const numeric = Number(raw);
    if (Number.isSafeInteger(numeric)) {
        return numeric;
    }
    if (typeof raw === "string") {
        const named = (TriggerEventType as any)[raw];
        if (Number.isSafeInteger(named)) {
            return named;
        }
    }
    return Number.NaN;
}

export function isTemporalTriggerEvent(event: any): boolean {
    const explicit = event?.temporal;
    if (typeof explicit === "boolean") {
        return explicit;
    }
    const type = eventType(event);
    if (type === 3 || type === 18) {
        return false;
    }
    return Number.isSafeInteger(type) && !standingEventTypes.has(type) && !isPhobosVariableEvent(type);
}

export function canRememberTriggerEvent(event: any): boolean {
    if (!isTemporalTriggerEvent(event)) {
        return false;
    }
    if (eventType(event) === TriggerEventType.EnemyInSpotlightNow) {
        return false;
    }
    if (typeof event?.rememberable === "boolean") {
        return event.rememberable;
    }
    if (typeof event?.canRemember === "boolean") {
        return event.canRemember;
    }
    const type = eventType(event);
    if (type === TriggerEventType.EnteredBy ||
        type === TriggerEventType.Abducted ||
        type === TriggerEventType.AbductedByHouse ||
        type === TriggerEventType.AbductsSomething ||
        type === TriggerEventType.AbductsSomethingOfHouse ||
        type === TriggerEventType.AttackedByAny ||
        type === TriggerEventType.AttackedByHouse ||
        type === TriggerEventType.AttackedOrDestroyedByAny ||
        type === TriggerEventType.AttackedOrDestroyedByHouse ||
        type === TriggerEventType.UnderEMP ||
        type === TriggerEventType.UnderEMPByHouse ||
        type === TriggerEventType.RemovedEMP ||
        type === TriggerEventType.RemovedEMPByHouse) {
        return false;
    }
    const name = String(event?.name ?? event?.eventName ?? event?.id ?? "").toLocaleLowerCase("en-US");
    return !name.includes("paralyzed") && !name.includes("repeating");
}

export function isPersistentTriggerEvent(event: any): boolean {
    return persistentTriggerEventTypes.has(eventType(event));
}

export class TriggerCondition {
    [key: string]: any;
    public event: any;
    public trigger: any;
    public blocking: boolean;
    public targets: any[];
    public temporal: boolean;
    public rememberable: boolean;
    public player?: any;
    constructor(event: any, trigger: any) {
        this.event = event;
        this.trigger = trigger;
        this.blocking = false;
        this.targets = [];
        this.temporal = isTemporalTriggerEvent(event);
        this.rememberable = canRememberTriggerEvent(event);
    }
    init(game: any): void {
        const player = resolveTriggerHousePlayer(game, this.trigger);
        if (player) {
            this.player = player;
        }
    }
    protected matchesHouse(context: any, player: any, reference: unknown): boolean {
        return houseReferenceMatches(context, player, reference);
    }
    check(context: any, events: any[]): boolean | any[] {
        throw new Error("Trigger condition does not implement check");
    }
    setTargets(targets: any[]): void {
        this.targets = targets;
    }
    reset(): void { }
    getDebugName(): string {
        return `${this.event.triggerId}[${this.event.eventIndex}] (${this.trigger.name}).`;
    }
}

/** Only simulation-owned scalar progress belongs here, never live players,
 * targets, map references, or derived lookups. Restore planning must not
 * mutate the condition or consume an RNG draw. */
export type TriggerConditionProgress = Record<string, number | boolean | null>;

export function isProgressCount(value: unknown): value is number {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export abstract class StatefulTriggerCondition extends TriggerCondition {
    abstract captureProgress(): TriggerConditionProgress;
    abstract prepareProgressRestore(value: unknown): () => void;

    protected progressFields(value: unknown, ...keys: string[]): Record<string, unknown> {
        if (!value || typeof value !== "object" || Array.isArray(value) ||
            Object.keys(value).length !== keys.length ||
            keys.some(key => !Object.prototype.hasOwnProperty.call(value, key))) {
            this.invalidProgress();
        }
        return value as Record<string, unknown>;
    }

    protected invalidProgress(): never {
        throw new Error(`Invalid condition progress for trigger ${this.getDebugName()}`);
    }
}
