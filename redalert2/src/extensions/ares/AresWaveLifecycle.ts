/**
 * The native lifecycle of an Ares weapon wave.
 *
 * A wave in the retail engine is not a projectile: it is its own object that
 * lives for a fixed number of frames, and a laser wave dies on a countdown
 * rather than on impact. Antares replaces the wave's update with its own,
 * and this module is that rule.
 *
 * The two wave kinds behave differently:
 *
 * - A sonic (or magnetron) wave counts down an energy counter one frame at
 *   a time. When it runs out, the wave is done.
 * - A laser wave counts down six points a frame and is done once it drops
 *   below 32. A laser wave therefore lives for a handful of frames, which
 *   is what makes it read as a flash rather than a travelling ring.
 *
 * A wave that is still travelling can also be kept alive: as long as the
 * owner is still shooting at the same target and is still in range, the
 * wave continues instead of ending.
 *
 * Nothing here consumes randomness, so the wave's lifetime is the same on
 * every lockstep client.
 */

/** The wave kinds Ares distinguishes. */
export type AresWaveKind = "sonic" | "laser" | "bigLaser" | "magnetron";

/** The initial energy counter of a sonic or magnetron wave. */
export const ARES_WAVE_INITIAL_ENERGY = 32;
/** The initial energy counter of a laser wave. */
export const ARES_LASER_WAVE_INITIAL_ENERGY = 60;
/** How much energy a laser wave loses per frame. */
export const ARES_LASER_WAVE_DECAY_PER_FRAME = 6;
/** The energy below which a laser wave is finished. */
export const ARES_LASER_WAVE_END_ENERGY = 32;
/** The energy at which a travelling wave stops being kept alive. */
export const ARES_WAVE_KEEPALIVE_END_ENERGY = 19;

export interface AresWaveState {
    readonly kind: AresWaveKind;
    /** The remaining energy of the wave. */
    energy: number;
    /** How many frames the wave has been alive. */
    ageFrames: number;
    /** Whether the wave is still travelling. */
    travelling: boolean;
    /** Whether the wave has finished and should be removed. */
    finished: boolean;
}

/**
 * Classify a weapon's wave kind.
 *
 * Antares' naming is counter-intuitive and is reproduced on purpose:
 * `Wave.IsLaser` selects the *bigger* wave and `Wave.IsBigLaser` selects
 * the smaller one. The engine's own wave enum has 1 as the larger wave and
 * 2 as the smaller, so the two labels cancel out and the effect comes out
 * right.
 */
export function resolveAresWaveKind(rules: {
    isSonic?: boolean;
    isMagBeam?: boolean;
    aresWeaponVisuals?: { waveIsLaser?: boolean; waveIsBigLaser?: boolean };
}): AresWaveKind {
    const visuals = rules?.aresWeaponVisuals;
    if (rules?.isMagBeam) {
        return "magnetron";
    }
    if (rules?.isSonic) {
        return "sonic";
    }
    if (visuals?.waveIsBigLaser) {
        return "bigLaser";
    }
    if (visuals?.waveIsLaser) {
        return "laser";
    }
    return "sonic";
}

/** The energy a fresh wave of this kind starts with. */
export function aresWaveInitialEnergy(kind: AresWaveKind): number {
    return kind === "laser" || kind === "bigLaser"
        ? ARES_LASER_WAVE_INITIAL_ENERGY
        : ARES_WAVE_INITIAL_ENERGY;
}

/** A fresh wave state. */
export function createAresWaveState(kind: AresWaveKind): AresWaveState {
    return {
        kind,
        energy: aresWaveInitialEnergy(kind),
        ageFrames: 0,
        travelling: true,
        finished: false,
    };
}

export interface AresWaveKeepAliveInput {
    /** Whether the wave still has a target. */
    hasTarget: boolean;
    /** Whether the owner is still shooting at the same target. */
    ownerTargetsSame: boolean;
    /** The owner's distance to the target, in the same units as the range. */
    distance: number;
    /** The weapon's range. */
    range: number;
    /** Whether the wave is a magnetron wave, which uses its own range test. */
    isMagnetron?: boolean;
}

/**
 * Whether a travelling wave is kept alive.
 *
 * Antares stops extending the wave once its energy counter reaches 19, so
 * a wave cannot live forever even when the owner keeps firing. The range
 * test is the retail one: the owner has to be within `range` of the target,
 * measured diagonally for a magnetron wave.
 */
export function isAresWaveKeptAlive(
    state: AresWaveState,
    input: AresWaveKeepAliveInput,
): boolean {
    if (!input.hasTarget || !input.ownerTargetsSame) {
        return false;
    }
    if (state.energy <= ARES_WAVE_KEEPALIVE_END_ENERGY) {
        return false;
    }
    if (input.isMagnetron) {
        // A magnetron wave uses the owner's own proximity test.
        return input.range >= input.distance;
    }
    // A non-magnetron wave compares against the diagonal distance.
    return input.range >= input.distance / Math.SQRT2;
}

/**
 * Advance a wave by one frame.
 *
 * The energy counter and the finished flag follow Antares' wave update
 * exactly: a laser wave loses six points a frame and is finished below 32,
 * every other wave loses one point a frame and is finished when it runs
 * out.
 */
export function advanceAresWave(state: AresWaveState): AresWaveState {
    const ageFrames = state.ageFrames + 1;
    if (state.kind === "laser" || state.kind === "bigLaser") {
        const energy = state.energy - ARES_LASER_WAVE_DECAY_PER_FRAME;
        return {
            ...state,
            energy,
            ageFrames,
            travelling: energy >= ARES_LASER_WAVE_END_ENERGY,
            finished: energy < ARES_LASER_WAVE_END_ENERGY,
        };
    }
    const energy = state.energy - 1;
    return {
        ...state,
        energy,
        ageFrames,
        travelling: energy >= 0,
        finished: energy < 0,
    };
}

/**
 * How many frames a wave of this kind lives.
 *
 * A laser wave lives for as long as its energy stays at or above 32; every
 * other wave lives until its energy runs out.
 */
export function aresWaveLifetimeFrames(kind: AresWaveKind): number {
    if (kind === "laser" || kind === "bigLaser") {
        const energy = ARES_LASER_WAVE_INITIAL_ENERGY;
        const decay = ARES_LASER_WAVE_DECAY_PER_FRAME;
        // The wave is finished on the first frame whose energy drops below
        // the end threshold.
        let frames = 0;
        let remaining = energy;
        while (remaining >= ARES_LASER_WAVE_END_ENERGY) {
            remaining -= decay;
            frames++;
        }
        return frames;
    }
    return ARES_WAVE_INITIAL_ENERGY + 1;
}
