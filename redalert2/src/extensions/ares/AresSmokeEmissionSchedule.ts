/**
 * Frame-based cadence for Ares/Westwood Smoke particle systems.
 *
 * OpenTS documents SpawnFrames as the initial interval, Slowdown as the
 * per-frame interval increase, and SpawnCutoff as the interval where smoke
 * emission ends. The scheduler returns an average emission rate for a render
 * delta so the renderer can keep its particle simulation frame-rate
 * independent.
 */
export interface AresSmokeEmissionScheduleOptions {
    spawnFrames?: number;
    slowdown?: number;
    spawnCutoff?: number;
    spawnTranslucencyCutoff?: number;
}

export interface AresSmokeEmissionStep {
    /** Expected particle spawns during this step, before the particle cap. */
    emittedParticles: number;
    /** Portion of the step during which the system may still emit. */
    activeFrames: number;
    /** Average emissions per simulated second while the system is active. */
    spawnRatePerSecond: number;
    /** Frames and average rate for the original-opacity puffs. */
    normalFrames: number;
    normalSpawnRatePerSecond: number;
    /** Frames and average rate for puffs emitted beyond SpawnTranslucencyCutoff. */
    translucentFrames: number;
    translucentSpawnRatePerSecond: number;
    /** Current interval after applying Slowdown for the active part of the step. */
    spawnIntervalFrames: number;
    /** True once SpawnCutoff has ended emission. */
    finished: boolean;
}

const LOGIC_FRAMES_PER_SECOND = 15;

function finiteOr(value: number | undefined, fallback: number): number {
    return value !== undefined && Number.isFinite(value) ? value : fallback;
}

/** Integrate 1 / interval(t), including the engine's one-frame minimum. */
function integrateSpawns(interval: number, slowdown: number, frames: number): number {
    if (frames <= 0) return 0;
    if (slowdown === 0) return frames / interval;

    const framesToMinimum = slowdown < 0
        ? Math.max(0, (1 - interval) / slowdown)
        : Number.POSITIVE_INFINITY;
    const slopedFrames = Math.min(frames, framesToMinimum);
    const slopedEnd = Math.max(1, interval + slowdown * slopedFrames);
    const slopedSpawns = slopedFrames > 0
        ? Math.log(slopedEnd / interval) / slowdown
        : 0;
    const minimumIntervalFrames = Math.max(0, frames - slopedFrames);
    return slopedSpawns + minimumIntervalFrames;
}

export class AresSmokeEmissionSchedule {
    private intervalFrames: number;
    private readonly slowdown: number;
    private readonly spawnCutoff?: number;
    private readonly spawnTranslucencyCutoff?: number;
    private translucent = false;
    private stopped = false;

    constructor(options: AresSmokeEmissionScheduleOptions = {}) {
        this.intervalFrames = Math.max(1, finiteOr(options.spawnFrames, 1));
        this.slowdown = finiteOr(options.slowdown, 0);
        const cutoff = finiteOr(options.spawnCutoff, 0);
        this.spawnCutoff = cutoff > 0 ? cutoff : undefined;
        const translucencyCutoff = finiteOr(options.spawnTranslucencyCutoff, 0);
        this.spawnTranslucencyCutoff = translucencyCutoff > 0 ? translucencyCutoff : undefined;
        this.stopped = this.spawnCutoff !== undefined && this.intervalFrames > this.spawnCutoff;
        this.translucent = this.spawnTranslucencyCutoff !== undefined &&
            this.intervalFrames >= this.spawnTranslucencyCutoff;
    }

    get currentSpawnRatePerSecond(): number {
        return this.stopped ? 0 : LOGIC_FRAMES_PER_SECOND / this.intervalFrames;
    }

    get isFinished(): boolean {
        return this.stopped;
    }

    advance(deltaFrames: number): AresSmokeEmissionStep {
        const frames = Number.isFinite(deltaFrames) ? Math.max(0, deltaFrames) : 0;
        if (this.stopped) {
            return {
                emittedParticles: 0,
                activeFrames: 0,
                spawnRatePerSecond: 0,
                normalFrames: 0,
                normalSpawnRatePerSecond: 0,
                translucentFrames: 0,
                translucentSpawnRatePerSecond: 0,
                spawnIntervalFrames: this.intervalFrames,
                finished: true,
            };
        }
        if (frames === 0) {
            return {
                emittedParticles: 0,
                activeFrames: 0,
                spawnRatePerSecond: this.currentSpawnRatePerSecond,
                normalFrames: 0,
                normalSpawnRatePerSecond: this.translucent ? 0 : this.currentSpawnRatePerSecond,
                translucentFrames: 0,
                translucentSpawnRatePerSecond: this.translucent ? this.currentSpawnRatePerSecond : 0,
                spawnIntervalFrames: this.intervalFrames,
                finished: false,
            };
        }

        let activeFrames = frames;
        if (this.spawnCutoff !== undefined) {
            if (this.intervalFrames > this.spawnCutoff) {
                this.stopped = true;
                activeFrames = 0;
            }
            else if (this.slowdown > 0) {
                const framesUntilCutoff = Math.max(
                    0,
                    (this.spawnCutoff - this.intervalFrames) / this.slowdown,
                );
                if (frames > framesUntilCutoff) {
                    activeFrames = framesUntilCutoff;
                    this.stopped = true;
                }
            }
        }

        let normalFrames = 0;
        let translucentFrames = 0;
        if (!this.translucent && this.spawnTranslucencyCutoff !== undefined) {
            if (this.intervalFrames >= this.spawnTranslucencyCutoff) {
                this.translucent = true;
            }
            else if (this.slowdown > 0) {
                normalFrames = Math.min(
                    activeFrames,
                    (this.spawnTranslucencyCutoff - this.intervalFrames) / this.slowdown,
                );
                translucentFrames = activeFrames - normalFrames;
                if (translucentFrames > 0) this.translucent = true;
            }
            else {
                normalFrames = activeFrames;
            }
        }
        if (normalFrames === 0 && translucentFrames === 0) {
            if (this.translucent) translucentFrames = activeFrames;
            else normalFrames = activeFrames;
        }

        const normalEmissions = integrateSpawns(
            this.intervalFrames,
            this.slowdown,
            normalFrames,
        );
        const translucentEmissions = integrateSpawns(
            this.intervalFrames + this.slowdown * normalFrames,
            this.slowdown,
            translucentFrames,
        );
        const emittedParticles = normalEmissions + translucentEmissions;
        this.intervalFrames = Math.max(
            1,
            this.intervalFrames + this.slowdown * activeFrames,
        );

        return {
            emittedParticles,
            activeFrames,
            spawnRatePerSecond: activeFrames > 0
                ? emittedParticles / (activeFrames / LOGIC_FRAMES_PER_SECOND)
                : 0,
            normalFrames,
            normalSpawnRatePerSecond: normalFrames > 0
                ? normalEmissions / (normalFrames / LOGIC_FRAMES_PER_SECOND)
                : 0,
            translucentFrames,
            translucentSpawnRatePerSecond: translucentFrames > 0
                ? translucentEmissions / (translucentFrames / LOGIC_FRAMES_PER_SECOND)
                : 0,
            spawnIntervalFrames: this.intervalFrames,
            finished: this.stopped,
        };
    }
}
