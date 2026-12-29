/**
 * The Ares Firestorm wall animation slots.
 *
 * Antares keeps two animation slots on a Firestorm wall building:
 *
 *  - `BuildingAnimSlot::Special` holds the ACTIVE animation
 *    (`FirestormActiveAnim`, default `GAFSDF_A`). It is created when the wall
 *    becomes active and destroyed when the wall stops being active.
 *  - `BuildingAnimSlot::SpecialTwo` holds the IDLE animation
 *    (`FirestormIdleAnim`, default `FSIDLE`). It is created occasionally
 *    while the wall is active.
 *
 * Both are skipped on a wall that is part of a straight line: Antares checks
 * the low nibble of the wall's frame index, and a mask of `0b0101` (north
 * and south) or `0b1010` (east and west) means the section runs straight
 * through, so the wall does not get the animation.
 *
 * The idle animation is a cosmetic flourish, so it must not consume the
 * shared PRNG: a peer that rolled the idle animation would desynchronise the
 * whole match. Antares' `(Random() & 0xF) == 0` draw is therefore replaced
 * here by a deterministic hash of the frame counter, which has the same
 * one-in-sixteen rate without touching the game's random source.
 */
import { fnv32aStrings } from "@/util/math";

/** The four-way connection mask of a straight wall section. */
export const ARES_FIRESTORM_STRAIGHT_NORTH_SOUTH = 0b0101;
/** The four-way connection mask of a straight wall section. */
export const ARES_FIRESTORM_STRAIGHT_EAST_WEST = 0b1010;

/**
 * How many frames the idle animation is held before the wall may show it
 * again.
 *
 * Antares lets the animation expire on its own; the art file decides how
 * long it lasts. The engine has no art-file timing here, so the slot is held
 * for a fixed, documented number of frames. The value only decides when the
 * flourish repeats, never whether the simulation agrees across peers.
 */
export const ARES_FIRESTORM_IDLE_ANIM_FRAMES = 60;

/**
 * Whether the wall is part of a straight section.
 *
 * Antares skips both animation slots when the connection mask is one of the
 * two straight-line masks.
 */
export function isAresFirestormStraightSection(connectionMask: number): boolean {
    if (!Number.isInteger(connectionMask) || connectionMask < 0 || connectionMask > 0x0f) {
        return false;
    }
    return connectionMask === ARES_FIRESTORM_STRAIGHT_NORTH_SOUTH ||
        connectionMask === ARES_FIRESTORM_STRAIGHT_EAST_WEST;
}

/**
 * The deterministic stand-in for Antares' one-in-sixteen random draw.
 *
 * The draw is a pure function of the frame counter, so two lockstep peers
 * always make the same decision and the shared PRNG is never touched.
 */
export function aresFirestormIdleDraw(frame: number): number {
    return fnv32aStrings(["AresFirestormIdle", Math.trunc(frame)]) & 0x0f;
}

/**
 * Whether the idle animation may be created this frame.
 *
 * Antares' gate is:
 *
 *   active && (CurrentFrame & 7) && !Anim && !straight && (Random() & 0xF) == 0
 *
 * The `CurrentFrame & 7` term requires a frame that is NOT on an eight-frame
 * boundary, and the random term is replaced by the deterministic draw above.
 */
export function shouldSpawnAresFirestormIdleAnim(
    active: boolean,
    connectionMask: number,
    frame: number,
    alreadyHeld: boolean,
): boolean {
    if (!active) return false;
    if (alreadyHeld) return false;
    if (isAresFirestormStraightSection(connectionMask)) return false;
    if (!Number.isFinite(frame) || frame < 0) return false;
    // Antares' `CurrentFrame & 7` gate: the frame must not be on an
    // eight-frame boundary.
    if ((Math.trunc(frame) & 7) === 0) return false;
    return aresFirestormIdleDraw(frame) === 0;
}

/**
 * Whether the active animation should exist.
 *
 * Antares creates the active animation when the wall becomes active and
 * removes it when the wall stops being active, except on a straight section.
 */
export function shouldHoldAresFirestormActiveAnim(
    active: boolean,
    connectionMask: number,
): boolean {
    if (!active) return false;
    return !isAresFirestormStraightSection(connectionMask);
}

/**
 * The versioned state a Firestorm wall carries.
 *
 * The two animation slots are part of the wall's persistent state: a resumed
 * game has to show the same wall with the same animation as the save it came
 * from, and the active-slot presence decides whether a straight section
 * shows the animation at all.
 */
export const ARES_FIRESTORM_WALL_ANIM_STATE_VERSION = 1 as const;

export interface AresFirestormWallAnimState {
    readonly version: typeof ARES_FIRESTORM_WALL_ANIM_STATE_VERSION;
    /** True while the wall holds the active animation. */
    readonly activeAnim: boolean;
    /**
     * The frame the idle animation is held until; zero when the wall holds
     * no idle animation. The frame counter is canonical state, so the value
     * is comparable across peers.
     */
    readonly idleAnimUntilFrame: number;
}

/** The empty animation state. */
export function createAresFirestormWallAnimState(): AresFirestormWallAnimState {
    return {
        version: ARES_FIRESTORM_WALL_ANIM_STATE_VERSION,
        activeAnim: false,
        idleAnimUntilFrame: 0,
    };
}

/**
 * Validate a captured animation state.
 *
 * A corrupt payload must not put the wall into an impossible state, so the
 * version and both fields are checked before the state is used.
 */
export function validateAresFirestormWallAnimState(state: unknown): AresFirestormWallAnimState | undefined {
    if (!state || typeof state !== "object") {
        return undefined;
    }
    const candidate = state as Partial<AresFirestormWallAnimState>;
    if (candidate.version !== ARES_FIRESTORM_WALL_ANIM_STATE_VERSION) {
        return undefined;
    }
    if (typeof candidate.activeAnim !== "boolean") {
        return undefined;
    }
    if (!Number.isSafeInteger(candidate.idleAnimUntilFrame) || (candidate.idleAnimUntilFrame as number) < 0) {
        return undefined;
    }
    return candidate as AresFirestormWallAnimState;
}

/**
 * The hash of the animation state.
 *
 * The state is part of the wall's canonical fingerprint, so two peers that
 * disagree about the wall's animation are detected.
 */
export function getAresFirestormWallAnimHash(state: AresFirestormWallAnimState): number {
    return fnv32aStrings([
        "AresFirestormWallAnim",
        state.activeAnim ? 1 : 0,
        state.idleAnimUntilFrame,
    ]);
}
