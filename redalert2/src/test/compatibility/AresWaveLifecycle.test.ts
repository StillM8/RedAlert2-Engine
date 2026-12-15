import { describe, expect, test } from "bun:test";
import {
    ARES_LASER_WAVE_DECAY_PER_FRAME,
    ARES_LASER_WAVE_END_ENERGY,
    ARES_LASER_WAVE_INITIAL_ENERGY,
    ARES_WAVE_INITIAL_ENERGY,
    ARES_WAVE_KEEPALIVE_END_ENERGY,
    advanceAresWave,
    aresWaveInitialEnergy,
    aresWaveLifetimeFrames,
    createAresWaveState,
    isAresWaveKeptAlive,
    resolveAresWaveKind,
} from "@/extensions/ares/AresWaveLifecycle";

/**
 * The native lifecycle of an Ares weapon wave.
 *
 * A wave is not a projectile: it lives on an energy counter. A laser wave
 * loses six points a frame and is finished below 32, every other wave loses
 * one point a frame and is finished when it runs out. A travelling wave can
 * also be kept alive while the owner keeps shooting at the same target.
 */

describe("Ares wave kind", () => {
    test("classifies the weapon's wave kind", () => {
        expect(resolveAresWaveKind({ isSonic: true })).toBe("sonic");
        expect(resolveAresWaveKind({ isMagBeam: true })).toBe("magnetron");
        expect(resolveAresWaveKind({ aresWeaponVisuals: { waveIsLaser: true } })).toBe("laser");
        expect(resolveAresWaveKind({ aresWeaponVisuals: { waveIsBigLaser: true } })).toBe("bigLaser");
    });

    test("a magnetron beam wins over the sonic flag", () => {
        expect(resolveAresWaveKind({ isMagBeam: true, isSonic: true })).toBe("magnetron");
    });

    test("a weapon with no wave flag is a sonic wave", () => {
        expect(resolveAresWaveKind({})).toBe("sonic");
    });
});

describe("Ares wave energy", () => {
    test("a laser wave starts with the laser energy and the rest with the wave energy", () => {
        expect(aresWaveInitialEnergy("laser")).toBe(ARES_LASER_WAVE_INITIAL_ENERGY);
        expect(aresWaveInitialEnergy("bigLaser")).toBe(ARES_LASER_WAVE_INITIAL_ENERGY);
        expect(aresWaveInitialEnergy("sonic")).toBe(ARES_WAVE_INITIAL_ENERGY);
        expect(aresWaveInitialEnergy("magnetron")).toBe(ARES_WAVE_INITIAL_ENERGY);
    });
});

describe("Ares wave countdown", () => {
    test("a laser wave loses six points a frame and finishes below 32", () => {
        let state = createAresWaveState("laser");
        expect(state.energy).toBe(ARES_LASER_WAVE_INITIAL_ENERGY);
        state = advanceAresWave(state);
        expect(state.energy).toBe(ARES_LASER_WAVE_INITIAL_ENERGY - ARES_LASER_WAVE_DECAY_PER_FRAME);
        expect(state.finished).toBe(false);

        let frames = 1;
        while (!state.finished && frames < 100) {
            state = advanceAresWave(state);
            frames++;
        }
        expect(state.finished).toBe(true);
        expect(state.energy).toBeLessThan(ARES_LASER_WAVE_END_ENERGY);
        expect(frames).toBe(aresWaveLifetimeFrames("laser"));
    });

    test("a laser wave lives for only a handful of frames", () => {
        expect(aresWaveLifetimeFrames("laser")).toBe(5);
        expect(aresWaveLifetimeFrames("bigLaser")).toBe(5);
    });

    test("a sonic wave loses one point a frame and finishes when it runs out", () => {
        let state = createAresWaveState("sonic");
        let frames = 0;
        while (!state.finished && frames < 100) {
            state = advanceAresWave(state);
            frames++;
        }
        expect(state.finished).toBe(true);
        expect(state.energy).toBe(-1);
        expect(frames).toBe(aresWaveLifetimeFrames("sonic"));
    });

    test("the age counter follows the frames", () => {
        let state = createAresWaveState("sonic");
        state = advanceAresWave(state);
        state = advanceAresWave(state);
        expect(state.ageFrames).toBe(2);
    });

    test("a wave that is finished stays finished", () => {
        let state = createAresWaveState("sonic");
        while (!state.finished) {
            state = advanceAresWave(state);
        }
        const after = advanceAresWave(state);
        expect(after.finished).toBe(true);
        expect(after.energy).toBeLessThan(state.energy);
    });
});

describe("Ares wave keep-alive", () => {
    const state = { kind: "sonic" as const, energy: 30, ageFrames: 0, travelling: true, finished: false };

    test("a wave is kept alive while the owner shoots the same target in range", () => {
        expect(isAresWaveKeptAlive(state, {
            hasTarget: true,
            ownerTargetsSame: true,
            distance: 100,
            range: 200,
        })).toBe(true);
    });

    test("a wave is not kept alive without a target", () => {
        expect(isAresWaveKeptAlive(state, {
            hasTarget: false,
            ownerTargetsSame: true,
            distance: 100,
            range: 200,
        })).toBe(false);
    });

    test("a wave is not kept alive when the owner switched targets", () => {
        expect(isAresWaveKeptAlive(state, {
            hasTarget: true,
            ownerTargetsSame: false,
            distance: 100,
            range: 200,
        })).toBe(false);
    });

    test("a wave out of range is not kept alive", () => {
        expect(isAresWaveKeptAlive(state, {
            hasTarget: true,
            ownerTargetsSame: true,
            distance: 300,
            range: 200,
        })).toBe(false);
    });

    test("a non-magnetron wave compares against the diagonal distance", () => {
        // Antares keeps the wave when range >= distance / sqrt(2), so a range
        // of 100 still covers a distance of 141.
        expect(isAresWaveKeptAlive(state, {
            hasTarget: true,
            ownerTargetsSame: true,
            distance: 141,
            range: 100,
        })).toBe(true);
        expect(isAresWaveKeptAlive(state, {
            hasTarget: true,
            ownerTargetsSame: true,
            distance: 142,
            range: 100,
        })).toBe(false);
    });

    test("a magnetron wave compares against the straight distance", () => {
        expect(isAresWaveKeptAlive(state, {
            hasTarget: true,
            ownerTargetsSame: true,
            distance: 150,
            range: 150,
            isMagnetron: true,
        })).toBe(true);
        expect(isAresWaveKeptAlive(state, {
            hasTarget: true,
            ownerTargetsSame: true,
            distance: 151,
            range: 150,
            isMagnetron: true,
        })).toBe(false);
    });

    test("a wave whose energy has reached the end is not kept alive", () => {
        const spent = { ...state, energy: ARES_WAVE_KEEPALIVE_END_ENERGY };
        expect(isAresWaveKeptAlive(spent, {
            hasTarget: true,
            ownerTargetsSame: true,
            distance: 100,
            range: 200,
        })).toBe(false);
    });
});
