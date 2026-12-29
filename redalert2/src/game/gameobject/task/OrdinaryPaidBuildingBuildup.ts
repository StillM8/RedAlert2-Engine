import { ObjectType } from "@/engine/type/ObjectType";
import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { QueueStatus, QueueType, type ProductionQueue } from "@/game/player/production/ProductionQueue";

/** Only the ordinary, genuinely paid human action or proven autonomous
 * stock Normal AI action path can mint this same-turn receipt. It is not
 * reconstructed from a serialized descriptor. */
export const ORDINARY_PAID_BUILDUP_TASK = "ordinary-paid-building-buildup";
export const ORDINARY_PAID_BUILDUP_READY = "ordinary-paid-building-ready";

export interface PaidBuildingOrigin {
    readonly version: 1;
    readonly actor: number;
    readonly owner: number;
    readonly ruleName: string;
    readonly objectType: ObjectType.Building;
    readonly paidPrice: number;
    readonly tile: { readonly rx: number; readonly ry: number };
    readonly placedTick: number;
    /** Optional only for the proven AI path; keep the human v1 bytes exact. */
    readonly normalAi?: { readonly version: 1; readonly lobbySlot: number };
}

interface NormalAiControllerBinding {
    readonly manager: any;
    readonly bot: object;
    readonly lobbySlot: number;
}
interface NormalAiPlacementBinding extends NormalAiControllerBinding {
    readonly action: object;
}
interface PaidBuildingBinding {
    readonly origin: PaidBuildingOrigin;
    readonly actor: any;
    readonly owner: any;
    readonly normalAi?: NormalAiControllerBinding;
}
interface ReadyTicket {
    readonly ticket: NonNullable<ReturnType<ProductionQueue["getFirst"]>>;
    readonly rules: any;
    readonly price: number;
    readonly quantity: 1;
    readonly progress: 1;
    readonly spent: number;
    readonly leftover: 0;
    readonly size: number;
    readonly placedTick: number;
    readonly normalAi?: NormalAiPlacementBinding;
}
const pending = new WeakMap<object, PaidBuildingBinding>();
const natural = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;

function ordinaryRules(rules: any): boolean {
    return !!rules && !rules.wall && !rules.laserFence && !rules.undeploysInto &&
        typeof rules.name === "string" && rules.name.length > 0;
}
function takeNormalAiPlacementSource(game: any, owner: any, action?: object): NormalAiPlacementBinding | undefined {
    // Optional serialization provenance must never abort ordinary placement
    // if an unsupported controller/metadata lookup is unavailable.
    try {
        const manager = game?.botManager;
        const actual = manager?.getOrdinaryNormalAiController?.(game, owner);
        if (!actual || !action || manager.isProcessingOrdinaryNormalAiAction?.(action, owner) !== true) return;
        return Object.freeze({manager, bot: actual.bot, lobbySlot: actual.lobbySlot, action});
    } catch {
        return undefined;
    }
}
function sameNormalAiController(game: any, owner: any, source: NormalAiControllerBinding): boolean {
    try {
        const manager = game?.botManager;
        if (manager !== source.manager || manager.isOrdinaryNormalAiCheckpointQueueEmpty?.() !== true) return false;
        const actual = manager.getOrdinaryNormalAiController?.(game, owner);
        return !!actual && actual.bot === source.bot && actual.lobbySlot === source.lobbySlot;
    } catch {
        return false;
    }
}
function canonicalActor(game: any, actor: any, owner: any, normalAi?: NormalAiControllerBinding): boolean {
    return actor?.type === ObjectType.Building && actor.isBuilding?.() === true && actor.isSpawned &&
        !actor.isDestroyed && !actor.isDisposed && !actor.limboData && actor.owner === owner &&
        natural(actor.id) && natural(owner?.playerListIndex) &&
        (normalAi ? owner.isAi === true && sameNormalAiController(game, owner, normalAi) : owner.isAi === false) &&
        !owner.isNeutral && !owner.isObserver && owner.defeated === false &&
        game?.playerList?.getAll?.()[owner.playerListIndex] === owner &&
        game?.world?.hasObjectId?.(actor.id) && game.world.getObjectById(actor.id) === actor &&
        owner.getOwnedObjects?.(true)?.includes(actor) && ordinaryRules(actor.rules) &&
        game?.rules?.getObject?.(actor.name, ObjectType.Building) === actor.rules &&
        actor.buildStatus === BuildStatus.BuildUp && actor.lastBuildStatus === BuildStatus.BuildUp &&
        natural(actor.tile?.rx) && natural(actor.tile?.ry) &&
        game?.map?.tiles?.getByMapCoords?.(actor.tile.rx, actor.tile.ry) === actor.tile;
}

/** Copy scalar values and the actual ticket identity BEFORE placeAt/shift:
 * both may notify listeners and alter the live queue. */
export function captureOrdinaryPaidBuildingTicket(game: any, owner: any, queue: ProductionQueue,
    rules: any, upgrade: boolean, action?: object): ReadyTicket | undefined {
    const ticket = queue.getFirst();
    const normalAi = owner?.isAi === true ? takeNormalAiPlacementSource(game, owner, action) : undefined;
    if (upgrade || (owner?.isAi !== false && !normalAi) || owner.isNeutral || owner.isObserver || owner.defeated !== false ||
        !ordinaryRules(rules) || !natural(game.currentTick) ||
        (queue.type !== QueueType.Structures && queue.type !== QueueType.Armory) ||
        queue.status !== QueueStatus.Ready || !ticket || ticket.rules !== rules || ticket.quantity !== 1 ||
        !natural(ticket.creditsEach) || ticket.creditsEach <= 0 || ticket.progress !== 1 ||
        ticket.creditsSpent !== ticket.creditsEach || ticket.creditsSpentLeftover !== 0 || !natural(queue.currentSize) || queue.currentSize < 1) return;
    return Object.freeze({ticket, rules, price: ticket.creditsEach, quantity: 1, progress: 1,
        spent: ticket.creditsSpent, leftover: 0, size: queue.currentSize, placedTick: game.currentTick,
        ...(normalAi ? {normalAi} : {})});
}

/** The exact ticket must still be the first, fully paid Ready item right
 * before the actual shift; placement listeners cannot swap its identity. */
export function ordinaryPaidBuildingTicketBeforeShift(queue: ProductionQueue, receipt: ReadyTicket | undefined): ReadyTicket | undefined {
    if (!receipt || queue.status !== QueueStatus.Ready || queue.currentSize !== receipt.size) return;
    const item = queue.getFirst();
    if (item !== receipt.ticket || item.rules !== receipt.rules || item.quantity !== receipt.quantity ||
        item.creditsEach !== receipt.price || item.creditsSpent !== receipt.spent ||
        item.creditsSpentLeftover !== receipt.leftover || item.progress !== receipt.progress) return;
    return receipt;
}

/** Called only AFTER the existing actual successful placement and queue shift.
 * No additional credit, queue, ownership, placement or simulation effect. */
export function rememberOrdinaryPaidBuilding(game: any, owner: any, queue: ProductionQueue,
    receipt: ReadyTicket | undefined, placed: readonly any[], tile: any): void {
    const actor = placed[0];
    if (!receipt || placed.length !== 1 || receipt.placedTick !== game.currentTick ||
        receipt.quantity !== 1 || receipt.progress !== 1 || receipt.spent !== receipt.price || receipt.leftover !== 0 ||
        queue.currentSize !== receipt.size - 1 || queue.getAll().includes(receipt.ticket) ||
        !canonicalActor(game, actor, owner, receipt.normalAi) || actor.rules !== receipt.rules ||
        actor.purchaseValue !== receipt.price || actor.tile !== tile || pending.has(actor)) return;
    const source = receipt.normalAi;
    if (source && source.manager.isProcessingOrdinaryNormalAiAction?.(source.action, owner) !== true) return;
    const normalAi = source && Object.freeze({manager: source.manager, bot: source.bot, lobbySlot: source.lobbySlot});
    const origin: PaidBuildingOrigin = Object.freeze({version: 1, actor: actor.id, owner: owner.playerListIndex,
        ruleName: actor.rules.name, objectType: ObjectType.Building, paidPrice: receipt.price,
        tile: Object.freeze({rx: tile.rx, ry: tile.ry}), placedTick: receipt.placedTick,
        ...(normalAi ? {normalAi: Object.freeze({version: 1 as const, lobbySlot: normalAi.lobbySlot})} : {})});
    pending.set(actor, Object.freeze({origin, actor, owner, ...(normalAi ? {normalAi} : {})}));
}

/** Only the actual original TaskRunner start in the same placement turn may
 * claim the proof. A later task must never revive it. */
export function takeOrdinaryPaidBuilding(game: any, actor: any): PaidBuildingBinding | undefined {
    const binding = pending.get(actor);
    if (!binding) return;
    pending.delete(actor);
    if (binding.origin.placedTick === game.currentTick && matchesOrdinaryPaidBuilding(game, actor, binding))
        return binding;
}

export function matchesOrdinaryPaidBuilding(game: any, actor: any, binding: PaidBuildingBinding): boolean {
    const origin = binding.origin;
    return binding.actor === actor && canonicalActor(game, actor, binding.owner, binding.normalAi) &&
        (binding.normalAi ? origin.normalAi?.version === 1 && origin.normalAi.lobbySlot === binding.normalAi.lobbySlot
            : origin.normalAi === undefined) &&
        origin.actor === actor.id && origin.owner === actor.owner.playerListIndex &&
        origin.ruleName === actor.rules.name && origin.objectType === actor.type &&
        origin.paidPrice === actor.purchaseValue && origin.tile.rx === actor.tile.rx && origin.tile.ry === actor.tile.ry;
}
