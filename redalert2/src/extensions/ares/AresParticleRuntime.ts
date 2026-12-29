import {
    advanceAresParticleLifecycle,
    createAresParticleLifecycleState,
    type AresParticleLifecycleState,
} from "./AresParticleLifecycle";
import type { AresParticleTypeRules } from "./AresParticleSystems";
import { fnv32aStrings } from "@/util/math";

/** CPU-side deterministic coordinator for Ares particle state and succession. */
export interface AresRuntimeParticle {
    id: number;
    state: AresParticleLifecycleState;
    position?: readonly [number, number, number];
    velocity?: readonly [number, number, number];
}
export interface AresParticleEmission {
    predecessorId: number;
    successorId: number;
    particleType: AresParticleTypeRules;
    position?: readonly [number, number, number];
    velocity?: readonly [number, number, number];
}
export interface AresParticleRuntimeSnapshot {
    version: 1;
    nextId: number;
    particles: Array<{ id: number; typeId: string; state: Omit<AresParticleLifecycleState, "particleType">; position?: readonly [number, number, number]; velocity?: readonly [number, number, number] }>;
    damageClouds?: AresParticleDamageCloud[];
}

export interface AresParticleRuntimeStep {
    alive: AresRuntimeParticle[];
    expired: number[];
    emitted: AresParticleEmission[];
}

function validVector(value: unknown): value is readonly [number, number, number] | undefined {
    return value === undefined || (Array.isArray(value) && value.length === 3 && value.every(item => typeof item === "number" && Number.isFinite(item)));
}

/** Structural validation used by save/replay parsers before any live runtime mutates. */
export function validateAresParticleRuntimeSnapshot(snapshot: unknown): asserts snapshot is AresParticleRuntimeSnapshot {
    if (!snapshot || typeof snapshot !== "object") throw new Error("Invalid Ares particle snapshot");
    const candidate = snapshot as any;
    if (candidate.version !== 1 || !Number.isSafeInteger(candidate.nextId) || candidate.nextId < 1 || !Array.isArray(candidate.particles)) {
        throw new Error("Unsupported Ares particle snapshot");
    }
    const ids = new Set<number>();
    for (const entry of candidate.particles) {
        if (!entry || typeof entry !== "object" || !Number.isSafeInteger(entry.id) || entry.id < 1 || ids.has(entry.id) || typeof entry.typeId !== "string" || !entry.state ||
            !Number.isFinite(entry.state.state) || !Number.isFinite(entry.state.stateFrame) || !Number.isFinite(entry.state.ageFrames) ||
            !Number.isFinite(entry.state.translucencySteps) || !validVector(entry.position) || !validVector(entry.velocity)) {
            throw new Error("Invalid Ares particle entry");
        }
        ids.add(entry.id);
    }
    if (candidate.nextId <= Math.max(0, ...ids)) throw new Error("Invalid Ares particle nextId");
}

export function validateAresParticleDamageCloudSnapshot(clouds: unknown): asserts clouds is AresParticleDamageCloud[] {
    if (!Array.isArray(clouds)) throw new Error("Invalid Ares particle damage clouds");
    const ids = new Set<number>();
    for (const raw of clouds) {
        if (!raw || typeof raw !== "object" || !Number.isSafeInteger(raw.particleId) || raw.particleId < 1 || ids.has(raw.particleId) ||
            !Number.isSafeInteger(raw.pulseEveryFrames) || raw.pulseEveryFrames < 1 || !Number.isSafeInteger(raw.nextPulseFrame) || raw.nextPulseFrame < 0) {
            throw new Error("Invalid Ares particle damage cloud");
        }
        ids.add(raw.particleId);
    }
}

/**
 * Ares succession is a simulation operation, not a renderer operation. This
 * class is deliberately backend-neutral so save/load, replay and renderers
 * consume the same state transitions.
 */
export class AresParticleRuntime {
    private nextId = 1;
    private particles = new Map<number, AresRuntimeParticle>();
    constructor(private readonly types: ReadonlyMap<string, AresParticleTypeRules>) {}
    spawn(type: AresParticleTypeRules, options: Pick<AresRuntimeParticle, "position" | "velocity"> = {}): number {
        const id = this.nextId++;
        this.particles.set(id, { id, state: createAresParticleLifecycleState(type), ...options });
        return id;
    }
    get size(): number { return this.particles.size; }
    has(id: number): boolean { return this.particles.has(id); }
    snapshot(): AresRuntimeParticle[] { return [...this.particles.values()].map(p => ({ ...p, state: { ...p.state } })); }

    /**
     * The particle runtime's contribution to the canonical world hash.
     *
     * Particles live outside the object graph, so without this the two lockstep
     * clients would not notice a particle state divergence.
     */
    getHash(): number {
        const parts: (string | number)[] = ["AresParticleRuntime", this.nextId];
        for (const particle of [...this.particles.values()].sort((a, b) => a.id - b.id)) {
            parts.push(
                particle.id,
                particle.state.particleType.id,
                particle.state.state,
                particle.state.stateFrame,
                particle.state.ageFrames,
                particle.state.translucencySteps ?? 0,
                particle.position?.[0] ?? 0,
                particle.position?.[1] ?? 0,
                particle.position?.[2] ?? 0,
                particle.velocity?.[0] ?? 0,
                particle.velocity?.[1] ?? 0,
                particle.velocity?.[2] ?? 0,
            );
        }
        return fnv32aStrings(parts);
    }
    serialize(): AresParticleRuntimeSnapshot {
        return {
            version: 1,
            nextId: this.nextId,
            particles: [...this.particles.values()].map((particle) => ({
                id: particle.id,
                typeId: particle.state.particleType.id,
                state: {
                    state: particle.state.state,
                    stateFrame: particle.state.stateFrame,
                    ageFrames: particle.state.ageFrames,
                    translucencySteps: particle.state.translucencySteps,
                },
                position: particle.position,
                velocity: particle.velocity,
            })),
        };
    }

    restore(snapshot: unknown): void {
        validateAresParticleRuntimeSnapshot(snapshot);
        const candidate = snapshot as AresParticleRuntimeSnapshot;
        const restored = new Map<number, AresRuntimeParticle>();
        for (const entry of candidate.particles) {
            if (!Number.isSafeInteger(entry.id) || entry.id < 1 || restored.has(entry.id)) throw new Error("Invalid Ares particle identity");
            const type = this.types.get(entry.typeId.toLocaleLowerCase("en-US"));
            if (!type || !entry.state || !Number.isFinite(entry.state.state) || !Number.isFinite(entry.state.stateFrame) || !Number.isFinite(entry.state.ageFrames)) {
                throw new Error(`Unknown or invalid Ares particle type: ${entry.typeId}`);
            }
            restored.set(entry.id, { id: entry.id, state: { ...entry.state, particleType: type }, position: entry.position, velocity: entry.velocity });
        }
        this.particles = restored;
        this.nextId = Math.max(candidate.nextId, ...[0, ...restored.keys()].map(id => id + 1));
    }

    advance(): AresParticleRuntimeStep {
        const expired: number[] = [], emitted: AresParticleEmission[] = [];
        for (const particle of [...this.particles.values()]) {
            const result = advanceAresParticleLifecycle(particle.state, this.types);
            particle.state = result.state;
            if (!result.expired) continue;
            expired.push(particle.id);
            this.particles.delete(particle.id);
            if (!result.successor || result.successorCount === 0) continue;
            for (let i = 0; i < result.successorCount; i++) {
                const id = this.spawn(result.successor, { position: particle.position, velocity: particle.velocity });
                const successor = this.particles.get(id)!;
                emitted.push({ predecessorId: particle.id, successorId: id, particleType: successor.state.particleType, position: successor.position, velocity: successor.velocity });
            }
        }
        return { alive: this.snapshot(), expired, emitted };
    }
}

/** A small adapter used by simulation hosts to apply a particle's authored pulse. */
export interface AresParticleDamageTarget<T = unknown> {
    target: T;
    distance: number;
}
export function resolveAresParticleDamage(
    particle: Pick<AresParticleTypeRules, "damage" | "damageRange">,
    targets: readonly AresParticleDamageTarget[],
): readonly AresParticleDamageTarget[] {
    const range = Math.max(0, particle.damageRange ?? 0);
    if (!particle.damage || particle.damage === 0) return [];
    return targets.filter(({ distance }) => distance <= range);
}


export interface AresParticleDamageApplicationTarget<T = any> extends AresParticleDamageTarget<T> {
    /** Optional engine gate; false targets are not damaged. */
    canDamage?: boolean;
}

export interface AresParticleDamageApplication {
    target: any;
    amount: number;
}

/**
 * Apply one authored particle damage pulse through the normal Warhead API.
 * The caller supplies already-discovered world targets; this keeps particle
 * simulation deterministic and prevents the renderer from inventing combat.
 */
export function applyAresParticleDamagePulse(
    particle: Pick<AresParticleTypeRules, "damage" | "damageRange" | "warhead">,
    targets: readonly AresParticleDamageApplicationTarget[],
    warhead: { computeDamage(base: number, target: any, world: any): number; inflictDamage(amount: number, target: any, info: any, world: any): boolean },
    world: any,
    weaponInfo?: any,
): readonly AresParticleDamageApplication[] {
    const selected = resolveAresParticleDamage(particle, targets) as readonly AresParticleDamageApplicationTarget[];
    const applied: AresParticleDamageApplication[] = [];
    for (const candidate of selected) {
        if (candidate.canDamage === false) continue;
        const amount = warhead.computeDamage(particle.damage!, candidate.target, world);
        if (!Number.isFinite(amount) || amount === 0) continue;
        warhead.inflictDamage(amount, candidate.target, weaponInfo, world);
        applied.push({ target: candidate.target, amount });
    }
    return applied;
}

/** A world-independent damage cloud scheduler. Rendering must not own combat. */
export interface AresParticleDamageCloud { particleId: number; source?: unknown; sourcePlayer?: unknown; warheadName?: string; pulseEveryFrames: number; nextPulseFrame: number; }
export interface AresParticleDamageWorld<T = unknown> {
    /** The live combat world. The scheduler adapter itself is not a Game. */
    damageContext?: unknown;
    currentFrame: number;
    targetsForParticle(particle: AresRuntimeParticle, cloud?: AresParticleDamageCloud): readonly AresParticleDamageApplicationTarget<T>[];
    resolveWarhead(name: string | undefined): { computeDamage(base: number, target: T, world: unknown): number; inflictDamage(amount: number, target: T, info: unknown, world: unknown): boolean } | undefined;
    apply?: (application: AresParticleDamageApplication, cloud: AresParticleDamageCloud) => void;
}
/** Schedules recurring DamageRange pulses while lifecycle particles are alive. */
export class AresParticleDamageRuntime {
    private readonly clouds = new Map<number, AresParticleDamageCloud>();
    constructor(private readonly particles: AresParticleRuntime) {}
    attach(particleId: number, options: Partial<Omit<AresParticleDamageCloud, "particleId">> = {}): void {
        this.clouds.set(particleId, { particleId, pulseEveryFrames: Math.max(1, Math.trunc(options.pulseEveryFrames ?? 1)), nextPulseFrame: Math.max(0, Math.trunc(options.nextPulseFrame ?? 0)), source: options.source, sourcePlayer: options.sourcePlayer, warheadName: options.warheadName });
    }
    detach(particleId: number): void { this.clouds.delete(particleId); }
    serialize(): AresParticleDamageCloud[] { return [...this.clouds.values()].map(cloud => ({ ...cloud })); }

    /**
     * The damage cloud scheduler's contribution to the canonical world hash.
     *
     * The clouds decide when and how much damage a particle applies, so a
     * divergence here is a divergence in the outcome of the match.
     */
    getHash(): number {
        const parts: (string | number)[] = ["AresParticleDamageRuntime"];
        for (const cloud of [...this.clouds.values()].sort((a, b) => a.particleId - b.particleId)) {
            parts.push(
                cloud.particleId,
                cloud.pulseEveryFrames,
                cloud.nextPulseFrame,
                cloud.warheadName ?? "",
            );
        }
        return fnv32aStrings(parts);
    }
    restore(clouds: unknown): void {
        validateAresParticleDamageCloudSnapshot(clouds);
        const restored = new Map<number, AresParticleDamageCloud>();
        for (const raw of clouds) {
            if (!this.particles.has(raw.particleId)) throw new Error(`Unknown Ares particle damage cloud particle: ${raw.particleId}`);
            restored.set(raw.particleId, { particleId: raw.particleId, pulseEveryFrames: raw.pulseEveryFrames, nextPulseFrame: raw.nextPulseFrame, source: raw.source, sourcePlayer: raw.sourcePlayer, warheadName: raw.warheadName });
        }
        this.clouds.clear(); for (const [id, cloud] of restored) this.clouds.set(id, cloud);
    }
    tick<T>(world: AresParticleDamageWorld<T>): readonly AresParticleDamageApplication[] {
        const step = this.particles.advance();
        const emittedByPredecessor = new Map<number, AresParticleEmission[]>();
        for (const emission of step.emitted) {
            const list = emittedByPredecessor.get(emission.predecessorId) ?? [];
            list.push(emission);
            emittedByPredecessor.set(emission.predecessorId, list);
        }
        for (const id of step.expired) {
            const cloud = this.clouds.get(id);
            this.clouds.delete(id);
            if (!cloud) continue;
            // Ares particle succession is not necessarily one-to-one. Smoke
            // systems can emit two successors when a predecessor expires.
            // DamageRange belongs to the authored cloud, so every successor
            // must inherit an independent pulse schedule. Keeping only the
            // first successor silently dropped half of a gas cloud and made
            // damage depend on the renderer's succession order.
            for (const successor of emittedByPredecessor.get(id) ?? []) {
                this.clouds.set(successor.successorId, {
                    ...cloud,
                    particleId: successor.successorId,
                });
            }
        }
        const alive = new Map(step.alive.map(p => [p.id, p]));
        const applied: AresParticleDamageApplication[] = [];
        for (const cloud of this.clouds.values()) {
            const particle = alive.get(cloud.particleId);
            if (!particle || world.currentFrame < cloud.nextPulseFrame) continue;
            const warhead = world.resolveWarhead(particle.state.particleType.warhead);
            const damage = particle.state.particleType.damage;
            if (warhead && damage) {
                const pulse = applyAresParticleDamagePulse(particle.state.particleType, world.targetsForParticle(particle, cloud), warhead, world.damageContext ?? world, { particle: particle.state.particleType, source: cloud.source, sourcePlayer: cloud.sourcePlayer, warhead: cloud.warheadName });
                for (const application of pulse) { applied.push(application); world.apply?.(application, cloud); }
            }
            cloud.nextPulseFrame = world.currentFrame + cloud.pulseEveryFrames;
        }
        return applied;
    }
}
