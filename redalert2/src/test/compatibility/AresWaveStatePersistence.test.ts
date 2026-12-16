import { describe, expect, test } from "bun:test";
import { createAresWaveState, advanceAresWave } from "@/extensions/ares/AresWaveLifecycle";
import { Projectile } from "@/game/gameobject/Projectile";

/**
 * The Ares wave's own state.
 *
 * The wave's remaining energy and its age decide how it behaves, so they are
 * part of the projectile's canonical state: a save taken mid-wave restores
 * the wave where it was, and the lockstep fingerprint records the
 * difference between two peers that disagree about them.
 */
describe("the Ares wave's state", () => {
    /** A projectile with a wave. */
    function projectileWithWave(kind: "sonic" | "laser" | "bigLaser" | "magnetron" = "sonic"): any {
        const projectile = Object.create(Projectile.prototype) as any;
        projectile.waveState = createAresWaveState(kind);
        projectile.traits = { getAll: () => [] };
        projectile.position = { worldPosition: { x: 0, y: 0, z: 0 } };
        projectile.owner = { name: "Player 1", playerListIndex: 0 };
        projectile.id = 1;
        return projectile;
    }

    test("a wave that has not begun carries no state", () => {
        const projectile = Object.create(Projectile.prototype) as any;
        expect(projectile.captureAresWaveState()).toBeUndefined();
    });

    test("the wave's state is captured", () => {
        const projectile = projectileWithWave();
        const state = projectile.captureAresWaveState();
        expect(state).toBeDefined();
        expect(state!.kind).toBe("sonic");
        expect(Number.isFinite(state!.energy)).toBe(true);
        expect(Number.isSafeInteger(state!.ageFrames)).toBe(true);
    });

    test("the captured state is a copy, so it cannot be changed from outside", () => {
        const projectile = projectileWithWave();
        const state = projectile.captureAresWaveState();
        state!.energy = -1;
        expect(projectile.captureAresWaveState()!.energy).not.toBe(-1);
    });

    test("the wave's state is restored", () => {
        const projectile = projectileWithWave();
        const state = projectile.captureAresWaveState()!;
        state.energy = 12;
        state.ageFrames = 7;
        state.travelling = false;

        const other = projectileWithWave();
        expect(other.restoreAresWaveState(state)).toBe(true);
        const restored = other.captureAresWaveState()!;
        expect(restored.energy).toBe(12);
        expect(restored.ageFrames).toBe(7);
        expect(restored.travelling).toBe(false);
    });

    test("a state that is not valid is refused", () => {
        const projectile = projectileWithWave();
        expect(projectile.restoreAresWaveState(undefined)).toBe(false);
        expect(projectile.restoreAresWaveState({})).toBe(false);
        expect(projectile.restoreAresWaveState({ kind: "sonic" })).toBe(false);
        expect(projectile.restoreAresWaveState({
            kind: "sonic",
            energy: "x",
            ageFrames: 1,
            travelling: true,
            finished: false,
        })).toBe(false);
    });

    test("two waves with different states hash differently", () => {
        const first = projectileWithWave();
        const second = projectileWithWave();
        const state = first.captureAresWaveState()!;
        state.energy = 3;
        state.ageFrames = 2;
        second.restoreAresWaveState(state);

        expect(first.getHash()).not.toBe(second.getHash());
    });

    test("two waves with the same state hash the same", () => {
        const first = projectileWithWave();
        const second = projectileWithWave();
        expect(first.getHash()).toBe(second.getHash());
    });

    test("the wave's age changes the hash", () => {
        const projectile = projectileWithWave();
        const before = projectile.getHash();
        projectile.waveState = advanceAresWave(projectile.waveState);
        expect(projectile.getHash()).not.toBe(before);
    });
});
