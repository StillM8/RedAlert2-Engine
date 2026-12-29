import { NotifyTick } from "./interface/NotifyTick";
import {
    advanceAresWarheadEffectState,
    areAresWeaponsDisabled,
    createAresWarheadEffectState,
    extendAresEffectTimer,
    isAresSonarRevealed,
    type AresWarheadEffectState,
} from "@/extensions/ares/AresWarheadEffectState";

/**
 * The Ares warhead effects that stop a unit doing what it normally does.
 *
 * A warhead that names `Sonar.Duration` reveals its target for that long,
 * and one that names `DisableWeapons.Duration` stops it firing for that
 * long. Both timers are only ever extended, so a shorter effect that lands
 * later does not shorten a longer one already running.
 *
 * The timers are part of the unit's canonical state, so two clients that
 * disagree about them release their weapons at different times.
 */
export class AresWarheadEffectTrait implements NotifyTick {
    readonly deterministicStateKey: string = "AresWarheadEffectTrait";
    private state: AresWarheadEffectState = createAresWarheadEffectState();

    constructor(private readonly gameObject: any) {}

    /**
     * Reveal the unit by the sonar for the given seconds.
     *
     * @returns true when the unit is revealed by the sonar afterwards.
     */
    revealBySonar(seconds: number): boolean {
        const ticks = seconds < 0 ? -1 : Math.max(0, Math.round(seconds * 60));
        if (ticks === 0) {
            return isAresSonarRevealed(this.state);
        }
        this.state = {
            ...this.state,
            sonarTicks: extendAresEffectTimer(this.state.sonarTicks, ticks),
        };
        return true;
    }

    /**
     * Stop the unit firing for the given seconds.
     *
     * @returns true when the unit's weapons are disabled afterwards.
     */
    disableWeapons(seconds: number): boolean {
        const ticks = seconds < 0 ? -1 : Math.max(0, Math.round(seconds * 60));
        if (ticks === 0) {
            return areAresWeaponsDisabled(this.state);
        }
        this.state = {
            ...this.state,
            disableWeaponsTicks: extendAresEffectTimer(this.state.disableWeaponsTicks, ticks),
        };
        this.applyEffects();
        return true;
    }

    /** Whether the unit's weapons are disabled. */
    areWeaponsDisabled(): boolean {
        return areAresWeaponsDisabled(this.state);
    }

    /** Whether the unit is revealed by the sonar. */
    isRevealedBySonar(): boolean {
        return isAresSonarRevealed(this.state);
    }

    [NotifyTick.onTick](_gameObject?: any, world?: any): void {
        const before = this.state;
        const wasDisabled = areAresWeaponsDisabled(before);
        this.state = advanceAresWarheadEffectState(this.state);
        // The unit's weapons are disabled while the timer runs, so the
        // attack trait is told about it.
        const disabled = areAresWeaponsDisabled(this.state);
        if (disabled !== wasDisabled) {
            this.gameObject?.attackTrait?.setDisabled?.(disabled);
        }
        if (this.state.sonarTicks === 0 && before.sonarTicks !== 0) {
            world?.events?.dispatch?.(new AresSonarRevealExpiredEvent(this.gameObject));
        }
    }

    /**
     * Apply the effects the unit is under right now.
     *
     * The weapons are disabled as soon as the effect lands, rather than
     * waiting for the next tick to notice the change.
     */
    applyEffects(): void {
        if (areAresWeaponsDisabled(this.state)) {
            this.gameObject?.attackTrait?.setDisabled?.(true);
        }
    }

    getHash(): number {
        return hashAresWarheadEffectState(this.state);
    }

    captureState(): AresWarheadEffectState {
        return { ...this.state };
    }

    restoreState(state: unknown): void {
        if (!state || typeof state !== "object" ||
            !Number.isSafeInteger((state as any).sonarTicks) ||
            !Number.isSafeInteger((state as any).disableWeaponsTicks)) {
            throw new Error("Invalid Ares warhead effect state");
        }
        this.state = {
            sonarTicks: (state as any).sonarTicks,
            disableWeaponsTicks: (state as any).disableWeaponsTicks,
        };
    }
}

/**
 * The hash of a unit's warhead effect state.
 *
 * The timers are part of the unit's canonical state, so two clients that
 * disagree about them are not in the same game.
 */
export function hashAresWarheadEffectState(state: AresWarheadEffectState): number {
    let hash = 0x811c9dc5;
    for (const value of [state.sonarTicks, state.disableWeaponsTicks]) {
        hash ^= value & 0xff;
        hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
    }
    return hash >>> 0;
}

/** Emitted when a unit's sonar reveal runs out. */
export class AresSonarRevealExpiredEvent {
    public readonly type = "AresSonarRevealExpired";

    constructor(public readonly target: any) {}
}
