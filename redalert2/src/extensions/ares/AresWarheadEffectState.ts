/**
 * The Ares warhead effects that stop a unit doing what it normally does.
 *
 * Antares lets a warhead name two durations:
 *
 *   `Sonar.Duration`            how long the target is revealed by the sonar
 *   `DisableWeapons.Duration`    how long the target cannot fire
 *
 * Both timers are only ever extended, so a longer effect already running is
 * not shortened by a shorter one that lands later. A negative duration is
 * for an effect that lasts for good.
 */

/** The state a warhead's effects leave on a unit. */
export interface AresWarheadEffectState {
    /** How long the unit is revealed by the sonar, in ticks. */
    sonarTicks: number;
    /** How long the unit cannot fire, in ticks. */
    disableWeaponsTicks: number;
}

/** The state a fresh unit carries. */
export function createAresWarheadEffectState(): AresWarheadEffectState {
    return { sonarTicks: 0, disableWeaponsTicks: 0 };
}

/**
 * Apply a duration to a timer that is only ever extended.
 *
 * @returns the new remaining time.
 */
export function extendAresEffectTimer(current: number, duration: number): number {
    if (!Number.isFinite(duration) || duration === 0) {
        return Math.max(0, current);
    }
    // A negative duration is an effect that lasts for good, so the timer is
    // never counted down again.
    if (duration < 0) {
        return -1;
    }
    return Math.max(current, duration);
}

/**
 * The ticks a duration in seconds is worth.
 *
 * The engine counts in simulation frames at sixty a second.
 */
export function aresEffectTicks(seconds: number): number {
    if (!Number.isFinite(seconds) || seconds === 0) {
        return 0;
    }
    return seconds < 0 ? -1 : Math.max(0, Math.round(seconds * 60));
}

/**
 * Whether a unit's weapons are disabled.
 *
 * A timer of -1 is an effect that lasts for good.
 */
export function areAresWeaponsDisabled(state: AresWarheadEffectState | undefined): boolean {
    if (!state) {
        return false;
    }
    return state.disableWeaponsTicks !== 0;
}

/**
 * Whether a unit is revealed by the sonar.
 *
 * A timer of -1 is an effect that lasts for good.
 */
export function isAresSonarRevealed(state: AresWarheadEffectState | undefined): boolean {
    if (!state) {
        return false;
    }
    return state.sonarTicks !== 0;
}

/**
 * Advance the timers by one tick.
 *
 * A timer of -1 is an effect that lasts for good and never counts down.
 */
export function advanceAresWarheadEffectState(
    state: AresWarheadEffectState,
): AresWarheadEffectState {
    return {
        sonarTicks: state.sonarTicks < 0 ? -1 : Math.max(0, state.sonarTicks - 1),
        disableWeaponsTicks: state.disableWeaponsTicks < 0 ? -1 : Math.max(0, state.disableWeaponsTicks - 1),
    };
}
