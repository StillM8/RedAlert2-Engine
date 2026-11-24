import { describe, expect, test } from "bun:test";
import * as THREE from "three";

(globalThis as any).THREE = THREE;
(globalThis as any).window = globalThis;

const { getDamageSmokeParticleSystems } = await import("@/engine/renderable/entity/RenderableFactory");
const { DamageSmokePlugin } = await import("@/engine/renderable/entity/plugin/DamageSmokePlugin");
const { DamageSmokeFx } = await import("@/engine/renderable/fx/DamageSmokeFx");
const { SparkFx } = await import("@/engine/renderable/fx/SparkFx");
const { ImageUtils } = await import("@/engine/gfx/ImageUtils");

function installLegacyThreeGlobal(): void {
    (globalThis as any).window = globalThis;
    (globalThis as any).THREE = Object.assign({}, THREE, {
        Math: { generateUUID: THREE.MathUtils.generateUUID },
    });
}

describe("Ares damage-particle render integration", () => {
    test("normalizes SpawnDirection while preserving authored spark speed and colors sparks", () => {
        installLegacyThreeGlobal();
        const fx = new SparkFx(
            new THREE.Vector3(),
            new THREE.Color(1, 1, 1),
            2 / 15,
            { value: 1 },
            {
                particleCount: 6,
                particleLifetimeSeconds: 20 / 15,
                velocityVector: [0, 0, 10],
                velocitySpreadVector: [0, 0, 0],
                direction: [0, 0, 60],
                colorList: [[255, 0, 0], [0, 255, 0], [0, 0, 255]],
                startColor1: [0, 0, 0],
                startColor2: [255, 255, 0],
                colorSpeed: 0.13,
            },
        );
        fx.create3DObject();
        const emitter = (fx as any).particleEmitter;
        const velocity = emitter.velocity._value;
        expect(velocity.length()).toBeGreaterThan(0);
        expect(velocity.y).toBeGreaterThan(velocity.x);
        expect(velocity.y).toBeGreaterThan(velocity.z);
        expect(emitter.color._value.length).toBeGreaterThan(2);
        expect(emitter.color._value[0].r).toBeCloseTo(0.5, 5);
        fx.dispose();
    });

    test("uses the pre-resolved Ares smoke selection when present", () => {
        const vanilla = ["VanillaSmoke"];
        const aresSmoke = [{ id: "CustomSmoke" }];

        expect(getDamageSmokeParticleSystems({
            damageParticleSystems: vanilla,
            aresDamageParticles: {
                damageSparksEnabled: true,
                damageSmokeParticleSystems: aresSmoke,
                damageSparksParticleSystems: [],
            },
        })).toEqual(aresSmoke);
    });

    test("keeps the vanilla list when no Ares selection is present", () => {
        const vanilla = ["VanillaSmoke"];
        expect(getDamageSmokeParticleSystems({ damageParticleSystems: vanilla })).toBe(vanilla);
    });

    test("treats an explicit empty Ares smoke selection as a no-op", () => {
        let animationLookups = 0;
        let effectsAdded = 0;
        const plugin = new DamageSmokePlugin(
            { healthTrait: { health: 10 }, isDestroyed: false },
            { getAnimation: () => { animationLookups++; return undefined; } },
            {},
            {},
            { value: 1 },
            [],
        );
        plugin.onCreate({ addEffect: () => { effectsAdded++; } });
        plugin.update(0);

        expect(animationLookups).toBe(0);
        expect(effectsAdded).toBe(0);
    });

    test("resolves a parsed ParticleSystem image instead of hardcoding SGRYSMK1", () => {
        let animationName = "";
        let effectsAdded = 0;
        const plugin = new DamageSmokePlugin(
            {
                healthTrait: { health: 40 },
                isDestroyed: false,
                position: { worldPosition: new THREE.Vector3() },
                rules: { damageSmokeOffset: new THREE.Vector3() },
            },
            {
                hasObject: () => true,
                getAnimation: (name: string) => {
                    animationName = name;
                    return {
                        paletteType: "anim",
                        art: { getBool: () => false },
                    };
                },
            },
            { getPalette: () => ({}) },
            { findByObjectArt: () => ({}) },
            { value: 1 },
            [{
                id: "CustomSmokeSys",
                holdsWhat: "CustomSmoke",
                behavesLike: "Smoke",
                particleCap: 4,
                particle: { id: "CustomSmoke", image: "CUSTOMSMOKE", maxEC: 80, translucency: 30 },
            }],
        );
        plugin.onCreate({ addEffect: () => { effectsAdded++; } });
        plugin.update(0);

        expect(animationName).toBe("CUSTOMSMOKE");
        expect(effectsAdded).toBe(1);
    });

    test("keeps damage smoke active while the techno remains damaged", () => {
        const gameObject: any = {
            healthTrait: { health: 40 },
            isDestroyed: false,
            position: { worldPosition: new THREE.Vector3() },
            rules: { damageSmokeOffset: new THREE.Vector3() },
        };
        let smokeFx: any;
        let finishCalls = 0;
        const plugin = new DamageSmokePlugin(
            gameObject,
            {
                hasObject: () => true,
                getAnimation: () => ({
                    paletteType: "anim",
                    art: { getBool: () => false },
                }),
            },
            { getPalette: () => ({}) },
            { findByObjectArt: () => ({}) },
            { value: 1 },
            [{
                id: "PersistentSmokeSys",
                particle: { id: "PersistentSmoke", image: "PERSISTENTSMOKE" },
            }],
        );
        plugin.onCreate({
            addEffect: (effect: any) => {
                if (effect instanceof DamageSmokeFx) {
                    smokeFx = effect;
                    const finishAndRemove = effect.finishAndRemove.bind(effect);
                    effect.finishAndRemove = () => {
                        finishCalls++;
                        finishAndRemove();
                    };
                }
            },
        });

        plugin.update(0);
        plugin.update(80_001);
        expect(smokeFx).toBeDefined();
        expect(finishCalls).toBe(0);

        gameObject.healthTrait.health = 100;
        plugin.update(80_002);
        expect(finishCalls).toBe(1);
    });

    test("uses ParticleType Palette for authored smoke rendering", () => {
        let paletteName = "";
        let effectsAdded = 0;
        const plugin = new DamageSmokePlugin(
            {
                healthTrait: { health: 40 },
                isDestroyed: false,
                position: { worldPosition: new THREE.Vector3() },
                rules: { damageSmokeOffset: new THREE.Vector3() },
            },
            {
                hasObject: () => true,
                getAnimation: () => ({
                    paletteType: "anim",
                    customPaletteName: "animation.pal",
                    art: { getBool: () => false },
                }),
            },
            { getPalette: (_type: string, custom: string) => { paletteName = custom; return {}; } },
            { findByObjectArt: () => ({}) },
            { value: 1 },
            [{ id: "GasSmokeSys", particle: { id: "GasSmoke", image: "GASSMOKE", palette: "gas.pal" } }],
        );
        plugin.onCreate({ addEffect: () => { effectsAdded++; } });
        plugin.update(0);
        expect(paletteName).toBe("gas.pal");
        expect(effectsAdded).toBe(1);
    });

    test("keeps the retail smoke fallback for an unresolved flat particle ID", () => {
        let animationName = "";
        let effectsAdded = 0;
        const plugin = new DamageSmokePlugin(
            {
                healthTrait: { health: 40 },
                isDestroyed: false,
                position: { worldPosition: new THREE.Vector3() },
                rules: { damageSmokeOffset: new THREE.Vector3() },
            },
            {
                hasObject: () => true,
                getAnimation: (name: string) => {
                    animationName = name;
                    return {
                        paletteType: "anim",
                        art: { getBool: () => false },
                    };
                },
            },
            { getPalette: () => ({}) },
            { findByObjectArt: () => ({}) },
            { value: 1 },
            [{ id: "MissingSmokeSystem" }],
        );
        plugin.onCreate({ addEffect: () => { effectsAdded++; } });
        plugin.update(0);

        expect(animationName).toBe("SGRYSMK1");
        expect(effectsAdded).toBe(1);
    });

    test("spawns authored spark systems independently from smoke candidates", () => {
        let effectsAdded = 0;
        let sparkFx: any;
        const plugin = new DamageSmokePlugin(
            {
                healthTrait: { health: 40 },
                isDestroyed: false,
                position: { worldPosition: new THREE.Vector3() },
                rules: { damageSmokeOffset: new THREE.Vector3() },
            },
            { getAnimation: () => undefined },
            { getPalette: () => ({}) },
            { findByObjectArt: () => undefined },
            { value: 1 },
            [],
            0.5,
            [{
                id: "CustomSparkSys",
                holdsWhat: "CustomSpark",
                behavesLike: "Spark",
                particleCap: 6,
                sparkSpawnFrames: 2,
                spawnSparkPercentage: 0.2,
                particle: {
                    id: "CustomSpark",
                    maxEC: 500,
                    minZVelocity: 40,
                    colorList: [[255, 128, 0]],
                },
            }],
            true,
        );
        plugin.onCreate({ addEffect: (effect: any) => { effectsAdded++; sparkFx = effect; } });
        plugin.update(0);

        expect(effectsAdded).toBe(1);
        expect(sparkFx.options).toMatchObject({
            particleCount: 6,
            particleLifetimeSeconds: 500 / 15,
            spawnProbability: 0.2,
        });

        const firstSparkFx = sparkFx;
        plugin.update(1_000);
        expect(sparkFx).toBe(firstSparkFx);
        plugin.update(35_000);
        expect(sparkFx).not.toBe(firstSparkFx);
        expect(effectsAdded).toBe(2);
    });

    test("applies authored smoke spawn radius in the map plane and particle motion", () => {
        const originalConvertShpToCanvas = ImageUtils.convertShpToCanvas;
        (ImageUtils as any).convertShpToCanvas = () => ({});
        try {
            const fx = new DamageSmokeFx(
                {
                    position: { worldPosition: new THREE.Vector3(1, 2, 3) },
                    rules: { damageSmokeOffset: new THREE.Vector3() },
                },
                {
                    art: {
                        getBool: () => false,
                        getNumber: (_key: string, defaultValue = 0) => _key === "Rate" ? 60 : defaultValue,
                        getNumberArray: () => [],
                    },
                },
                { numImages: 2, width: 8, height: 8 } as any,
                {},
                { value: 1 },
                {
                    maxEC: 80,
                    spawnRadius: 2,
                    velocity: 9,
                    deacc: 0.02,
                },
            );

            installLegacyThreeGlobal();
            fx.create3DObject();
            const emitter = (fx as any).particleEmitter;
            const particleMaxAge = (fx as any).particleMaxAge;

            // SpawnRadius is in engine leptons; x/z are the map plane and y is altitude.
            expect(emitter.position._spread.toArray()).toEqual([2, 0, 2]);
            expect(emitter.velocity._value.toArray()).toEqual([0, 9, 0]);
            expect(emitter.acceleration._value.toArray()).toEqual([0, -0.02, 0]);
            expect(particleMaxAge).toBe(80 / 15);
            fx.dispose();
        }
        finally {
            (ImageUtils as any).convertShpToCanvas = originalConvertShpToCanvas;
            DamageSmokeFx.clearTextureCache();
        }
    });

    test("applies authored Smoke slowdown and winds down after SpawnCutoff", () => {
        const originalConvertShpToCanvas = ImageUtils.convertShpToCanvas;
        (ImageUtils as any).convertShpToCanvas = () => ({});
        try {
            const fx = new DamageSmokeFx(
                {
                    position: { worldPosition: new THREE.Vector3() },
                    rules: { damageSmokeOffset: new THREE.Vector3() },
                },
                {
                    art: {
                        getBool: () => false,
                        getNumber: (_key: string, defaultValue = 0) => _key === "Rate" ? 60 : defaultValue,
                        getNumberArray: () => [],
                    },
                },
                { numImages: 2, width: 8, height: 8 } as any,
                {},
                { value: 1 },
                {
                    spawnFrames: 10,
                    slowdown: 0.0025,
                    spawnCutoff: 13,
                    spawnTranslucencyCutoff: 10.01,
                },
            );

            installLegacyThreeGlobal();
            fx.create3DObject();
            const emitter = (fx as any).particleEmitter;
            const translucentEmitter = (fx as any).translucentParticleEmitter;
            const initialRate = emitter.activeMultiplier;

            fx.update(0);
            fx.update(1_000);
            expect(emitter.activeMultiplier).toBeLessThan(initialRate);
            expect(translucentEmitter).toBeDefined();
            expect(emitter.activeMultiplier).toBe(0);
            expect(translucentEmitter.activeMultiplier).toBeGreaterThan(0);
            expect(translucentEmitter.opacity._value).toEqual([0.25, 0.25, 0.25, 0.25]);

            // 1,215 simulated frames from startup exceed the MO Smoke cutoff
            // after its interval has lengthened from 10 to 13 frames.
            fx.update(82_000);
            expect(emitter.alive).toBe(false);
            expect(emitter.activeMultiplier).toBe(0);
            fx.dispose();
        }
        finally {
            (ImageUtils as any).convertShpToCanvas = originalConvertShpToCanvas;
            DamageSmokeFx.clearTextureCache();
        }
    });

    test("preserves legacy smoke spread when authored motion fields are omitted", () => {
        const originalConvertShpToCanvas = ImageUtils.convertShpToCanvas;
        (ImageUtils as any).convertShpToCanvas = () => ({});
        try {
            const fx = new DamageSmokeFx(
                {
                    position: { worldPosition: new THREE.Vector3() },
                    rules: { damageSmokeOffset: new THREE.Vector3() },
                },
                {
                    art: {
                        getBool: () => false,
                        getNumber: (_key: string, defaultValue = 0) => _key === "Rate" ? 60 : defaultValue,
                        getNumberArray: () => [],
                    },
                },
                { numImages: 2, width: 8, height: 8 } as any,
                {},
                { value: 1 },
            );

            installLegacyThreeGlobal();
            fx.create3DObject();
            const emitter = (fx as any).particleEmitter;

            expect(emitter.position._spread.toArray()).toEqual([0, 0, 0]);
            expect(emitter.velocity._spread.toArray()).toEqual([0.9, 0, 0.9]);
            fx.dispose();
        }
        finally {
            (ImageUtils as any).convertShpToCanvas = originalConvertShpToCanvas;
            DamageSmokeFx.clearTextureCache();
        }
    });
});
