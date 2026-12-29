import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { CallbackTask } from "@/game/gameobject/task/system/CallbackTask";
import { Task } from "@/game/gameobject/task/system/Task";
import { TaskGroup } from "@/game/gameobject/task/system/TaskGroup";
import { TaskStatus } from "@/game/gameobject/task/system/TaskStatus";
import { WaitMinutesTask } from "@/game/gameobject/task/system/WaitMinutesTask";
import { WaitTicksTask } from "@/game/gameobject/task/system/WaitTicksTask";
import { GameSpeed } from "@/game/GameSpeed";
import { resolveAresBuildingBuildupTime } from "@/extensions/ares/AresBuildingExtensions";
import { registerTaskStateFactory, type TaskStateContext } from "./TaskStateRegistry";
import { matchesOrdinaryPaidBuilding, ORDINARY_PAID_BUILDUP_READY, ORDINARY_PAID_BUILDUP_TASK,
    takeOrdinaryPaidBuilding } from "./OrdinaryPaidBuildingBuildup";

type Binding = NonNullable<ReturnType<typeof takeOrdinaryPaidBuilding>>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const ticksFor = (minutes: number) => Math.floor(GameSpeed.BASE_TICKS_PER_SECOND * minutes * 60);
const flags = (t: Task, status: TaskStatus, cancellable: boolean) =>
    t.status === status && t.cancellable === cancellable && t.blocking === true && t.useChildTargetLines === false &&
    t.waitingForChildrenToFinish === false && t.preventOpportunityFire === true && t.preventLanding === true && t.isAttackMove === false;

/** One specific original completion callback, NEVER a generic callback codec.
 * Its standalone descriptor stays unclassified unless its proved parent
 * promotes that exact child in its original position. */
class ReadyAfterPaidBuildUpTask extends Task {
    constructor(private readonly game: any, private readonly binding: Binding, private readonly startedTick: number) { super(); }
    onTick(building: any): boolean {
        building.setBuildStatus(BuildStatus.Ready, this.game);
        return true;
    }
    captureAsChild(binding: Binding, startedTick: number): Record<string, unknown> | undefined {
        if (this.binding !== binding || this.startedTick !== startedTick ||
            !flags(this, TaskStatus.NotStarted, true) || this.children.length !== 0) return;
        return {...super.getDeterministicState(), type: ORDINARY_PAID_BUILDUP_READY, version: 1,
            actor: binding.origin.actor, owner: binding.origin.owner, placedTick: binding.origin.placedTick, startedTick};
    }
}

export class WaitForBuildUpTask extends TaskGroup {
    public cancellable: boolean = false;
    private binding?: Binding;
    private startedTick?: number;

    constructor(private readonly buildTime: number, private readonly game: any) {
        super(new WaitMinutesTask(buildTime), new CallbackTask((building) => {
            building.setBuildStatus(BuildStatus.Ready, game);
        }));
    }

    onStart(building: any): void {
        // Same original enqueue and TaskRunner schedule. Claim ONLY at the
        // actual first same-placement-turn start, not from snapshot fields.
        const binding = takeOrdinaryPaidBuilding(this.game, building);
        const total = ticksFor(this.buildTime);
        if (!binding || !Number.isSafeInteger(total) || total <= 0 ||
            !building.unitOrderTrait.isIsolatedTask(this) ||
            !flags(this, TaskStatus.Running, false) || this.children.length !== 2 ||
            !(this.children[0] instanceof WaitMinutesTask) ||
            !flags(this.children[0], TaskStatus.NotStarted, true) ||
            this.children[0].children.length !== 0 || this.children[0].getDeterministicState().ticks !== total ||
            !(this.children[1] instanceof CallbackTask) || !flags(this.children[1], TaskStatus.NotStarted, true) ||
            this.children[1].children.length !== 0) return;
        this.binding = binding;
        this.startedTick = this.game.currentTick;
        this.children[1] = new ReadyAfterPaidBuildUpTask(this.game, binding, this.startedTick);
    }

    cancel(): void {
        // Existing cancellation semantics remain in Task. A cancel request
        // (including ownership changes) is outside this receipt's scope.
        this.binding = undefined;
        super.cancel();
    }

    captureOrdinaryPaidBuildupCheckpoint(): Record<string, unknown> | undefined {
        const binding = this.binding, startedTick = this.startedTick, building = binding?.actor;
        const totalTicks = ticksFor(this.buildTime);
        if (!binding || startedTick === undefined || startedTick !== binding.origin.placedTick ||
            !Number.isSafeInteger(totalTicks) || totalTicks <= 0 ||
            !Number.isSafeInteger(startedTick) || !Number.isSafeInteger(this.game.currentTick) ||
            !matchesOrdinaryPaidBuilding(this.game, building, binding) ||
            totalTicks !== ticksFor(resolveAresBuildingBuildupTime(building.rules, this.game.rules.general.buildupTime)) ||
            !building.unitOrderTrait.isIsolatedTask(this) ||
            !flags(this, TaskStatus.Running, false) || this.children.length !== 2) return;
        const [wait, ready] = this.children;
        const remaining = totalTicks - (this.game.currentTick - startedTick);
        if (!(wait instanceof WaitTicksTask) ||
            (wait.constructor !== WaitMinutesTask && wait.constructor !== WaitTicksTask) ||
            !flags(wait, TaskStatus.Running, true) || wait.children.length !== 0 ||
            !Number.isSafeInteger(remaining) || remaining < 0 || remaining >= totalTicks ||
            !(ready instanceof ReadyAfterPaidBuildUpTask)) return;
        const countdown = wait.getDeterministicState();
        const completion = ready.captureAsChild(binding, startedTick);
        if (countdown.type !== "wait-ticks" || countdown.ticks !== remaining || !completion) return;
        return {...super.getDeterministicState(), type: ORDINARY_PAID_BUILDUP_TASK, version: 1,
            origin: binding.origin, startedTick, totalTicks, children: [countdown, completion]};
    }

    getDeterministicState(): Record<string, unknown> {
        return this.captureOrdinaryPaidBuildupCheckpoint() ?? super.getDeterministicState();
    }

    private static validateOriginal(payload: any, context: TaskStateContext): WaitForBuildUpTask {
        const actor = context.gameObject;
        const original = actor?.unitOrderTrait?.getCurrentTask?.();
        const order = context.checkpointOrders as any;
        if (!(original instanceof WaitForBuildUpTask) || !original.binding ||
            original.binding.actor !== actor || original.game !== context.game ||
            context.resolveObjectById?.(payload?.origin?.actor) !== actor ||
            context.resolvePlayerByIndex?.(payload?.origin?.owner) !== actor.owner ||
            order?.version !== 2 || !Array.isArray(order.orders) || order.orders.length !== 0 ||
            !Array.isArray(order.tasks) || order.tasks.length !== 1 || order.tasks[0] !== payload ||
            order.waypointPath !== null || order.currentWaypointIndex !== null ||
            !same(original.captureOrdinaryPaidBuildupCheckpoint(), payload))
            throw Error("Invalid ordinary paid building buildup checkpoint");
        return original;
    }

    /** Detached constructor only. The registry restores saved wait counter
     * and flags/children. No onStart, payment, event or queue publication. */
    static restoreParent(payload: any, context: TaskStateContext): WaitForBuildUpTask {
        const original = this.validateOriginal(payload, context);
        const task = new WaitForBuildUpTask(original.buildTime, original.game);
        task.binding = original.binding;
        task.startedTick = original.startedTick;
        return task;
    }

    static restoreReady(payload: any, context: TaskStateContext): ReadyAfterPaidBuildUpTask {
        const parent = (context.checkpointOrders as any)?.tasks?.[0];
        const original = this.validateOriginal(parent, context);
        if (parent?.children?.[1] !== payload)
            throw Error("Invalid ordinary paid building ready child checkpoint");
        return new ReadyAfterPaidBuildUpTask(original.game, original.binding!, original.startedTick!);
    }
}

registerTaskStateFactory(ORDINARY_PAID_BUILDUP_TASK, (payload, context) => WaitForBuildUpTask.restoreParent(payload, context));
registerTaskStateFactory(ORDINARY_PAID_BUILDUP_READY, (payload, context) => WaitForBuildUpTask.restoreReady(payload, context));
