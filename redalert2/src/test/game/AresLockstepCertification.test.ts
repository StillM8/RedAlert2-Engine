import { describe, expect, test } from "bun:test";
import {
    createQualifiedWorld,
    stepQualifiedWorld,
    scriptedInputs,
    type QualifiedWorld,
} from "@/test/helpers/DeterministicRestoreHarness";
import { AresAttachEffectTrait } from "@/game/gameobject/trait/AresAttachEffectTrait";
import { Projectile } from "@/game/gameobject/Projectile";
import { EmpTrait } from "@/game/gameobject/trait/EmpTrait";
import { TemporalTrait } from "@/game/gameobject/trait/TemporalTrait";


/**
 * The lockstep certification of the Ares subsystems.
 *
 * The project runs lockstep multiplayer, so every Ares subsystem that can
 * change the simulation has to be part of the canonical fingerprint. A
 * subsystem that is not hashed lets two clients that disagree about it
 * continue together, and the match diverges without anybody noticing.
 *
 * Each test here constructs the smallest divergence a subsystem could have
 * and requires the top-level hash to catch it. A test that cannot construct
 * its divergence is a subsystem that is not reachable from the world, and
 * that is worth knowing too.
 */

/** Run the world for a number of ticks with the scripted inputs. */
function advance(world: QualifiedWorld, ticks: number): void {
    const inputs = scriptedInputs(4242, ticks, 11);
    for (let tick = 1; tick <= ticks; tick++) {
        const input = inputs.find((candidate) => candidate.tick === tick);
        stepQualifiedWorld(world, tick, new Map(), () => input);
    }
}

describe("Ares lockstep certification", () => {
    test("the attach-effect subsystem is part of the fingerprint", () => {
        const first = createQualifiedWorld({ seed: 5150 });
        const second = createQualifiedWorld({ seed: 5150 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
        // The same object, but only one of them carries the effect. The real
        // trait is used, because a stub would not be hashed at all and the
        // test would pass for the wrong reason.
        object.traits.add(new AresAttachEffectTrait({
            gameObject: object,
            instances: [{
                effectId: "CertEffect",
                remainingFrames: 30,
                discardOnEntry: false,
            }],
        }));
        counterpart.traits.add(new AresAttachEffectTrait({
            gameObject: counterpart,
            instances: [],
        }));

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("the automatic phase of an attach effect is part of the fingerprint", () => {
        const first = createQualifiedWorld({ seed: 5156 });
        const second = createQualifiedWorld({ seed: 5156 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
        // Both carry the same effect, but only one of them is in the
        // automatic phase. The phase decides whether the effect is renewed,
        // so two clients that disagree about it diverge.
        // The two traits carry the same instances, so the phase is the only
        // thing that differs between them.
        const definition = {
            duration: 60, speedMultiplier: 1, armorMultiplier: 1, firepowerMultiplier: 1,
            rofMultiplier: 1, cloakable: false, forceDecloak: false, discardOnEntry: false,
            penetratesIronCurtain: false, delay: 0, initialDelay: 0, cumulative: false,
        };
        object.traits.add(new AresAttachEffectTrait({
            gameObject: object,
            instances: [{ effectId: "CertAuto", remainingFrames: 45, discardOnEntry: false }],
            automaticEffect: { effectId: "CertAuto", definition },
        }));
        counterpart.traits.add(new AresAttachEffectTrait({
            gameObject: counterpart,
            instances: [{ effectId: "CertAuto", remainingFrames: 45, discardOnEntry: false }],
            automaticEffect: { effectId: "CertAuto", definition },
        }));
        // The second trait's automatic effect is not in its automatic phase,
        // because the automatic instance was never applied.
        (counterpart.traits.getAll().at(-1) as any).automaticPhase = "inactive";

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("the Ares particle runtimes are part of the fingerprint", () => {
        const first = createQualifiedWorld({ seed: 5151 });
        const second = createQualifiedWorld({ seed: 5151 });

        const particleType = {
            id: "CertGas",
            behavesLike: "Gas",
            maxEC: 8,
            damage: 3,
            damageRange: 1,
            warhead: "CertGasWH",
        };
        (first.game as any).aresParticleRuntime.types.set?.("certgas", particleType);
        const id = (first.game as any).aresParticleRuntime.spawn(particleType, { position: [4, 5, 6] });
        (first.game as any).aresParticleDamageRuntime.attach(id, {
            pulseEveryFrames: 4,
            nextPulseFrame: 12,
            warheadName: "CertGasWH",
        });

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("the stored tiberium is part of the player fingerprint", () => {
        const first = createQualifiedWorld({ seed: 5152 });
        const second = createQualifiedWorld({ seed: 5152 });

        first.players[0].tiberiumStorage = 250;
        second.players[0].tiberiumStorage = 0;

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("the Firestorm wall state is part of the player fingerprint", () => {
        const first = createQualifiedWorld({ seed: 5153 });
        const second = createQualifiedWorld({ seed: 5153 });

        first.players[0].aresFirestormActive = true;
        second.players[0].aresFirestormActive = false;

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("a divergence in the Ares state does not heal itself over time", () => {
        const first = createQualifiedWorld({ seed: 5154 });
        const second = createQualifiedWorld({ seed: 5154 });

        first.players[0].tiberiumStorage = 100;
        second.players[0].tiberiumStorage = 0;
        expect(first.game.getHash()).not.toBe(second.game.getHash());

        advance(first, 30);
        advance(second, 30);

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("the EMP's remaining time is part of the fingerprint", () => {
        const first = createQualifiedWorld({ seed: 5170 });
        const second = createQualifiedWorld({ seed: 5170 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
        // The same object, but only one of them is under an EMP. The real
        // trait is used, because a stub would not be hashed at all and the
        // test would pass for the wrong reason.
        const empTrait = new EmpTrait(object);
        const counterpartEmpTrait = new EmpTrait(counterpart);
        object.traits.add(empTrait);
        counterpart.traits.add(counterpartEmpTrait);
        empTrait.remainingFrames = 45;
        counterpartEmpTrait.remainingFrames = 0;

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("the EMP's paralysis is part of the fingerprint", () => {
        const first = createQualifiedWorld({ seed: 5171 });
        const second = createQualifiedWorld({ seed: 5171 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
        // The same EMP, but only one of them has the paralysis applied.
        const empTrait = new EmpTrait(object);
        const counterpartEmpTrait = new EmpTrait(counterpart);
        object.traits.add(empTrait);
        counterpart.traits.add(counterpartEmpTrait);
        empTrait.remainingFrames = 45;
        empTrait.stateApplied = true;
        counterpartEmpTrait.remainingFrames = 45;
        counterpartEmpTrait.stateApplied = false;

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("the Ares wave's state is part of the fingerprint", () => {
        const first = createQualifiedWorld({ seed: 5172 });
        const second = createQualifiedWorld({ seed: 5172 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
        // The same projectile, but only one of them has a wave in flight.
        const projectile = Object.create(Projectile.prototype) as any;
        projectile.traits = { getAll: () => [] };
        projectile.position = { worldPosition: { x: 0, y: 0, z: 0 } };
        projectile.owner = { name: "Player 1", playerListIndex: 0 };
        projectile.id = object.id;
        projectile.waveState = { kind: "sonic", energy: 17, ageFrames: 4, travelling: true, finished: false };

        const counterpartProjectile = Object.create(Projectile.prototype) as any;
        counterpartProjectile.traits = { getAll: () => [] };
        counterpartProjectile.position = { worldPosition: { x: 0, y: 0, z: 0 } };
        counterpartProjectile.owner = { name: "Player 1", playerListIndex: 0 };
        counterpartProjectile.id = counterpart.id;
        counterpartProjectile.waveState = { kind: "sonic", energy: 17, ageFrames: 4, travelling: true, finished: false };

        // The projectile is not in the world's object list, so the wave's
        // contribution is compared on its own: the fingerprint has to change
        // when the wave's energy changes, and two waves in the same state
        // have to agree.
        const before = projectile.getHash();
        expect(counterpartProjectile.getHash()).toBe(before);
        projectile.waveState.energy = 3;
        expect(projectile.getHash()).not.toBe(before);
    });

    test("the temporal state is part of the fingerprint", () => {
        const first = createQualifiedWorld({ seed: 5173 });
        const second = createQualifiedWorld({ seed: 5173 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
        // The same object, but only one of them holds a temporal victim.
        const trait = new TemporalTrait(object);
        const counterpartTrait = new TemporalTrait(counterpart);
        object.traits.add(trait);
        counterpart.traits.add(counterpartTrait);
        trait.restoreState({
            version: 1,
            targetId: 77,
            weaponName: null,
            weaponType: null,
            attackerIds: [],
            eraseTicks: 12,
        });

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("two worlds with the same Ares state still agree", () => {
        const first = createQualifiedWorld({ seed: 5155 });
        const second = createQualifiedWorld({ seed: 5155 });

        first.players[0].tiberiumStorage = 100;
        second.players[0].tiberiumStorage = 100;
        expect(first.game.getHash()).toBe(second.game.getHash());

        advance(first, 30);
        advance(second, 30);

        expect(first.game.getHash()).toBe(second.game.getHash());
    });
});
