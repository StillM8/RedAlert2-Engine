import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { fnv32aStrings } from "@/util/math";
import { resolveAresEmpCounter } from "@/extensions/ares/AresEMP";
import { canApplyNpatchLegacyEmp } from "@/extensions/npatch/LegacyEMP";
import { BuildStatus } from "@/game/gameobject/Building";
import { HarvesterStatus } from "@/game/gameobject/trait/HarvesterTrait";
import { AresEmpStateChangeEvent } from "@/game/event/AresEmpStateChangeEvent";

interface DisableableTrait {
    isDisabled(): boolean;
    setDisabled(disabled: boolean): void;
}

/**
 * Runtime state for Ares' per-Techno EMP counter.
 *
 * This trait deliberately owns only the common paralysis state.  Building
 * systems such as radar, production, spawners and superweapons consume
 * isUnderEMP() through their own natural runtime services instead of making
 * the EMP implementation depend on those systems.
 */
export class EmpTrait implements NotifyTick {
    readonly deterministicStateKey: string = "EmpTrait";
    private gameObject: any;
    private remainingFrames = 0;
    private stateApplied = false;
    private previousMoveDisabled?: boolean;
    private previousAttackDisabled?: boolean;
    private sourceHouseName?: string;
    // Presentation-only provenance, never part of a gameplay hash/codec.
    // A restored or inherited counter has no live cue origin.
    private npatchLegacyCue = false;

    constructor(gameObject: any) {
        this.gameObject = gameObject;
    }

    isUnderEMP(): boolean {
        return this.remainingFrames > 0;
    }

    isDeactivated(): boolean {
        return this.stateApplied;
    }

    getRemainingFrames(): number {
        return this.remainingFrames;
    }

    /**
     * Carry an EMP over from one form of an object to another.
     *
     * Antares copies the remaining EMP duration from a deployed building to
     * the vehicle it un-deploys into, so a building that is sold while
     * disabled leaves the vehicle disabled for the rest of the time.
     */
    inheritFrom(other: EmpTrait | undefined): void {
        if (!other) {
            return;
        }
        const remaining = other.getRemainingFrames();
        if (remaining <= 0) {
            return;
        }
        this.remainingFrames = remaining;
        this.sourceHouseName = other.sourceHouseName;
    }

    /**
     * Applies one Ares EMP.Duration/EMP.Cap operation to this Techno.
     * Returns true when the operation affected an eligible state, including a
     * reapplication to a Techno that is already EMP'd.
     */
    apply(duration: number, cap: number, modifier = 1, sourcePlayer?: any, world?: any): boolean {
        if (!this.gameObject || !Number.isFinite(duration) || !Number.isFinite(cap)) {
            return false;
        }
        if (this.gameObject.rules?.immuneToEMP || this.hasVeteranEmpImmunity()) {
            return false;
        }

        return this.applyCounter(duration, cap, modifier, sourcePlayer, world);
    }

    /** Scoped #169 legacy pulse. Use its own class/hardening gate instead
     * of Ares' class defaults; keep the regular runtime deactivation and
     * recovery path. A shorter reapplication does not shorten an active
     * counter (native repeated-pulse semantics remain unqualified). */
    applyNpatch(duration: number, sourcePlayer?: any, world?: any): boolean {
        if (!this.gameObject || !Number.isFinite(duration) || duration <= 0 ||
            !canApplyNpatchLegacyEmp(world?.rules?.npatchEdition, this.gameObject) ||
            this.hasVeteranEmpImmunity()) return false;
        return this.applyCounter(duration, -1, 1, sourcePlayer, world, true);
    }

    private applyCounter(duration: number, cap: number, modifier: number, sourcePlayer?: any, world?: any, npatchLegacy = false): boolean {
        const oldRemaining = this.remainingFrames;
        const nextRemaining = resolveAresEmpCounter(oldRemaining, duration, cap, modifier);
        this.remainingFrames = nextRemaining;
        if (oldRemaining <= 0 && nextRemaining > 0) {
            this.sourceHouseName = this.getHouseName(sourcePlayer);
            this.npatchLegacyCue = npatchLegacy;
        }
        else if (oldRemaining > 0 && !npatchLegacy && (duration !== 0 || oldRemaining !== nextRemaining)) {
            // A co-authored canonical EMP operation can change the existing
            // lifetime; do not claim the legacy recovery cue for that mix.
            this.npatchLegacyCue = false;
        }

        // Ares records the counter immediately, but does not deactivate a
        // Techno while it is unloading/transforming. The counter continues to
        // tick; the object is deactivated as soon as that work is interruptible.
        if (nextRemaining > 0 &&
            !this.stateApplied &&
            this.isDeactivationAdvisable()) {
            this.enableParalysis(world, sourcePlayer);
        }
        else if (oldRemaining > 0 && nextRemaining <= 0) {
            this.disableParalysis(world, sourcePlayer);
        }

        return oldRemaining !== nextRemaining || nextRemaining > 0 || duration !== 0;
    }

    [NotifyTick.onTick](_gameObject?: any, world?: any): void {
        if (this.remainingFrames <= 0) {
            return;
        }
        if (!this.stateApplied && this.isDeactivationAdvisable()) {
            this.enableParalysis(world, this.resolveSourcePlayer(world));
        }
        this.remainingFrames--;
        if (this.remainingFrames <= 0) {
            this.remainingFrames = 0;
            this.disableParalysis(world);
        }
    }

    captureState(): { version: 1; remainingFrames: number; stateApplied: boolean; previousMoveDisabled?: boolean; previousAttackDisabled?: boolean; sourceHouseName?: string } {
        return {
            version: 1,
            remainingFrames: this.remainingFrames,
            stateApplied: this.stateApplied,
            ...(this.previousMoveDisabled === undefined ? {} : { previousMoveDisabled: this.previousMoveDisabled }),
            ...(this.previousAttackDisabled === undefined ? {} : { previousAttackDisabled: this.previousAttackDisabled }),
            ...(this.sourceHouseName ? { sourceHouseName: this.sourceHouseName } : {}),
        };
    }
    restoreState(state: unknown): void {
        if (!state || typeof state !== "object" || (state as any).version !== 1 ||
            !Number.isSafeInteger((state as any).remainingFrames) || (state as any).remainingFrames < 0 ||
            typeof (state as any).stateApplied !== "boolean") {
            throw new Error("Invalid EMP state");
        }
        this.disableParalysis();
        this.remainingFrames = (state as any).remainingFrames;
        this.stateApplied = (state as any).stateApplied;
        this.previousMoveDisabled = (state as any).previousMoveDisabled;
        this.previousAttackDisabled = (state as any).previousAttackDisabled;
        this.sourceHouseName = typeof (state as any).sourceHouseName === "string"
            ? (state as any).sourceHouseName
            : undefined;
        if (this.stateApplied) {
            this.setDisabled(this.gameObject?.moveTrait, true);
            this.setDisabled(this.gameObject?.attackTrait, true);
        }
    }
    getHash(): number {
        // remainingFrames alone is NOT sufficient: stateApplied and the
        // pre-EMP disabled flags decide what movement/attack state gets
        // restored on expiry. Two units with equal EMP timers but different
        // latent flags must diverge — they exit EMP into different states.
        return fnv32aStrings([
            "EmpTrait",
            this.remainingFrames,
            this.stateApplied ? 1 : 0,
            this.previousMoveDisabled ? 1 : 0,
            this.previousAttackDisabled ? 1 : 0,
            this.sourceHouseName ?? "",
        ]);
    }

    debugGetState(): { remainingFrames: number; underEMP: boolean } {
        return {
            remainingFrames: this.remainingFrames,
            underEMP: this.isUnderEMP(),
        };
    }

    dispose(): void {
        this.disableParalysis();
        this.gameObject = undefined;
    }

    private hasVeteranEmpImmunity(): boolean {
        return !!this.gameObject?.veteranTrait?.hasVeteranAbility?.(VeteranAbility.EMPIMMUNE);
    }

    /**
     * Whether the unit may be deactivated by an EMP right now.
     *
     * Antares leaves a unit that is selling, constructing or unloading
     * alone. The EMP is recorded and its counter runs down, but the
     * paralysis is applied only once that work is interruptible, so a unit
     * that is being sold is not frozen halfway through and a building that
     * is building up finishes rising.
     */
    private isDeactivationAdvisable(): boolean {
        // A harvester that is unloading cannot be frozen.
        if (this.gameObject?.harvesterTrait?.status === HarvesterStatus.Unloading) {
            return false;
        }
        // A building that is building up cannot be frozen, and a building
        // that is being sold cannot be frozen either. Selling is the
        // building's own build-down.
        const buildStatus = this.gameObject?.buildStatus;
        if (buildStatus !== undefined &&
            (buildStatus === BuildStatus.BuildUp || buildStatus === BuildStatus.BuildDown)) {
            return false;
        }
        // An unloading or transforming unit cannot be frozen.
        const hasUnloadingTask = (task: any): boolean =>
            !!task?.isAresEmpUnloading?.() ||
            !!task?.children?.some((child: any) => hasUnloadingTask(child));
        return !(this.gameObject?.unitOrderTrait?.getTasks?.() ?? []).some(hasUnloadingTask);
    }

    private enableParalysis(world?: any, sourcePlayer?: any): void {
        const newlyApplied = !this.stateApplied;
        if (!this.stateApplied) {
            this.previousMoveDisabled = this.gameObject.moveTrait?.isDisabled?.();
            this.previousAttackDisabled = this.gameObject.attackTrait?.isDisabled?.();
            this.stateApplied = true;
        }
        this.setDisabled(this.gameObject.moveTrait, true);
        this.setDisabled(this.gameObject.attackTrait, true);
        if (newlyApplied) {
            world?.events?.dispatch?.(new AresEmpStateChangeEvent(this.gameObject, true, sourcePlayer, this.npatchLegacyCue || undefined));
        }

        // Flying aircraft crash on EMP in Ares.  Threshold-based destruction
        // for other flying/hovering technos is a separate capability.
        if (this.gameObject.isAircraft?.() &&
            this.gameObject.zone === ZoneType.Air &&
            this.gameObject.crashableTrait?.crash) {
            this.gameObject.crashableTrait.crash();
        }
        if (newlyApplied) {
            this.gameObject.airSpawnTrait?.onEmp?.(this.gameObject);
        }
    }

    private disableParalysis(world?: any, sourcePlayer?: any): void {
        if (!this.stateApplied) {
            this.npatchLegacyCue = false;
            this.sourceHouseName = undefined;
            return;
        }
        this.setDisabled(this.gameObject?.moveTrait, this.previousMoveDisabled ?? false);
        this.setDisabled(this.gameObject?.attackTrait, this.previousAttackDisabled ?? false);
        this.previousMoveDisabled = undefined;
        this.previousAttackDisabled = undefined;
        this.stateApplied = false;
        world?.events?.dispatch?.(new AresEmpStateChangeEvent(this.gameObject, false, sourcePlayer, this.npatchLegacyCue || undefined));
        this.npatchLegacyCue = false;
        this.sourceHouseName = undefined;
    }

    private getHouseName(player: any): string | undefined {
        const name = String(player?.houseName ?? player?.mapHouse?.name ?? player?.name ?? "").trim();
        return name || undefined;
    }

    private resolveSourcePlayer(world: any): any {
        if (!this.sourceHouseName) return undefined;
        return world?.getPlayerByHouseName?.(this.sourceHouseName) ??
            world?.resolveMapOwner?.(this.sourceHouseName);
    }

    private setDisabled(trait: DisableableTrait | undefined, disabled: boolean): void {
        trait?.setDisabled(disabled);
    }
}
