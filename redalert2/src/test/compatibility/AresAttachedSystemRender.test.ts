import { describe, expect, test } from "bun:test";
import * as THREE from "three";

(globalThis as any).THREE = THREE;
(globalThis as any).window = globalThis;

const { AresAttachedSystemPlugin } = await import("@/engine/renderable/entity/plugin/AresAttachedSystemPlugin");
const { DamageSmokeFx } = await import("@/engine/renderable/fx/DamageSmokeFx");

describe("Ares AttachedSystem rendering", () => {
    test("uses authored particle image, palette, motion, and smoke cadence", () => {
        let palette = "";
        let added: any;
        const plugin = new AresAttachedSystemPlugin(
            { isDestroyed: false, state: 0, position: { worldPosition: new THREE.Vector3() } },
            {
                hasObject: () => true,
                getAnimation: () => ({ paletteType: "anim", customPaletteName: "anim.pal", art: { getBool: () => false } }),
            },
            { getPalette: (_type: string, name: string) => { palette = name; return {}; } },
            { findByObjectArt: () => ({}) },
            { value: 1 },
            {
                id: "AuthoredTrail",
                behavesLike: "Smoke",
                particleCap: 8,
                spawnRadius: 12,
                spawnFrames: 4,
                slowdown: 0.2,
                spawnCutoff: 8,
                spawnTranslucencyCutoff: 6,
                lifetime: 45,
                particle: { id: "Trail", image: "TRAIL", palette: "smoke.pal", maxEC: 30, velocity: 4 },
            },
        );
        plugin.onCreate({ addEffect: (effect: any) => { added = effect; } });
        plugin.update(0);
        expect(added).toBeInstanceOf(DamageSmokeFx);
        expect(palette).toBe("smoke.pal");
        expect((added as any).options).toMatchObject({
            particleCap: 8,
            maxEC: 30,
            spawnRadius: 12,
            spawnFrames: 4,
            slowdown: 0.2,
            spawnCutoff: 8,
            spawnTranslucencyCutoff: 6,
            systemLifetimeFrames: 45,
        });
    });
});
