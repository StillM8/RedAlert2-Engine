import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { TextureUtils } from "@/engine/gfx/TextureUtils";

(globalThis as any).THREE = THREE;
(globalThis as any).window = globalThis;

describe("palette resource cache lifecycle", () => {
    test("disposes palette textures between repeated game loads", async () => {
        TextureUtils.clearCache();
        let disposed = 0;
        TextureUtils.cache.set(0x1234, {
            dispose: () => disposed++,
        } as any);

        try {
            const { GameLoader } = await import("@/gui/screen/game/GameLoader");
            GameLoader.prototype.clearStaticCaches.call({} as GameLoader);

            expect(disposed).toBe(1);
            expect(TextureUtils.cache.size).toBe(0);
        }
        finally {
            TextureUtils.clearCache();
        }
    });
});

describe("bounded speculative match resource warming", () => {
    test("large mod catalog stays lazy while ordinary desktop keeps warm-up", async () => {
        const { shouldWarmMatchTextures, MAX_EAGER_MATCH_ART_TYPES } = await import("@/gui/screen/game/GameLoader");
        expect(shouldWarmMatchTextures(false, 1191, 2458)).toBe(false);
        expect(shouldWarmMatchTextures(false, 250, 350)).toBe(true);
        expect(shouldWarmMatchTextures(false, 512, MAX_EAGER_MATCH_ART_TYPES - 512)).toBe(true);
        expect(shouldWarmMatchTextures(false, 512, MAX_EAGER_MATCH_ART_TYPES - 511)).toBe(false);
        expect(shouldWarmMatchTextures(true, 250, 350)).toBe(false);
    });

    test("no decoder pool means no speculative sound lookup", async () => {
        const { GameLoader } = await import("@/gui/screen/game/GameLoader");
        const prepareSounds = (GameLoader.prototype as any).prepareSounds;
        for (const workerHostApi of [undefined, { concurrency: 0 }]) {
            await prepareSounds.call({
                workerHostApi,
                sound: { soundSpecs: { getAll: () => { throw new Error("workerless load must not scan sound catalog"); } } },
            });
        }
    });

    test("a real decoder pool still schedules distinct raw ADPCM files", async () => {
        const { GameLoader } = await import("@/gui/screen/game/GameLoader");
        const tasks: Promise<void>[] = [];
        const raw = new Uint8Array([1, 2]);
        const decoded = new Uint8Array([3, 4]);
        const reencoded: Uint8Array[] = [];
        const lookups: string[] = [];
        const progress: number[] = [];
        const wavFile = { isRawImaAdpcm: () => true, getRawData: () => raw, setData: (data: Uint8Array) => reencoded.push(data) };
        await (GameLoader.prototype as any).prepareSounds.call({
            workerHostApi: {
                concurrency: 1,
                queueTask: (task: (worker: any) => Promise<void>) => tasks.push(task({ decodeWav: async (data: Uint8Array) => { expect(data).toBe(raw); return decoded; } })),
                waitForTasks: () => Promise.all(tasks),
            },
            sound: {
                soundSpecs: { getAll: () => [{ sounds: ["fixture-adpcm", "fixture-adpcm", "fixture-uncompressed"] }] },
                getWavFile: (name: string) => { lookups.push(name); return name === "fixture-adpcm" ? wavFile : { isRawImaAdpcm: () => false }; },
            },
        }, undefined, (percent: number) => progress.push(percent));
        expect(lookups).toEqual(["fixture-adpcm", "fixture-adpcm", "fixture-uncompressed"]);
        expect(reencoded).toEqual([decoded]);
        expect(progress).toEqual([100]);
    });
});
