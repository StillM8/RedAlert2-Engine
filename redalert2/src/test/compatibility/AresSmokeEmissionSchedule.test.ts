import { describe, expect, test } from "bun:test";
import { AresSmokeEmissionSchedule } from "@/extensions/ares/AresSmokeEmissionSchedule";

describe("Ares Smoke emission cadence", () => {
    test("defaults to one particle per logic frame and keeps emitting without a cutoff", () => {
        const schedule = new AresSmokeEmissionSchedule();

        expect(schedule.advance(15)).toMatchObject({
            emittedParticles: 15,
            activeFrames: 15,
            spawnRatePerSecond: 15,
            spawnIntervalFrames: 1,
            finished: false,
        });
        expect(schedule.isFinished).toBe(false);
    });

    test("lengthens the interval per frame and stops after the authored cutoff", () => {
        const schedule = new AresSmokeEmissionSchedule({
            spawnFrames: 10,
            slowdown: 0.0025,
            spawnCutoff: 13,
        });

        const first = schedule.advance(1200);
        expect(first.spawnIntervalFrames).toBeCloseTo(13, 8);
        expect(first.emittedParticles).toBeCloseTo(Math.log(13 / 10) / 0.0025, 8);
        expect(first.finished).toBe(false);

        const cutoff = schedule.advance(1);
        expect(cutoff.emittedParticles).toBe(0);
        expect(cutoff.activeFrames).toBe(0);
        expect(cutoff.spawnRatePerSecond).toBe(0);
        expect(cutoff.finished).toBe(true);
        expect(schedule.isFinished).toBe(true);
    });

    test("preserves emissions up to a cutoff during a long render stall", () => {
        const schedule = new AresSmokeEmissionSchedule({
            spawnFrames: 10,
            slowdown: 0.0025,
            spawnCutoff: 10.6,
        });

        const step = schedule.advance(2000);
        expect(step.spawnIntervalFrames).toBeCloseTo(10.6, 8);
        expect(step.activeFrames).toBeCloseTo(240, 8);
        expect(step.emittedParticles).toBeCloseTo(Math.log(10.6 / 10) / 0.0025, 8);
        expect(step.finished).toBe(true);
    });

    test("treats SpawnCutoff=0 as the documented unbounded default", () => {
        const schedule = new AresSmokeEmissionSchedule({
            spawnFrames: 10,
            slowdown: 0.0025,
            spawnCutoff: 0,
        });

        expect(schedule.advance(10_000).finished).toBe(false);
    });

    test("does not advance while simulation time is paused", () => {
        const schedule = new AresSmokeEmissionSchedule({ spawnFrames: 10, slowdown: 0.0025 });
        const before = schedule.advance(0);
        const after = schedule.advance(0);

        expect(after.spawnIntervalFrames).toBe(before.spawnIntervalFrames);
        expect(after.emittedParticles).toBe(0);
    });

    test("switches new puffs to the translucent phase after its interval threshold", () => {
        const schedule = new AresSmokeEmissionSchedule({
            spawnFrames: 10,
            slowdown: 0.0025,
            spawnTranslucencyCutoff: 10.01,
        });

        const crossing = schedule.advance(10);
        expect(crossing.normalFrames).toBeCloseTo(4, 8);
        expect(crossing.translucentFrames).toBeCloseTo(6, 8);
        expect(crossing.normalSpawnRatePerSecond).toBeGreaterThan(0);
        expect(crossing.translucentSpawnRatePerSecond).toBeGreaterThan(0);

        const afterCrossing = schedule.advance(1);
        expect(afterCrossing.normalFrames).toBe(0);
        expect(afterCrossing.translucentFrames).toBe(1);
        expect(afterCrossing.translucentSpawnRatePerSecond).toBeGreaterThan(0);
    });
});
