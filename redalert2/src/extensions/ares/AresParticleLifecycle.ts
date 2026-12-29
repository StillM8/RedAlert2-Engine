import type { AresParticleSystemRules, AresParticleTypeRules } from "./AresParticleSystems";

/**
 * Deterministic rules-side model of Ares particle state transitions.
 *
 * The GPU smoke renderer does not expose individual SHP states, so this model
 * is deliberately separate from rendering. It is used by simulations, tests,
 * and future particle backends to avoid silently treating parsed lifecycle
 * keys as cosmetic metadata.
 */
export interface AresParticleLifecycleState {
    particleType: AresParticleTypeRules;
    state: number;
    stateFrame: number;
    ageFrames: number;
    translucencySteps: number;
}

export interface AresParticleLifecycleResult {
    state: AresParticleLifecycleState;
    expired: boolean;
    successor?: AresParticleTypeRules;
    successorCount: number;
}

function behavior(type: AresParticleTypeRules): string {
    return (type.behavesLike ?? "").trim().toLocaleLowerCase("en-US");
}

function wrappedState(value: number): number {
    // Ares stores animation state in a signed byte.
    const byte = ((Math.trunc(value) % 256) + 256) % 256;
    return byte >= 128 ? byte - 256 : byte;
}

/** Create the state used when a ParticleType is emitted. */
export function createAresParticleLifecycleState(
    particleType: AresParticleTypeRules,
): AresParticleLifecycleState {
    return {
        particleType,
        state: wrappedState(particleType.startStateAI ?? 0),
        stateFrame: 0,
        ageFrames: 0,
        translucencySteps: 0,
    };
}

/**
 * Advance one simulation frame. `particleTypes` is the shared parsed registry
 * and is needed only when NextParticle names a successor.
 */
export function advanceAresParticleLifecycle(
    current: AresParticleLifecycleState,
    particleTypes: ReadonlyMap<string, AresParticleTypeRules>,
): AresParticleLifecycleResult {
    const type = current.particleType;
    const next: AresParticleLifecycleState = {
        ...current,
        ageFrames: current.ageFrames + 1,
        stateFrame: current.stateFrame + 1,
    };
    const maxAge = type.maxEC;
    if (maxAge !== undefined && Number.isFinite(maxAge) && maxAge > 0 && next.ageFrames >= maxAge) {
        return expireParticle(next, particleTypes);
    }

    const kind = behavior(type);
    if (kind === "spark" || kind === "railgun") {
        return { state: next, expired: false, successorCount: 0 };
    }

    const interval = Math.max(1, Math.abs(Math.trunc(type.stateAIAdvance ?? 4)));
    const end = wrappedState(type.endStateAI ?? 0);
    if (next.stateFrame < interval) {
        return { state: next, expired: false, successorCount: 0 };
    }
    next.stateFrame = 0;
    if (next.state < end || kind === "gas" || kind === "weakgas" || kind === "web") {
        next.state = wrappedState(next.state + 1);
    }

    const reachedEnd = next.state >= end && end >= 0;
    if (reachedEnd && (type.deleteOnStateLimit || kind === "gas" || kind === "weakgas" || kind === "web")) {
        if (type.deleteOnStateLimit) return expireParticle(next, particleTypes);
        // Gas-like particles loop from state 0 when not deleted.
        next.state = 0;
    }
    return { state: next, expired: false, successorCount: 0 };
}

function expireParticle(
    state: AresParticleLifecycleState,
    particleTypes: ReadonlyMap<string, AresParticleTypeRules>,
): AresParticleLifecycleResult {
    const nextName = state.particleType.nextParticle?.trim();
    const successor = nextName
        ? particleTypes.get(nextName.toLocaleLowerCase("en-US"))
        : undefined;
    const kind = behavior(state.particleType);
    const successorCount = successor
        ? (kind === "smoke" ? 2 : (kind === "gas" || kind === "weakgas" || kind === "web" ? 1 : 0))
        : 0;
    return { state, expired: true, successor, successorCount };
}
