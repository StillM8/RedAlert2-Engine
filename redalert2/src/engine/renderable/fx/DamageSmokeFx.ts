import { AnimProps } from '@/engine/AnimProps';
import { ImageUtils } from '@/engine/gfx/ImageUtils';
import { AresSmokeEmissionSchedule } from '@/extensions/ares/AresSmokeEmissionSchedule';
import * as THREE from 'three';
import SPE from './speRuntime';
import { patchSpeGroup } from './speCompat';
const PARTICLE_COUNT = 1000;
export interface DamageSmokeFxOptions {
    /** Ares ParticleSystem cap; prevents the legacy 1000-particle fallback. */
    particleCap?: number;
    /** Authored Particle velocity, when present. */
    velocity?: number;
    /** Authored Particle deacceleration, when present. */
    deacc?: number;
    /** Authored Particle lifetime, in simulation logic frames. */
    maxEC?: number;
    /** Smoke radius interpreted in leptons per OpenTS; exact Ares parity is unverified. */
    spawnRadius?: number;
    /** Initial interval between Smoke particles, in simulation logic frames. */
    spawnFrames?: number;
    /** Amount added to the Smoke spawn interval per logic frame. */
    slowdown?: number;
    /** Spawn interval at which this Smoke system stops emitting. */
    spawnCutoff?: number;
    /** Spawn interval after which new puffs receive one additional fade step. */
    spawnTranslucencyCutoff?: number;
    /** ParticleType Translucency percentage (0 = opaque, 100 = invisible). */
    translucency?: number;
    /** ParticleSystem Lifetime in simulation logic frames; -1 means external lifetime. */
    systemLifetimeFrames?: number;
    /** Authored SHP state lifecycle; GPU playback remains an approximation. */
    startStateAI?: number;
    endStateAI?: number;
    stateAIAdvance?: number;
}
export class DamageSmokeFx {
    private static textureCache = new Map<any, THREE.Texture>();
    private gameObject: any;
    private smokeArt: any;
    private shpFile: any;
    private palette: any;
    private gameSpeed: any;
    private lifetimeSeconds: number;
    private finishRequested: boolean;
    private container?: any;
    private particleGroup?: SPE.Group;
    private particleEmitter?: SPE.Emitter;
    private translucentParticleEmitter?: SPE.Emitter;
    private particleMaxAge?: number;
    private particleRate?: number;
    private smokeSchedule?: AresSmokeEmissionSchedule;
    private lastUpdateMillis?: number;
    private firstUpdateMillis?: number;
    private timeLeft?: number;
    private options: DamageSmokeFxOptions;
    static clearTextureCache() {
        this.textureCache.forEach(texture => texture.dispose());
        this.textureCache.clear();
    }
    constructor(gameObject: any, smokeArt: any, shpFile: any, palette: any, gameSpeed: any, options: DamageSmokeFxOptions = {}) {
        this.gameObject = gameObject;
        this.smokeArt = smokeArt;
        this.shpFile = shpFile;
        this.palette = palette;
        this.gameSpeed = gameSpeed;
        this.options = options;
        this.lifetimeSeconds = Number.POSITIVE_INFINITY;
        this.finishRequested = false;
    }
    setContainer(container: any) {
        this.container = container;
    }
    create3DObject() {
        if (!this.particleGroup) {
            let texture = DamageSmokeFx.textureCache.get(this.shpFile);
            if (!texture) {
                const canvas = ImageUtils.convertShpToCanvas(this.shpFile, this.palette, true);
                texture = new THREE.Texture(canvas);
                texture.minFilter = THREE.NearestFilter;
                texture.magFilter = THREE.NearestFilter;
                texture.needsUpdate = true;
                texture.flipY = false;
                DamageSmokeFx.textureCache.set(this.shpFile, texture);
            }
            const authoredStartState = Math.max(0, Math.floor(this.options.startStateAI ?? 0));
            const authoredEndState = this.options.endStateAI !== undefined
                ? Math.max(authoredStartState, Math.floor(this.options.endStateAI))
                : Math.max(authoredStartState, this.shpFile.numImages - 1);
            const authoredStateAdvance = Math.max(1, Math.abs(Math.floor(this.options.stateAIAdvance ?? 4)));
            const authoredStateSpan = Math.max(1, authoredEndState - authoredStartState + 1);
            const authoredMaxAge = this.options.maxEC !== undefined &&
                Number.isFinite(this.options.maxEC) && this.options.maxEC > 0
                ? this.options.maxEC / 15
                : undefined;
            const authoredLoops = authoredMaxAge
                ? Math.max(1, (authoredMaxAge * 15) / (authoredStateSpan * authoredStateAdvance))
                : 1;
            this.particleGroup = new SPE.Group({
                texture: {
                    value: texture,
                    frames: new THREE.Vector2(this.shpFile.numImages, 1),
                    frameCount: this.shpFile.numImages,
                    // Ares starts from StartStateAI and advances by
                    // StateAIAdvance logic frames. SPE can express the
                    // resulting cadence, but not a per-particle frozen state;
                    // keep this approximation bounded to the authored range.
                    loop: Math.max(1, authoredLoops),
                },
                maxParticleCount: this.getParticleCount(),
                hasPerspective: false,
                transparent: true,
                alphaTest: 0,
                blending: THREE.NormalBlending
            });
            patchSpeGroup(this.particleGroup);
            this.particleGroup.mesh.name = "fx_damage_smoke";
            this.particleGroup.mesh.frustumCulled = false;
            const animProps = new AnimProps(this.smokeArt.art, this.shpFile);
            const rate = (this.smokeArt.art.getBool("Normalized") ? 2 : 1) * animProps.rate;
            this.particleMaxAge = authoredMaxAge ??
                (2 * this.shpFile.numImages) / animProps.rate;
            const particleCount = this.getParticleCount();
            this.particleRate = particleCount / this.particleMaxAge;
            this.smokeSchedule = new AresSmokeEmissionSchedule(this.options);
            const hasTranslucencyCutoff = this.options.spawnTranslucencyCutoff !== undefined &&
                Number.isFinite(this.options.spawnTranslucencyCutoff) &&
                this.options.spawnTranslucencyCutoff > 0;
            this.particleGroup.maxParticleCount = particleCount * (hasTranslucencyCutoff ? 2 : 1);
            // Legacy visual approximation: authored smoke motion is scaled by
            // art animation rate. The original per-game-frame physics is unverified.
            const velocity = (this.options.velocity ?? 9) * rate;
            const spawnRadius = Math.max(0, this.options.spawnRadius ?? 0);
            // The renderer retains its legacy vertical Deacc approximation;
            // frame-to-time conversion remains a separate compatibility gap.
            const acceleration = (this.options.deacc ?? 0.05) * rate;
            const translucency = this.options.translucency !== undefined &&
                Number.isFinite(this.options.translucency)
                ? Math.max(0, Math.min(100, this.options.translucency))
                : undefined;
            const opacity = translucency === undefined ? 0.5 : (100 - translucency) / 100;
            const emitterOptions = {
                particleCount,
                maxAge: { value: this.particleMaxAge },
                activeMultiplier: this.smokeSchedule.currentSpawnRatePerSecond / this.particleRate,
                position: {
                    value: this.computeEmitterPosition(),
                    // Engine world positions use lepton space. OpenTS documents
                    // this field in leptons; exact Ares sampling remains unverified.
                    // Keep smoke spread planar in the map's X/Z axes.
                    spread: new THREE.Vector3(spawnRadius, 0, spawnRadius),
                },
                acceleration: {
                    value: new THREE.Vector3(0, -acceleration, 0),
                    spread: new THREE.Vector3(2, 0, 2)
                },
                velocity: {
                    value: new THREE.Vector3(0, velocity, 0),
                    spread: new THREE.Vector3(0.1 * velocity, 0, 0.1 * velocity),
                },
                opacity: { value: opacity },
                size: {
                    value: Math.max(this.shpFile.height, this.shpFile.width)
                }
            };
            this.particleEmitter = new SPE.Emitter(emitterOptions);
            this.particleGroup.addEmitter(this.particleEmitter);
            if (hasTranslucencyCutoff) {
                this.translucentParticleEmitter = new SPE.Emitter({
                    ...emitterOptions,
                    activeMultiplier: 0,
                    opacity: { value: opacity * 0.5 },
                });
                this.particleGroup.addEmitter(this.translucentParticleEmitter);
            }
        }
    }
    private getParticleCount(): number {
        const cap = this.options.particleCap;
        if (cap === undefined || !Number.isFinite(cap) || cap <= 0) {
            return 128;
        }
        return Math.min(PARTICLE_COUNT, Math.max(8, Math.ceil(cap * 8)));
    }
    computeEmitterPosition() {
        const offset = this.gameObject.rules?.damageSmokeOffset;
        return this.gameObject.position.worldPosition
            .clone()
            .add(offset instanceof THREE.Vector3 ? offset : new THREE.Vector3());
    }
    get3DObject() {
        return this.particleGroup?.mesh;
    }
    update(timeMillis: number) {
        const lifetimeFrames = this.options.systemLifetimeFrames;
        if (lifetimeFrames !== undefined && Number.isFinite(lifetimeFrames) && lifetimeFrames >= 0 &&
            this.firstUpdateMillis !== undefined &&
            ((timeMillis - this.firstUpdateMillis) / 1000) * Math.max(0, this.gameSpeed.value) * 15 >= lifetimeFrames) {
            this.finishRequested = true;
        }
        this.finishEmission(timeMillis);
        if (this.particleEmitter) {
            this.particleEmitter.position.value = this.computeEmitterPosition();
        }
        if (this.translucentParticleEmitter) {
            this.translucentParticleEmitter.position.value = this.computeEmitterPosition();
        }
        if (this.lastUpdateMillis !== undefined) {
            const deltaTime = Math.max(0, timeMillis - this.lastUpdateMillis);
            const gameSpeed = Math.max(0, this.gameSpeed.value);
            const simulationSeconds = (deltaTime / 1000) * gameSpeed;
            const scheduleStep = this.smokeSchedule?.advance(simulationSeconds * 15);
            if (scheduleStep && this.particleEmitter && this.particleRate) {
                const normalSeconds = scheduleStep.normalFrames / 15;
                const translucentSeconds = scheduleStep.translucentFrames / 15;
                this.particleEmitter.activeMultiplier =
                    scheduleStep.normalSpawnRatePerSecond / this.particleRate;
                if (this.translucentParticleEmitter) {
                    this.translucentParticleEmitter.activeMultiplier = 0;
                }
                this.particleGroup?.tick(normalSeconds);
                if (translucentSeconds > 0 && this.translucentParticleEmitter) {
                    this.particleEmitter.activeMultiplier = 0;
                    this.translucentParticleEmitter.activeMultiplier =
                        scheduleStep.translucentSpawnRatePerSecond / this.particleRate;
                    this.particleGroup?.tick(translucentSeconds);
                }
                const emissionSeconds = normalSeconds + translucentSeconds;
                if (simulationSeconds > emissionSeconds) {
                    this.particleEmitter.activeMultiplier = 0;
                    if (this.translucentParticleEmitter) {
                        this.translucentParticleEmitter.activeMultiplier = 0;
                    }
                    this.particleGroup?.tick(simulationSeconds - emissionSeconds);
                }
            }
            else {
                this.particleGroup?.tick(simulationSeconds);
            }
            if (scheduleStep?.finished) {
                // Let the particles already emitted fade after the authored
                // SpawnCutoff, just as a finished smoke system does.
                this.finishRequested = true;
            }
        }
        else {
            this.firstUpdateMillis = timeMillis;
            this.particleGroup?.tick(0);
        }
        this.lastUpdateMillis = timeMillis;
        this.finishEmission(timeMillis);
        this.timeLeft = Math.max(0, 1 - (timeMillis - (this.firstUpdateMillis || 0)) / ((1000 * this.lifetimeSeconds) / this.gameSpeed.value));
        if (!this.timeLeft) {
            this.container?.remove(this);
            this.dispose();
        }
    }
    private finishEmission(timeMillis: number): void {
        if (this.finishRequested) {
            this.finishRequested = false;
            if (this.particleEmitter?.alive) {
                const elapsedTime = ((timeMillis - (this.firstUpdateMillis || 0)) / 1000) * this.gameSpeed.value;
                this.lifetimeSeconds = elapsedTime + (this.particleMaxAge || 0);
                this.particleEmitter.disable();
                this.translucentParticleEmitter?.disable();
            }
        }
    }
    finishAndRemove() {
        this.finishRequested = true;
    }
    dispose() {
        this.particleGroup?.mesh.geometry.dispose();
        this.particleGroup?.mesh.material.dispose();
    }
}
