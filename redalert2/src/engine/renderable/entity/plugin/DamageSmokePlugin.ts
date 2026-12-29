import { DamageSmokeFx } from "@/engine/renderable/fx/DamageSmokeFx";
import { SparkFx } from "@/engine/renderable/fx/SparkFx";
import { ObjectType } from "@/engine/type/ObjectType";
import type { AresParticleSystemRules } from "@/extensions/ares/AresParticleSystems";
import type { AresTypeSmokeRules } from "@/extensions/ares/AresAntaresTypeRules";
import {
    aresSparkBurstSeed,
    createAresSparkBurst,
} from "@/extensions/ares/AresSparkBurst";
import * as THREE from "three";

interface Art {
    getAnimation(name: string): any;
    hasObject?(name: string, type: ObjectType): boolean;
}

interface Theater {
    getPalette(paletteType: string, customPaletteName?: string): any;
}

interface ImageFinder {
    findByObjectArt(art: any): any;
}

interface GameSpeed {
    value: number;
}

/**
 * Renders the smoke half of Ares damage particle systems.
 *
 * The old renderer ignored the authored ParticleSystem -> Particle -> Image
 * chain and always emitted SGRYSMK1. This plugin resolves that chain at the
 * render boundary while keeping the simulation rules data-only. Spark systems
 * use the shared colored movement-particle path and repeat while the techno
 * remains in the authored yellow/red health state.
 */
export class DamageSmokePlugin {
    private gameObject: any;
    private art: Art;
    private theater: Theater;
    private imageFinder: ImageFinder;
    private gameSpeed: GameSpeed;
    private damageParticleSystems: readonly (AresParticleSystemRules | string)[];
    private renderableManager?: any;
    private smokeFx?: DamageSmokeFx;
    private lastDamaged?: boolean;
    private conditionYellow: number;
    private damageSparkParticleSystems: readonly (AresParticleSystemRules | string)[];
    private damageSparksEnabled: boolean;
    private sparkFx?: SparkFx;
    private sparkStartTime?: number;
    private sparkNextTime?: number;
    private sparkLifetimeMillis?: number;
    private randomState = 0x9e3779b9;
    /** Counts the bursts this plugin has produced, so two bursts differ. */
    private sparkBurstIndex = 0;
    /** Antares `Smoke.*`: the authored smoke animation and its chances. */
    private smokeRules?: AresTypeSmokeRules;

    constructor(
        gameObject: any,
        art: Art,
        theater: Theater,
        imageFinder: ImageFinder,
        gameSpeed: GameSpeed,
        damageParticleSystems?: readonly (AresParticleSystemRules | string)[],
        conditionYellow = 0.5,
        damageSparkParticleSystems?: readonly (AresParticleSystemRules | string)[],
        damageSparksEnabled = false,
        smokeRules?: AresTypeSmokeRules,
    ) {
        this.gameObject = gameObject;
        this.art = art;
        this.theater = theater;
        this.imageFinder = imageFinder;
        this.gameSpeed = gameSpeed;
        this.damageParticleSystems = damageParticleSystems ?? [];
        this.damageSparkParticleSystems = damageSparkParticleSystems ?? [];
        this.damageSparksEnabled = damageSparksEnabled;
        this.smokeRules = smokeRules;
        this.conditionYellow = conditionYellow > 0 && conditionYellow <= 1
            ? conditionYellow
            : 0.5;
    }

    onCreate(renderableManager: any): void {
        this.renderableManager = renderableManager;
    }

    update(time: number): void {
        if (this.damageParticleSystems.length === 0 &&
            (!this.damageSparksEnabled || this.damageSparkParticleSystems.length === 0)) {
            this.disposeSmokeFx();
            this.disposeSparkFx();
            return;
        }
        if (!this.renderableManager) return;

        const health = Number(this.gameObject.healthTrait?.health ?? 100);
        const isDamaged = health > 0 && health <= this.conditionYellow * 100;
        const isDamagedChanged = isDamaged !== this.lastDamaged;
        const isDestroyed = !!this.gameObject.isDestroyed;
        if (isDamagedChanged || isDestroyed) {
            this.lastDamaged = isDamaged;
            if (isDamaged && !isDestroyed) {
                // Antares `Smoke.ChanceRed`: the chance that a damaged unit
                // shows smoke at all. Undefined means always.
                const chanceRed = this.smokeRules?.chanceRed;
                if (chanceRed === undefined || chanceRed >= 1 ||
                    this.nextRandom() < chanceRed) {
                    this.createSmokeFx(time);
                }
                this.sparkNextTime = time;
            }
            else {
                this.disposeSmokeFx();
                this.disposeSparkFx();
            }
        }
        if (isDamaged && !isDestroyed && this.damageSparksEnabled) {
            this.updateSparkFx(time);
        }
    }

    private updateSparkFx(time: number): void {
        if (!this.damageSparkParticleSystems.length) return;
        if (this.sparkFx &&
            this.sparkStartTime !== undefined &&
            time - this.sparkStartTime >= (this.sparkLifetimeMillis ?? this.getSparkLifetimeMillis())) {
            this.sparkFx = undefined;
            this.sparkStartTime = undefined;
            this.sparkLifetimeMillis = undefined;
        }
        if (!this.sparkFx &&
            (this.sparkNextTime === undefined || time >= this.sparkNextTime)) {
            this.createSparkFx(time);
        }
    }

    private createSparkFx(time: number): void {
        const system = this.selectSparkSystem();
        // OpenTS/Ares default SpawnSparkPercentage is 0; the final
        // SparkSpawnFrames frame is guaranteed by the native system, but an
        // omitted/zero frame budget emits no damage burst.
        const probability = Math.max(0, Math.min(1, system?.spawnSparkPercentage ?? 0));
        if (probability === 0) {
            this.sparkNextTime = time + this.getSparkIntervalMillis(system);
            return;
        }
        const position = this.gameObject.position?.worldPosition?.clone?.();
        if (!position) return;
        const color = this.getSparkColor(system);
        const authoredFrames = system?.sparkSpawnFrames ?? 0;
        if (authoredFrames <= 0) {
            this.sparkNextTime = Number.POSITIVE_INFINITY;
            return;
        }
        const spawnFrames = Math.max(1, authoredFrames);
        const spawnDurationSeconds = spawnFrames / 15;
        const particle = system?.particle;
        const particleLifetimeSeconds = particle?.maxEC !== undefined &&
            Number.isFinite(particle.maxEC) && particle.maxEC > 0
            ? particle.maxEC / 15
            : undefined;
        // The burst is built by the Ares spark model, so every spark travels
        // on the velocity and lives for the duration the model drew for it.
        // The samples come from a hash of the object's identity and the
        // frame, never from the shared random.
        const seed = aresSparkBurstSeed(
            this.gameObject.id ?? this.gameObject.name ?? 0,
            this.getCurrentFrame(),
            this.sparkBurstIndex,
        );
        this.sparkBurstIndex++;
        const samples = createAresSparkBurst({
            particleCap: system?.particleCap,
            spawnDirection: system?.spawnDirection,
            velocity: {
                xVelocity: particle?.xVelocity,
                yVelocity: particle?.yVelocity,
                minZVelocity: particle?.minZVelocity ?? particle?.velocity,
                zVelocityRange: particle?.zVelocityRange,
            },
            maxEC: particle?.maxEC,
        }, seed);
        this.sparkStartTime = time;
        this.sparkNextTime = time + this.getSparkIntervalMillis(system);
        this.sparkLifetimeMillis =
            (spawnDurationSeconds + (particleLifetimeSeconds ?? 1)) *
            1000 / Math.max(0.01, this.gameSpeed.value);
        this.sparkFx = new SparkFx(
            position,
            color,
            spawnDurationSeconds,
            this.gameSpeed,
            {
                // SparkSpawnFrames covers the system's burst window. The
                // renderer distributes its expected bursts through this
                // bounded pool and applies SpawnSparkPercentage as a rate.
                // ParticleCap is the size of each native burst, not the
                // total number of frames in the system lifetime.
                particleCount: system?.particleCap ?? 50,
                spread: Math.max(5, system?.spawnRadius ?? 10),
                velocity: Math.max(10, particle?.minZVelocity ?? particle?.velocity ?? 30),
                velocitySpread: Math.max(
                    10,
                    particle?.xVelocity ?? 0,
                    particle?.yVelocity ?? 0,
                    particle?.zVelocityRange ?? 0,
                ),
                velocityVector: particle
                    ? [particle.xVelocity ?? 0, particle.yVelocity ?? 0, particle.minZVelocity ?? particle.velocity ?? 30]
                    : undefined,
                velocitySpreadVector: particle
                    ? [particle.xVelocity ?? 1, particle.yVelocity ?? 1, particle.zVelocityRange ?? 1]
                    : undefined,
                acceleration: Math.max(0, particle?.deacc ?? 0),
                ...(system?.spawnDirection ? { direction: system.spawnDirection } : {}),
                positionProvider: () => this.gameObject.position.worldPosition.clone(),
                particleLifetimeSeconds,
                spawnProbability: probability,
                guaranteeFinalBurst: true,
                colorList: particle?.colorList,
                startColor1: particle?.startColor1,
                startColor2: particle?.startColor2,
                colorSpeed: particle?.colorSpeed,
                samples,
            },
        );
        this.renderableManager.addEffect(this.sparkFx);
    }

    /**
     * The current simulation frame.
     *
     * The frame is what makes two bursts of the same system differ, so it
     * has to be the simulation's own counter rather than a render counter.
     */
    private getCurrentFrame(): number {
        const world = (this.gameObject as any).world ?? (this.gameObject as any).game;
        const frame = world?.frame ?? world?.currentFrame ?? (this.gameObject as any).frame;
        return Number.isFinite(frame) ? Math.trunc(frame) : 0;
    }

    private selectSparkSystem(): AresParticleSystemRules | undefined {
        if (!this.damageSparkParticleSystems.length) return undefined;
        const selected = this.damageSparkParticleSystems[
            Math.floor(this.nextRandom() * this.damageSparkParticleSystems.length)
        ];
        return typeof selected === "string" ? { id: selected } : selected;
    }

    private getSparkColor(system: AresParticleSystemRules | undefined): THREE.Color {
        const color = system?.particle?.colorList?.find(values =>
            values.length >= 3 && values.some(value => value > 0));
        return new THREE.Color(
            (color?.[0] ?? 255) / 255,
            (color?.[1] ?? 255) / 255,
            (color?.[2] ?? 255) / 255,
        );
    }

    private nextRandom(): number {
        this.randomState = (1664525 * this.randomState + 1013904223) >>> 0;
        return this.randomState / 0x100000000;
    }

    private getSparkIntervalMillis(system: AresParticleSystemRules | undefined): number {
        return (Math.max(1, system?.sparkSpawnFrames ?? system?.spawnFrames ?? 1) / 15) * 1000 /
            Math.max(0.01, this.gameSpeed.value);
    }

    private getSparkLifetimeMillis(): number {
        return 1000 / Math.max(0.01, this.gameSpeed.value) +
            Math.max(0, (this.sparkNextTime ?? 0) - (this.sparkStartTime ?? 0));
    }

    private createSmokeFx(time: number): void {
        if (this.smokeFx) return;
        const resolved = this.resolveSmokeAnimation();
        if (!resolved) return;

        const image = this.imageFinder.findByObjectArt(resolved.animation);
        if (!image) return;
        // Ares ParticleType Palette= takes precedence for shape particles.
        // The animation palette remains the compatibility fallback for legacy
        // or flat definitions that do not carry particle metadata.
        const palette = this.theater.getPalette(
            resolved.animation.paletteType,
            resolved.system?.particle?.palette ?? resolved.animation.customPaletteName,
        );
        this.smokeFx = new DamageSmokeFx(
            this.gameObject,
            resolved.animation,
            image,
            palette,
            this.gameSpeed,
            {
                particleCap: resolved.system?.particleCap,
                maxEC: resolved.system?.particle?.maxEC,
                translucency: resolved.system?.particle?.translucency,
                velocity: resolved.system?.particle?.velocity,
                deacc: resolved.system?.particle?.deacc,
                spawnRadius: resolved.system?.spawnRadius,
                spawnFrames: resolved.system?.spawnFrames,
                slowdown: resolved.system?.slowdown,
                spawnCutoff: resolved.system?.spawnCutoff,
                spawnTranslucencyCutoff: resolved.system?.spawnTranslucencyCutoff,
                systemLifetimeFrames: resolved.system?.lifetime,
                startStateAI: resolved.system?.particle?.startStateAI,
                endStateAI: resolved.system?.particle?.endStateAI,
                stateAIAdvance: resolved.system?.particle?.stateAIAdvance,
            },
        );
        this.renderableManager.addEffect(this.smokeFx);
    }

    private resolveSmokeAnimation(): {
        system?: AresParticleSystemRules;
        animation: any;
    } | undefined {
        // Antares `Smoke.Anim` names the smoke animation outright. When the
        // type authors one, it replaces the retail grey smoke even if the
        // type also lists a damage smoke particle system.
        const authoredAnim = this.smokeRules?.anim;
        if (authoredAnim) {
            if (this.art.hasObject && !this.art.hasObject(authoredAnim, ObjectType.Animation)) {
                return undefined;
            }
            const animation = this.art.getAnimation(authoredAnim);
            if (animation) {
                return { system: undefined, animation };
            }
        }
        if (!this.damageParticleSystems.length) return undefined;
        const selected = this.damageParticleSystems[
            Math.floor(this.nextRandom() * this.damageParticleSystems.length)
        ];
        const system = typeof selected === "string" ? undefined : selected;
        const authoredImage = system?.particle?.image;
        // Keep the retail fallback for tests and older rule sets that only
        // expose the flat DamageParticleSystems ID list. A parsed system with
        // no Particle image is not silently replaced by grey smoke.
        const hasParticleMetadata = system?.particle !== undefined ||
            system?.holdsWhat !== undefined ||
            system?.behavesLike !== undefined ||
            system?.particleCap !== undefined ||
            system?.spawnFrames !== undefined ||
            system?.slowdown !== undefined ||
            system?.spawnCutoff !== undefined ||
            system?.spawnTranslucencyCutoff !== undefined ||
            system?.spawnRadius !== undefined;
        const imageName = authoredImage ?? (!hasParticleMetadata ? "SGRYSMK1" : undefined);
        if (!imageName) return undefined;
        if (this.art.hasObject && !this.art.hasObject(imageName, ObjectType.Animation)) {
            return undefined;
        }
        const animation = this.art.getAnimation(imageName);
        return animation ? { system, animation } : undefined;
    }

    private disposeSmokeFx(): void {
        if (this.smokeFx) {
            this.smokeFx.finishAndRemove();
            this.smokeFx = undefined;
        }
    }

    private disposeSparkFx(): void {
        this.sparkFx?.finishAndRemove();
        this.sparkFx = undefined;
        this.sparkStartTime = undefined;
        this.sparkNextTime = undefined;
        this.sparkLifetimeMillis = undefined;
    }

    onRemove(): void {
        this.renderableManager = undefined;
        this.disposeSmokeFx();
        this.disposeSparkFx();
    }

    dispose(): void {
        this.disposeSmokeFx();
        this.disposeSparkFx();
    }
}
