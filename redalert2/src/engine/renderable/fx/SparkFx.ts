import { Coords } from '@/game/Coords';
import * as THREE from 'three';
import SPE from './speRuntime';
import { patchSpeGroup } from './speCompat';
export interface SparkFxOptions {
    particleCount?: number;
    spread?: number;
    velocity?: number;
    velocitySpread?: number;
    /** Authored X/Y horizontal and Z/upward velocity components. */
    velocityVector?: [number, number, number];
    /** Authored horizontal/upward velocity spreads. */
    velocitySpreadVector?: [number, number, number];
    acceleration?: number;
    /** Authored ParticleSystem SpawnDirection bias. */
    direction?: [number, number, number];
    positionProvider?: () => THREE.Vector3;
    /** Authored particle lifetime in simulation seconds for Ares systems. */
    particleLifetimeSeconds?: number;
    /** Expected fraction of authored spark bursts to emit. */
    spawnProbability?: number;
    /** The final simulation frame of a SparkSpawnFrames window always emits. */
    guaranteeFinalBurst?: boolean;
    /** Ares ColorList entries, in byte RGB form, for spark aging. */
    colorList?: number[][];
    /** Ares starting-color range, in byte RGB form. */
    startColor1?: [number, number, number];
    startColor2?: [number, number, number];
    /** Ares ColorSpeed, applied per simulation frame (renderer approximation). */
    colorSpeed?: number;
    /**
     * The exact burst samples, produced by the Ares spark model.
     *
     * When they are present the renderer writes them into the particle
     * buffer directly, so every spark travels on the velocity and lives for
     * the duration the model drew for it. Without them the renderer falls
     * back to the base-velocity-plus-spread approximation.
     */
    samples?: readonly { velocity: readonly [number, number, number]; durationFrames: number }[];
}
export class SparkFx {
    private static readonly PARTICLE_LIFETIME = 1;
    private static readonly MAX_PARTICLE_COUNT = 100;
    private static sparkTex?: THREE.DataTexture;
    private pos: THREE.Vector3;
    private color: THREE.Color;
    private spawnDurationSeconds: number;
    private gameSpeed: {
        value: number;
    };
    private totalDurationSeconds: number;
    private container?: any;
    private particleGroup?: SPE.Group;
    private particleEmitter?: SPE.Emitter;
    private firstUpdateMillis?: number;
    private lastUpdateMillis?: number;
    private timeLeft: number = 1;
    private finishRequested = false;
    private options: SparkFxOptions;
    constructor(pos: THREE.Vector3, color: THREE.Color, spawnDurationSeconds: number, gameSpeed: {
        value: number;
    }, options: SparkFxOptions = {}) {
        this.pos = pos;
        this.color = color;
        this.spawnDurationSeconds = spawnDurationSeconds;
        this.gameSpeed = gameSpeed;
        this.options = options;
        this.totalDurationSeconds = spawnDurationSeconds +
            (options.particleLifetimeSeconds ?? SparkFx.PARTICLE_LIFETIME);
    }
    setContainer(container: any): void {
        this.container = container;
    }
    create3DObject(): void {
        if (!this.particleGroup) {
            if (!SparkFx.sparkTex) {
                SparkFx.sparkTex = new THREE.DataTexture(new Uint8Array(4).fill(255), 1, 1, THREE.RGBAFormat);
                SparkFx.sparkTex.needsUpdate = true;
            }
            this.particleGroup = new SPE.Group({
                texture: { value: SparkFx.sparkTex },
                maxParticleCount: this.getParticleCount(),
            });
            patchSpeGroup(this.particleGroup);
            this.particleGroup.mesh.name = "fx_spark";
            this.particleGroup.mesh.frustumCulled = false;
            this.particleEmitter = new SPE.Emitter({
                maxAge: { value: this.options.particleLifetimeSeconds ?? SparkFx.PARTICLE_LIFETIME },
                ...(this.options.particleLifetimeSeconds !== undefined
                    ? { duration: this.spawnDurationSeconds }
                    : {}),
                ...(this.options.spawnProbability !== undefined
                    ? { activeMultiplier: this.options.spawnProbability }
                    : {}),
                position: {
                    value: this.pos,
                    spread: new THREE.Vector3(
                        this.options.spread ?? 10,
                        0,
                        this.options.spread ?? 10,
                    ).multiplyScalar(Coords.ISO_WORLD_SCALE),
                },
                acceleration: {
                    value: new THREE.Vector3(0, -(this.options.acceleration ?? 50), 0).multiplyScalar(Coords.ISO_WORLD_SCALE),
                    spread: new THREE.Vector3(0, 0, 0),
                },
                velocity: {
                    value: (() => {
                        const authored = this.options.velocityVector;
                        const direction = this.options.direction ?? [0, 0, 0];
                        const drawn = new THREE.Vector3(
                            authored?.[0] ?? 0,
                            authored?.[2] ?? (this.options.velocity ?? 30),
                            authored?.[1] ?? 0,
                        );
                        const speed = drawn.length();
                        if (direction.some(component => component !== 0)) {
                            drawn.add(new THREE.Vector3(direction[0], direction[2], direction[1]));
                            // OpenTS: SpawnDirection bends the random draw but
                            // restores its original speed after addition. SPE
                            // cannot normalize each spread sample, so this
                            // applies the exact rule to the authored base vector;
                            // spread remains an explicitly documented visual
                            // approximation.
                            if (speed > 0) drawn.setLength(speed);
                        }
                        return drawn.multiplyScalar(Coords.ISO_WORLD_SCALE);
                    })(),
                    spread: (() => {
                        const authored = this.options.velocitySpreadVector;
                        return new THREE.Vector3(
                            authored?.[0] ?? this.options.velocitySpread ?? 40,
                            authored?.[2] ?? 5,
                            authored?.[1] ?? this.options.velocitySpread ?? 40,
                        ).multiplyScalar(Coords.ISO_WORLD_SCALE);
                    })(),
                },
                color: { value: this.getColorTimeline() },
                opacity: { value: [1, 0.5] },
                size: { value: 1 },
                particleCount: this.getParticleCount(),
            });
            this.particleGroup.addEmitter(this.particleEmitter);
            this.applyExactSamples();
        }
    }
    /**
     * Write the exact Ares burst samples into the particle buffer.
     *
     * Ares gives every spark in a burst its own velocity, drawn from the
     * authored ranges and normalized per sample. The particle engine only
     * offers a base velocity plus a spread, which produces the right
     * distribution but not the right individual sparks, so the samples are
     * written into the buffer directly when the model supplies them.
     */
    private applyExactSamples(): void {
        const samples = this.options.samples;
        if (!samples?.length || !this.particleGroup || !this.particleEmitter) {
            return;
        }
        const attributes = (this.particleGroup as any).attributes;
        const velocity = attributes?.velocity;
        const params = attributes?.params;
        if (!velocity?.typedArray || !params?.typedArray) {
            return;
        }
        const velocityArray = velocity.typedArray as Float32Array;
        const paramsArray = params.typedArray as Float32Array;
        const offset = (this.particleEmitter as any).attributeOffset ?? 0;
        const maxAge = this.options.particleLifetimeSeconds ?? SparkFx.PARTICLE_LIFETIME;
        for (let index = 0; index < samples.length; index++) {
            const particle = offset + index;
            const sample = samples[index];
            velocityArray[particle * 3 + 0] = sample.velocity[0] * Coords.ISO_WORLD_SCALE;
            velocityArray[particle * 3 + 1] = sample.velocity[2] * Coords.ISO_WORLD_SCALE;
            velocityArray[particle * 3 + 2] = sample.velocity[1] * Coords.ISO_WORLD_SCALE;
            // The age the particle is born with decides how long it lives.
            const durationSeconds = sample.durationFrames > 0
                ? sample.durationFrames / 15
                : maxAge;
            paramsArray[particle * 4 + 2] = durationSeconds;
        }
        velocity.bufferAttribute.needsUpdate = true;
        params.bufferAttribute.needsUpdate = true;
    }
    /**
     * SPE interpolates a value-over-lifetime array uniformly. Ares advances
     * through ColorList once per logic frame using ColorSpeed plus a small
     * random increment. Sampling that progression gives the same monotonic
     * color transitions while remaining deterministic and compatible with
     * the GPU particle path.
     */
    private getColorTimeline(): THREE.Color[] {
        const colors = (this.options.colorList ?? [])
            .filter(color => color.length >= 3)
            .map(color => new THREE.Color(
                ((color[0] ?? 0) & 0xff) / 255,
                ((color[1] ?? 0) & 0xff) / 255,
                ((color[2] ?? 0) & 0xff) / 255,
            ));
        if (!colors.length) return [this.color];

        const start1 = this.options.startColor1;
        const start2 = this.options.startColor2;
        if (start1 || start2) {
            const a = start1 ?? [0, 0, 0];
            const b = start2 ?? [0, 0, 0];
            colors[0] = new THREE.Color(
                ((a[0] + b[0]) / 2) / 255,
                ((a[1] + b[1]) / 2) / 255,
                ((a[2] + b[2]) / 2) / 255,
            );
        }
        if (colors.length === 1) return colors;

        const frames = Math.max(1, this.options.particleLifetimeSeconds ?? SparkFx.PARTICLE_LIFETIME) * 15;
        const speed = this.options.colorSpeed ?? 0;
        // ColorSpeed=0 still advances by the native random [0,.05) term;
        // .025 is its expected value, making this a stable visual estimate.
        const progressPerFrame = speed + (speed === 0 ? 0.025 : 0);
        const samples = 32;
        return Array.from({ length: samples }, (_, index) => {
            const progress = Math.max(0, index / (samples - 1) * frames * progressPerFrame);
            const segment = Math.min(colors.length - 2, Math.floor(progress));
            const local = Math.max(0, Math.min(1, progress - segment));
            return colors[segment].clone().lerp(colors[segment + 1], local);
        });
    }
    private getParticleCount(): number {
        return Math.min(
            SparkFx.MAX_PARTICLE_COUNT,
            Math.max(1, Math.floor(this.options.particleCount ?? SparkFx.MAX_PARTICLE_COUNT)),
        );
    }
    get3DObject(): THREE.Object3D | undefined {
        return this.particleGroup?.mesh;
    }
    update(timeMillis: number): void {
        if (this.particleEmitter && this.options.positionProvider) {
            this.particleEmitter.position.value.copy(this.options.positionProvider());
        }
        if (this.lastUpdateMillis !== undefined) {
            const deltaTime = Math.max(0, timeMillis - this.lastUpdateMillis);
            const simulationDelta = (deltaTime / 1000) * this.gameSpeed.value;
            if (this.particleEmitter && this.options.guaranteeFinalBurst &&
                this.spawnDurationSeconds > 0 && this.firstUpdateMillis !== undefined) {
                const elapsed = ((timeMillis - this.firstUpdateMillis) / 1000) * this.gameSpeed.value;
                const finalFrame = Math.floor(this.spawnDurationSeconds * 15) - 1;
                const currentFrame = Math.floor(elapsed * 15);
                this.particleEmitter.activeMultiplier = currentFrame >= finalFrame ? 1 :
                    (this.options.spawnProbability ?? 1);
            }
            this.particleGroup?.tick(simulationDelta);
        }
        else {
            this.firstUpdateMillis = timeMillis;
            this.particleGroup?.tick(0);
        }
        this.lastUpdateMillis = timeMillis;
        if (this.finishRequested) {
            this.finishRequested = false;
            if (this.particleEmitter?.alive) {
                const elapsedSeconds = (timeMillis - (this.firstUpdateMillis || 0)) / 1000 * this.gameSpeed.value;
                this.totalDurationSeconds = elapsedSeconds +
                    (this.options.particleLifetimeSeconds ?? SparkFx.PARTICLE_LIFETIME);
                this.particleEmitter.disable();
            }
        }
        if (this.particleEmitter?.alive &&
            timeMillis - this.firstUpdateMillis! >=
                (1000 * this.spawnDurationSeconds) / this.gameSpeed.value) {
            this.particleEmitter.disable();
        }
        this.timeLeft = Math.max(0, 1 -
            (timeMillis - this.firstUpdateMillis!) /
                ((1000 * this.totalDurationSeconds) / this.gameSpeed.value));
        if (!this.timeLeft) {
            this.container?.remove(this);
            this.dispose();
        }
    }
    finishAndRemove(): void {
        this.finishRequested = true;
    }
    dispose(): void {
        this.particleGroup?.mesh.geometry.dispose();
        this.particleGroup?.mesh.material.dispose();
    }
}
