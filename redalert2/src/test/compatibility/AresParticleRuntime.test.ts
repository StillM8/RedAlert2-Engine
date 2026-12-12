import { describe, expect, test } from "bun:test";
import { AresParticleRuntime, AresParticleDamageRuntime, applyAresParticleDamagePulse } from "@/extensions/ares/AresParticleRuntime";

describe("Ares particle runtime", () => {
    test("materializes gas and smoke NextParticle successors with inherited kinematics", () => {
        const successor = { id: "Gas2", behavesLike: "Gas", maxEC: 100 };
        const gas = { id: "Gas1", behavesLike: "Gas", maxEC: 1, nextParticle: "Gas2" };
        const smoke = { id: "Smoke1", behavesLike: "Smoke", maxEC: 1, nextParticle: "Gas2" };
        const runtime = new AresParticleRuntime(new Map([["gas2", successor]]));
        const gasId = runtime.spawn(gas, { position: [1, 2, 3], velocity: [4, 5, 6] });
        const gasStep = runtime.advance();
        expect(gasStep.expired).toEqual([gasId]);
        expect(gasStep.emitted).toHaveLength(1);
        expect(gasStep.emitted[0]).toMatchObject({ predecessorId: gasId, successorId: expect.any(Number), position: [1, 2, 3], velocity: [4, 5, 6] });
        const smokeId = runtime.spawn(smoke);
        const smokeStep = runtime.advance();
        expect(smokeStep.expired).toContain(smokeId);
        expect(smokeStep.emitted.filter(e => e.predecessorId === smokeId)).toHaveLength(2);
    });
    test("hashes particle state so lockstep clients detect a divergence", () => {
        const gas = { id: "Gas1", behavesLike: "Gas", maxEC: 10 };
        const types = new Map([["gas1", gas]]);

        const first = new AresParticleRuntime(types);
        const second = new AresParticleRuntime(types);
        first.spawn(gas, { position: [1, 2, 3] });
        second.spawn(gas, { position: [1, 2, 3] });

        // Two clients that agree on the particle state agree on the hash.
        expect(first.getHash()).toBe(second.getHash());

        // A client that has run one more tick than the other does not.
        first.advance();
        expect(first.getHash()).not.toBe(second.getHash());

        // And a client that spawned a different particle does not either.
        const third = new AresParticleRuntime(types);
        third.spawn(gas, { position: [9, 9, 9] });
        expect(third.getHash()).not.toBe(second.getHash());
    });

    test("hashes the damage cloud schedule that decides when damage lands", () => {
        const gas = { id: "Gas1", behavesLike: "Gas", maxEC: 10 };
        const types = new Map([["gas1", gas]]);

        const firstRuntime = new AresParticleRuntime(types);
        const first = new AresParticleDamageRuntime(firstRuntime);
        const id = firstRuntime.spawn(gas);
        first.attach(id, { pulseEveryFrames: 5, nextPulseFrame: 20, warheadName: "GasWH" });

        const secondRuntime = new AresParticleRuntime(types);
        const second = new AresParticleDamageRuntime(secondRuntime);
        const otherId = secondRuntime.spawn(gas);
        second.attach(otherId, { pulseEveryFrames: 5, nextPulseFrame: 25, warheadName: "GasWH" });

        expect(first.getHash()).not.toBe(second.getHash());

        // A cloud that is not scheduled at all differs too.
        const thirdRuntime = new AresParticleRuntime(types);
        const third = new AresParticleDamageRuntime(thirdRuntime);
        expect(first.getHash()).not.toBe(third.getHash());
    });

    test("does not emit successors for spark", () => {
        const spark = { id: "Spark", behavesLike: "Spark", maxEC: 1, nextParticle: "Other" };
        const runtime = new AresParticleRuntime(new Map([["other", { id: "Other", behavesLike: "Spark" }]]));
        runtime.spawn(spark);
        expect(runtime.advance().emitted).toEqual([]);
        expect(runtime.size).toBe(0);
    });
});

import { resolveAresParticleDamage } from "@/extensions/ares/AresParticleRuntime";

describe("Ares particle damage pulse", () => {
    test("uses DamageRange as an inclusive map-space radius", () => {
        const targets = [{ target: "near", distance: 2 }, { target: "edge", distance: 2.5 }, { target: "far", distance: 2.51 }];
        expect(resolveAresParticleDamage({ damage: 10, damageRange: 2.5 }, targets).map(x => x.target)).toEqual(["near", "edge"]);
        expect(resolveAresParticleDamage({ damage: 0, damageRange: 10 }, targets)).toEqual([]);
    });
});

describe("Ares particle runtime persistence", () => {
    test("round-trips active lifecycle state and rejects unknown types transactionally", () => {
        const gas = { id: "Gas", behavesLike: "Gas", maxEC: 100 };
        const types = new Map([["gas", gas]]);
        const runtime = new AresParticleRuntime(types);
        runtime.spawn(gas, { position: [1, 2, 3] });
        runtime.advance();
        const snapshot = runtime.serialize();
        const restored = new AresParticleRuntime(types);
        restored.restore(snapshot);
        expect(restored.snapshot()).toEqual(runtime.snapshot());
        expect(() => restored.restore({ ...snapshot, particles: [{ ...snapshot.particles[0], typeId: "Missing" }] })).toThrow();
        expect(restored.snapshot()).toEqual(runtime.snapshot());
    });
});

describe("Ares particle successor damage", () => {
    test("carries a damage cloud across an authored gas successor", () => {
        const successor = { id: "Gas2", behavesLike: "Gas", maxEC: 10, damage: 7, damageRange: 2, warhead: "WH" } as any;
        const gas = { id: "Gas1", behavesLike: "Gas", maxEC: 1, damage: 7, damageRange: 2, warhead: "WH", nextParticle: "Gas2" } as any;
        const particles = new AresParticleRuntime(new Map([["gas2", successor]]));
        const id = particles.spawn(gas); const damage = new AresParticleDamageRuntime(particles);
        damage.attach(id, { pulseEveryFrames: 1 }); let calls = 0;
        const world = { currentFrame: 0, targetsForParticle: () => [{ target: {}, distance: 1 }], resolveWarhead: () => ({ computeDamage: (n: number) => n, inflictDamage: () => { calls++; return true; } }) };
        damage.tick(world); world.currentFrame = 1; damage.tick(world);
        expect(calls).toBe(2);
    });
});

describe("Ares particle damage application", () => {
    test("routes selected targets through Warhead compute and inflict APIs", () => {
        const calls: unknown[][] = [];
        const warhead = {
            computeDamage: (amount: number, target: any) => amount + target.modifier,
            inflictDamage: (amount: number, target: any) => { calls.push([amount, target]); return false; },
        };
        const targets = [
            { target: { id: "near", modifier: 2 }, distance: 1 },
            { target: { id: "blocked", modifier: 3 }, distance: 1, canDamage: false },
            { target: { id: "far", modifier: 4 }, distance: 4 },
        ];
        const applied = applyAresParticleDamagePulse({ damage: 10, damageRange: 2 }, targets, warhead, {});
        expect(applied).toEqual([{ target: targets[0].target, amount: 12 }]);
        expect(calls).toEqual([[12, targets[0].target]]);
    });
});

describe("Ares particle damage runtime", () => {
    test("keeps damage clouds on every multi-successor emission", () => {
        const smoke = { id: "Smoke", behavesLike: "Smoke", maxEC: 1, damage: 5, damageRange: 1, warhead: "GasWH", nextParticle: "Gas" };
        const gas = { id: "Gas", behavesLike: "Gas", maxEC: 10, damage: 5, damageRange: 1, warhead: "GasWH" };
        const particles = new AresParticleRuntime(new Map([["gas", gas]]));
        const id = particles.spawn(smoke);
        const runtime = new AresParticleDamageRuntime(particles);
        runtime.attach(id, { pulseEveryFrames: 1, nextPulseFrame: 1 });
        let frame = 0; let calls = 0;
        const world = { get currentFrame() { return frame; }, targetsForParticle: () => [{ target: {}, distance: 0 }], resolveWarhead: () => ({ computeDamage: (n: number) => n, inflictDamage: () => { calls++; return true; } }) };
        runtime.tick(world);
        expect(calls).toBe(0);
        frame++;
        runtime.tick(world);
        expect(calls).toBe(2);
    });
    test("schedules repeated pulses and removes clouds when lifecycle expires", () => {
        const gas = { id: "Gas", behavesLike: "Gas", maxEC: 3, damage: 10, damageRange: 2, warhead: "GasWH" };
        const particles = new AresParticleRuntime(new Map([["gas", gas]]));
        const id = particles.spawn(gas);
        const runtime = new AresParticleDamageRuntime(particles);
        runtime.attach(id, { pulseEveryFrames: 1 });
        let frame = 0; let calls = 0;
        const world = { get currentFrame() { return frame; }, targetsForParticle: () => [{ target: { id: "victim" }, distance: 1 }], resolveWarhead: () => ({ computeDamage: (n: number) => n, inflictDamage: () => { calls++; return false; } }) };
        runtime.tick(world); frame++; runtime.tick(world); frame++; runtime.tick(world);
        expect(calls).toBe(2);
    });
});
