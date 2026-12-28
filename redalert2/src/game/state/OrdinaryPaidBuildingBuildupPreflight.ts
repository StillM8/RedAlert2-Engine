import { ObjectType } from "@/engine/type/ObjectType";
import { ORDINARY_PAID_BUILDUP_TASK, ORDINARY_PAID_BUILDUP_READY } from "@/game/gameobject/task/OrdinaryPaidBuildingBuildup";
import { WaitForBuildUpTask } from "@/game/gameobject/task/WaitForBuildUpTask";
import type { WorldObjectState, WorldStateSnapshot, WorldTraitState } from "./WorldStateSnapshot";
import type { ExtensionStateSnapshot } from "./ExtensionStateSnapshot";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const typed = (t: any) => t?.type === ORDINARY_PAID_BUILDUP_TASK || t?.type === ORDINARY_PAID_BUILDUP_READY;

interface Marker {
    trait: WorldTraitState;
    attached: boolean;
    path: string;
    task: any;
}
/** All serialized regular/attached task roots, including AttackTrait's
 * recursive opportunity graph. A new marker anywhere else is not authority. */
function markers(row: WorldObjectState): Marker[] {
    const found: Marker[] = [];
    const visit = (trait: WorldTraitState, attached: boolean, root: any, path: string) => {
        const stack = [{task: root, path}];
        const seen = new WeakSet<object>();
        while (stack.length) {
            const entry = stack.pop()!;
            const task = entry.task;
            if (!task || typeof task !== "object") continue;
            if (typed(task)) found.push({trait, attached, path: entry.path, task});
            if (seen.has(task)) continue;
            seen.add(task);
            if (Array.isArray(task.children)) task.children.forEach((child: any, i: number) =>
                stack.push({task: child, path: `${entry.path}.children[${i}]`}));
        }
    };
    const scan = (trait: WorldTraitState, attached: boolean) => {
        const state = trait.state as any;
        if (Array.isArray(state?.tasks)) state.tasks.forEach((task: any, i: number) => visit(trait, attached, task, `tasks[${i}]`));
        if (state?.opportunity) visit(trait, attached, state.opportunity, "opportunity");
    };
    row.traits.forEach(t => scan(t, false));
    row.attachedTraits?.forEach(t => scan(t, true));
    return found;
}

/** Enumerate actual world and owned limbo bodies, not the snapshot's claims. */
function liveBodies(game: any): Set<any> {
    const bodies = new Set<any>(game?.world?.getAllObjects?.() ?? []);
    for (const owner of game?.playerList?.getAll?.() ?? [])
        for (const body of owner.getOwnedObjects?.(true) ?? [])
            if (body?.limboData) bodies.add(body);
    return bodies;
}
function active(bodies: Iterable<any>): Map<number, {actor: any; task: WaitForBuildUpTask}> {
    const actors = new Map<number, {actor: any; task: WaitForBuildUpTask}>();
    for (const actor of bodies) {
        const task = actor?.unitOrderTrait?.getCurrentTask?.();
        if (task instanceof WaitForBuildUpTask && task.captureOrdinaryPaidBuildupCheckpoint()) {
            if (actors.has(actor.id)) throw Error("Duplicate live ordinary paid building buildup actor");
            actors.set(actor.id, {actor, task});
        }
    }
    return actors;
}
function exactRoot(row: WorldObjectState, found: Marker[], actor: any,
    task: WaitForBuildUpTask, objectKey: (trait: any) => string): boolean {
    const order = row.traits.filter(t => t.key === objectKey(actor.unitOrderTrait));
    if (order.length !== 1 || found.length !== 2) return false;
    const parent = found.find(m => !m.attached && m.trait === order[0] && m.path === "tasks[0]" &&
        m.task?.type === ORDINARY_PAID_BUILDUP_TASK);
    const child = found.find(m => !m.attached && m.trait === order[0] && m.path === "tasks[0].children[1]" &&
        m.task?.type === ORDINARY_PAID_BUILDUP_READY);
    const state = order[0].state as any;
    return !!parent && !!child && state?.tasks?.length === 1 && state.tasks[0] === parent.task &&
        parent.task.children?.length === 2 && parent.task.children[1] === child.task &&
        same(parent.task, task.captureOrdinaryPaidBuildupCheckpoint());
}

/** The original Building phases are not generic snapshot-core fields. Strict
 * restore therefore demands an independently replayed, still-active actual
 * same-turn paid task, the exact full body and owner economy. This runs
 * BEFORE any world membership/core/trait/owner mutations. */
export function preflightOrdinaryPaidBuildingBuildup(parsed: WorldStateSnapshot, game: any,
    resolveObject: (id: number) => any, liveRecord: (o: any, spawned: boolean) => WorldObjectState,
    objectKey: (trait: any) => string, strict: boolean): void {
    if (!strict) return;
    const saved = [...parsed.objects, ...parsed.limboObjects];
    const savedMarks = new Map(saved.map(row => [row.id, markers(row)]));
    const bodies = liveBodies(game), qualified = active(bodies);
    const candidates = new Set<number>(qualified.keys());
    for (const [id, found] of savedMarks) if (found.length) candidates.add(id);
    if (!candidates.size) return;

    // In this narrow eligible restore, check independent live graphs too:
    // marker duplicates/orphans in any ordinary, attached or opportunity
    // root, including limbo, must not become a valid alternate authority.
    const liveMarked = new Map<number, {row: WorldObjectState; found: Marker[]}>();
    for (const body of bodies) {
        const row = liveRecord(body, game.world.hasObjectId(body.id));
        const found = markers(row);
        if (found.length) {
            if (liveMarked.has(row.id)) throw Error("Duplicate live ordinary paid building buildup marker");
            candidates.add(row.id);
            liveMarked.set(row.id, {row, found});
        }
    }
    for (const id of candidates) {
        const witness = qualified.get(id), incoming = saved.filter(row => row.id === id);
        const live = liveMarked.get(id), found = savedMarks.get(id) ?? [];
        if (!witness || !live || incoming.length !== 1 || !parsed.objects.includes(incoming[0]) ||
            !incoming[0].spawned || resolveObject(id) !== witness.actor || parsed.tick !== game.currentTick ||
            !exactRoot(incoming[0], found, witness.actor, witness.task, objectKey) ||
            !exactRoot(live.row, live.found, witness.actor, witness.task, objectKey) ||
            !same(incoming[0], live.row))
            throw Error("Invalid ordinary paid building buildup replay body or task graph " + id);
        validateOwnerEconomy(parsed, witness.actor);
    }
}

/** All captured type keys must match canonical world capture (0..9).
 * Numeric aliases such as "02" could otherwise overwrite type 2 later
 * through restorePlayer's Number(key). The owner must remain undefeated. */
function validateOwnerEconomy(parsed: WorldStateSnapshot, actor: any): void {
    const owner = actor.owner;
    const houses = parsed.players.filter(p => p.index === owner.playerListIndex);
    const unitsBuilt: Record<string, number> = {};
    for (let type = 0; type <= 9; type++) {
        const built = owner.getUnitsBuilt(type);
        if (typeof built === "number") unitsBuilt[String(type)] = built;
    }
    if (houses.length !== 1 || houses[0].credits !== owner.credits ||
        owner.defeated !== false || houses[0].defeated !== false ||
        !same(houses[0].unitsBuilt, unitsBuilt) ||
        houses[0].unitsBuilt?.[String(ObjectType.Building)] !== owner.getUnitsBuilt(ObjectType.Building) ||
        houses[0].buildLimitState === undefined ||
        !same(houses[0].buildLimitState, owner.captureBuildLimitState()))
        throw Error("Invalid ordinary paid building buildup owner economy " + actor.id);
}

/** Production and BuildLimit history are duplicated in the extension
 * envelope. Compare the actual paid owner's entire ledger before either
 * envelope mutates the replayed world, and in direct strict extension restore. */
export function preflightOrdinaryPaidBuildingBuildupProduction(game: any, snapshot: unknown, strict = true): void {
    if (strict) validateProduction(active(liveBodies(game)), snapshot);
}

/** Both ordinary solo cold-load and saved-frontier viewer require the two
 * canonical envelopes for a qualified active task. Pure replay has neither. */
export function preflightOrdinaryPaidBuildingBuildupResume(game: any, world: unknown, extension: unknown,
    validateWorld: (state: unknown) => WorldStateSnapshot,
    validateExtension: (state: unknown) => ExtensionStateSnapshot): void {
    if (world === undefined && extension === undefined) return;
    const witnesses = active(liveBodies(game));
    if (!witnesses.size) return;
    if (world === undefined || extension === undefined)
        throw Error("Missing ordinary paid building buildup checkpoint envelope");
    // Both existing parsers are structural/read-only. They are passed by the
    // turn managers to avoid a state-module import cycle; malformed extension
    // structure with an intact paid ledger must not reach the world restorer.
    const parsedWorld = validateWorld(world), parsedExtension = validateExtension(extension);
    for (const witness of witnesses.values()) validateOwnerEconomy(parsedWorld, witness.actor);
    validateProduction(witnesses, parsedExtension);
}

function validateProduction(witnesses: Map<number, {actor: any; task: WaitForBuildUpTask}>, snapshot: unknown): void {
    if (!witnesses.size) return;
    const records = (snapshot as any)?.players;
    if (!Array.isArray(records)) throw Error("Invalid ordinary paid building buildup extension snapshot");
    for (const owner of new Set([...witnesses.values()].map(w => w.actor.owner))) {
        const rows = records.filter((r: any) => r?.playerListIndex === owner.playerListIndex);
        const production = owner.production?.captureState?.(), buildLimit = owner.captureBuildLimitState?.();
        if (rows.length !== 1 || production === undefined || buildLimit === undefined ||
            !same(rows[0].productionState, production) || !same(rows[0].buildLimitState, buildLimit))
            throw Error("Invalid ordinary paid building buildup production or build history " + owner.playerListIndex);
    }
}
