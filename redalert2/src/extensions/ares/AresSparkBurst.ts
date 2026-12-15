/**
 * The exact Ares spark burst model.
 *
 * Antares' `ParticleSystemExt::ExtData::HandleSpark` builds a burst of
 * sparks like this:
 *
 * - The burst holds between half and a whole `ParticleCap` particles.
 * - Every particle draws its own velocity from the authored ranges:
 *   `XVelocity`, `YVelocity` and `MinZVelocity + ZVelocityRange`.
 * - The direction is the authored `SpawnDirection` plus that drawn
 *   velocity, and it is normalized *per sample* before the magnitude is
 *   applied. The speed of a spark therefore comes from its own draw, not
 *   from the authored direction.
 * - The particle lives for `MaxEC` frames, plus a random extra `MaxEC`.
 *
 * The draws are random in the original, and the original takes them from the
 * shared scenario random. The engine's renderer cannot do that: a cosmetic
 * draw from the shared random would make two lockstep clients disagree
 * about the state of the game. So the samples here are derived from a hash
 * of stable inputs instead, which gives the same *distribution* without
 * touching the shared random at all.
 *
 * The result is presentation only. It never enters the canonical
 * fingerprint, and it does not influence the simulation.
 */

export interface AresSparkVelocityRanges {
    /** The particle type's `XVelocity`. */
    xVelocity?: number;
    /** The particle type's `YVelocity`. */
    yVelocity?: number;
    /** The particle type's `MinZVelocity`. */
    minZVelocity?: number;
    /** The particle type's `ZVelocityRange`. */
    zVelocityRange?: number;
}

export interface AresSparkBurstOptions {
    /** The particle system's `ParticleCap`. */
    particleCap?: number;
    /** The particle system's `SpawnDirection`, in X/Y/Z particle units. */
    spawnDirection?: readonly [number, number, number];
    /** The particle type's velocity ranges. */
    velocity?: AresSparkVelocityRanges;
    /** The particle type's `MaxEC`, in frames. */
    maxEC?: number;
}

export interface AresSparkSample {
    /** The particle's velocity, in particle units. */
    readonly velocity: readonly [number, number, number];
    /** How long the particle lives, in frames. */
    readonly durationFrames: number;
}

/**
 * A small deterministic hash.
 *
 * The mix is the 32-bit finalizer from the MurmurHash family: it spreads
 * the inputs evenly, so two different draws do not produce neighbouring
 * values. It is not a cryptographic hash and does not need to be.
 */
function mix32(value: number): number {
    let hash = value >>> 0;
    hash ^= hash >>> 16;
    hash = Math.imul(hash, 0x85ebca6b) >>> 0;
    hash ^= hash >>> 13;
    hash = Math.imul(hash, 0xc2b2ae35) >>> 0;
    hash ^= hash >>> 16;
    return hash >>> 0;
}

/**
 * A deterministic unit value in [0, 1) derived from the inputs.
 *
 * The inputs are the burst's identity (its seed) and the index of the draw
 * within the burst. Two clients with the same seed produce the same
 * sequence; two different bursts produce different ones.
 */
function draw(seed: number, index: number, salt: number): number {
    return mix32(mix32(seed ^ Math.imul(index + 1, 0x9e3779b1)) ^ Math.imul(salt + 1, 0x85ebca6b)) / 0x100000000;
}

/**
 * The number of particles in one burst.
 *
 * Antares draws between half a `ParticleCap` and a whole `ParticleCap`.
 * A system with no cap has no burst at all, because the cap is what
 * bounds the burst.
 */
export function aresSparkBurstSize(particleCap: number | undefined, seed: number): number {
    const cap = Number.isFinite(particleCap) ? Math.trunc(particleCap as number) : 0;
    if (cap <= 0) {
        return 0;
    }
    const half = Math.floor(cap / 2);
    if (half <= 0) {
        return 1;
    }
    return half + Math.floor(draw(seed, 0, 0x51ed) * (half + 1));
}

/**
 * Build one spark burst.
 *
 * Every particle gets its own velocity draw and its own direction
 * normalization, which is what gives the burst its spread: two particles
 * that draw the same velocity range still point in slightly different
 * directions once the authored `SpawnDirection` is added to them.
 */
export function createAresSparkBurst(
    options: AresSparkBurstOptions,
    seed: number,
): AresSparkSample[] {
    const size = aresSparkBurstSize(options.particleCap, seed);
    if (size <= 0) {
        return [];
    }
    const direction = options.spawnDirection ?? [0, 0, 0];
    const xRange = Math.max(0, options.velocity?.xVelocity ?? 0);
    const yRange = Math.max(0, options.velocity?.yVelocity ?? 0);
    const minZ = options.velocity?.minZVelocity ?? 0;
    const zRange = Math.max(0, options.velocity?.zVelocityRange ?? 0);
    const maxEC = Math.max(0, Math.trunc(options.maxEC ?? 0));
    const samples: AresSparkSample[] = [];
    for (let index = 0; index < size; index++) {
        const velocityX = draw(seed, index, 0x01) * xRange;
        const velocityY = draw(seed, index, 0x02) * yRange;
        const velocityZ = minZ + draw(seed, index, 0x03) * zRange;

        const magnitude = Math.sqrt(
            velocityZ * velocityZ + velocityY * velocityY + velocityX * velocityX,
        );

        // The direction is the authored bias plus this particle's own draw,
        // and it is normalized per sample.
        let directionX = direction[0] + velocityX;
        let directionY = direction[1] + velocityY;
        let directionZ = direction[2] + velocityZ;
        const length = Math.sqrt(
            directionZ * directionZ + directionX * directionX + directionY * directionY,
        );
        if (length !== 0) {
            const scale = 1 / length;
            directionX *= scale;
            directionY *= scale;
            directionZ *= scale;
        }

        samples.push({
            velocity: [
                directionX * magnitude,
                directionY * magnitude,
                directionZ * magnitude,
            ],
            durationFrames: maxEC + Math.floor(draw(seed, index, 0x04) * (maxEC + 1)),
        });
    }
    return samples;
}

/**
 * The seed for a spark burst.
 *
 * The seed has to be stable across the two lockstep clients and different
 * between two bursts, so it is derived from the object's identity and the
 * frame the burst starts on. Nothing here comes from the shared random.
 */
export function aresSparkBurstSeed(
    objectId: number | string,
    frame: number,
    systemIndex: number,
): number {
    const id = typeof objectId === "number"
        ? objectId
        : [...String(objectId)].reduce((hash, character) => (mix32(hash ^ character.charCodeAt(0)) >>> 0), 0x811c9dc5);
    return mix32(
        mix32(id >>> 0) ^
        mix32(Math.trunc(frame) >>> 0) ^
        Math.imul(Math.trunc(systemIndex) + 1, 0x9e3779b1),
    );
}

/**
 * The lifetime of a spark burst, in frames.
 *
 * The burst window lasts for the authored `SparkSpawnFrames`, and the
 * particles themselves live for their own drawn duration.
 */
export function aresSparkBurstLifetimeFrames(
    sparkSpawnFrames: number | undefined,
    maxEC: number | undefined,
): number {
    const window = Math.max(0, Math.trunc(sparkSpawnFrames ?? 0));
    const life = Math.max(0, Math.trunc(maxEC ?? 0));
    return window + life * 2;
}

/**
 * The state of a damage system's spark window.
 *
 * Ares counts the window down one frame at a time, and the last frame of
 * the window always produces a burst. The window is over once the counter
 * has run out, and the system stops emitting.
 */
export interface AresSparkWindowState {
    /** How many frames of the window are left. */
    remainingFrames: number;
    /** Whether the window is over. */
    finished: boolean;
    /** Whether this frame is the last one of the window. */
    finalFrame: boolean;
    /** Whether a burst is emitted on this frame. */
    emitBurst: boolean;
}

export interface AresSparkWindowOptions {
    /** The particle system's `SparkSpawnFrames`. */
    sparkSpawnFrames?: number;
    /** The particle system's `SpawnSparkPercentage`. */
    spawnSparkPercentage?: number;
    /** The seed the percentage roll is derived from. */
    seed: number;
}

/**
 * Advance the spark window by one frame.
 *
 * The final frame of the window always emits, even when the authored
 * percentage is zero: that is the guaranteed last burst the native system
 * produces. Every other frame emits with the authored probability.
 */
export function advanceAresSparkWindow(
    state: AresSparkWindowState,
    options: AresSparkWindowOptions,
): AresSparkWindowState {
    const remainingFrames = Math.max(0, state.remainingFrames - 1);
    const finalFrame = remainingFrames === 0;
    const probability = Math.max(0, Math.min(1, options.spawnSparkPercentage ?? 0));
    const emitBurst = finalFrame || draw(options.seed, state.remainingFrames, 0x77) < probability;
    return {
        remainingFrames,
        finished: finalFrame,
        finalFrame,
        emitBurst,
    };
}

/** The window state a damage system's spark burst starts with. */
export function createAresSparkWindow(
    options: Pick<AresSparkWindowOptions, "sparkSpawnFrames">,
): AresSparkWindowState {
    const remainingFrames = Math.max(0, Math.trunc(options.sparkSpawnFrames ?? 0));
    return {
        remainingFrames,
        finished: remainingFrames === 0,
        finalFrame: remainingFrames === 0,
        emitBurst: false,
    };
}

/**
 * The spotlight radius a spark burst walks to.
 *
 * Ares nudges the radius by three every frame, up or down, and keeps it
 * inside its own bounds. The walk is a presentation detail of the light a
 * burst throws, so it is derived from a hash rather than from the shared
 * random.
 */
export const ARES_SPARK_RADIUS_MIN = 17;
export const ARES_SPARK_RADIUS_MAX = 41;

/** Advance the spark burst's spotlight radius by one frame. */
export function advanceAresSparkRadius(radius: number, seed: number, frame: number): number {
    const roll = draw(seed, frame, 0x5a);
    let next = radius;
    if (roll < 0.3) {
        next = radius - 3;
    }
    else if (roll < 0.6) {
        next = radius + 3;
    }
    return Math.min(ARES_SPARK_RADIUS_MAX, Math.max(ARES_SPARK_RADIUS_MIN, next));
}
