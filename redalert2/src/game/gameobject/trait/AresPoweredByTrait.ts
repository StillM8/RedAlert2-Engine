import { resolveAresPoweredByDecision } from "@/extensions/ares/AresTechnoRuntimeAdapters";
import { resolveAresPoweredUnitState } from "@/extensions/ares/AresPoweredUnitRuntime";
import { fnv32aStrings } from "@/util/math";
import { NotifyTick } from "./interface/NotifyTick";
import { NotifyPower } from "@/game/trait/interface/NotifyPower";

const DEFAULT_CHECK_INTERVAL_TICKS = 15;

/**
 * Generic runtime state for a TechnoType with Ares PoweredBy providers.
 *
 * The trait deliberately uses the same movement/attack disable hooks as the
 * existing robot-control trait. Provider discovery and the transition choice
 * stay in the Ares adapters, so this path has no Mental Omega object names.
 */
export class AresPoweredByTrait implements NotifyTick, NotifyPower {
    readonly deterministicStateKey: string = "AresPoweredByTrait";
    private gameObject: any;
    private offline = false;
    private powered = false;
    private ticksUntilCheck = 0;
    private readonly checkIntervalTicks: number;

    constructor(gameObject: any, checkIntervalTicks: number = DEFAULT_CHECK_INTERVAL_TICKS) {
        this.gameObject = gameObject;
        this.checkIntervalTicks = Math.max(0, Math.trunc(checkIntervalTicks));
    }

    getHash(): number {
        return fnv32aStrings([
            "AresPoweredByTrait",
            this.offline ? 1 : 0,
            this.powered ? 1 : 0,
            this.ticksUntilCheck,
        ]);
    }

    isOffline(): boolean {
        return this.offline;
    }

    isPowered(): boolean {
        return this.powered;
    }

    captureState(): { version: 1; offline: boolean; powered: boolean; ticksUntilCheck: number } {
        return { version: 1, offline: this.offline, powered: this.powered, ticksUntilCheck: this.ticksUntilCheck };
    }
    serializeState() { return this.captureState(); }
    validateState(state: unknown): void {
        const value = state as any;
        if (!value || value.version !== 1 || typeof value.offline !== "boolean" || typeof value.powered !== "boolean" || !Number.isSafeInteger(value.ticksUntilCheck) || value.ticksUntilCheck < 0 || value.ticksUntilCheck > this.checkIntervalTicks) throw new Error("Invalid Ares PoweredBy state");
    }
    restoreState(state: unknown): void {
        this.validateState(state); const value = state as any;
        this.offline = value.offline; this.powered = value.powered; this.ticksUntilCheck = value.ticksUntilCheck;
    }

    [NotifyTick.onTick](gameObject: any): void {
        const rules = gameObject?.rules?.ares?.poweredBy;
        if (!rules?.providers?.length) return;

        if (this.ticksUntilCheck > 0) {
            this.ticksUntilCheck--;
            return;
        }
        this.ticksUntilCheck = this.checkIntervalTicks;
        this.reconcile(gameObject);
    }

    /**
     * Provider availability is also driven by the owner's power ledger.  The
     * normal tick remains the fallback for lifecycle changes, but reacting to
     * power notifications prevents a PoweredBy unit from staying active for
     * up to the polling interval after a power plant/EMP/low-power transition.
     */
    [NotifyPower.onPowerLow](player: any): void {
        this.reconcileIfOwnedBy(player);
    }

    [NotifyPower.onPowerRestore](player: any): void {
        this.reconcileIfOwnedBy(player);
    }

    [NotifyPower.onPowerChange](player: any): void {
        this.reconcileIfOwnedBy(player);
    }

    private reconcileIfOwnedBy(player: any): void {
        if (this.gameObject?.owner === player) this.reconcile(this.gameObject);
    }

    private reconcile(gameObject: any): void {
        const rules = gameObject?.rules?.ares?.poweredBy;
        if (!rules?.providers?.length) return;

        const providers = this.getProviderObjects(gameObject);
        const providerDecision = resolveAresPoweredByDecision(rules, providers);
        const stateDecision = resolveAresPoweredUnitState({
            providerOnline: providerDecision.powered,
            deactivated: this.offline,
            isUnit: gameObject.isUnit?.() === true,
            insideBuilding: this.isInsideBuilding(gameObject),
            underEMP: gameObject.empTrait?.isUnderEMP?.() === true,
            operated: gameObject.operatorTrait?.isOffline?.() !== true,
        });
        this.powered = stateDecision.powered;

        if (stateDecision.transition === "power-down") {
            this.setOffline(gameObject, true);
        }
        else if (stateDecision.transition === "power-up") {
            this.setOffline(gameObject, false);
        }
    }

    private getProviderObjects(gameObject: any): Iterable<any> {
        const buildings = gameObject?.owner?.buildings;
        return buildings ?? [];
    }

    private isInsideBuilding(gameObject: any): boolean {
        const buildings = gameObject?.owner?.buildings;
        if (!buildings) return false;
        for (const building of buildings) {
            if (building?.garrisonTrait?.units?.includes(gameObject) === true ||
                building?.tankBunkerTrait?.unit === gameObject) {
                return true;
            }
        }
        return false;
    }

    private setOffline(gameObject: any, offline: boolean): void {
        this.offline = offline;
        if (offline) {
            gameObject.unitOrderTrait?.getTasks?.().forEach((task: any) => task.cancel?.());
            gameObject.moveTrait?.setDisabled?.(true);
            gameObject.attackTrait?.setDisabled?.(true);
            return;
        }

        // Do not override another generic suppressor while restoring power.
        if (gameObject.empTrait?.isUnderEMP?.() === true ||
            gameObject.parasiteableTrait?.isParalyzed?.() === true ||
            gameObject.magnetizedTrait?.isActive?.() === true ||
            gameObject.operatorTrait?.isOffline?.() === true) {
            return;
        }
        gameObject.moveTrait?.setDisabled?.(false);
        gameObject.attackTrait?.setDisabled?.(false);
    }

    dispose(): void {
        this.gameObject = undefined;
    }
}
