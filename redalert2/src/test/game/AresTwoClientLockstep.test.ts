import { describe, expect, test } from "bun:test";
import { EmpTrait } from "@/game/gameobject/trait/EmpTrait";
import { TemporalTrait } from "@/game/gameobject/trait/TemporalTrait";
import {
    createQualifiedWorld,
    stepQualifiedWorld,
    scriptedInputs,
    type QualifiedWorld,
} from "@/test/helpers/DeterministicRestoreHarness";

/**
 * The lockstep certification of two clients playing the same match.
 *
 * The project runs lockstep multiplayer: the clients run the same
 * simulation from the same inputs and must agree on the state at every
 * tick. A subsystem that changes the simulation but is not part of the
 * canonical fingerprint lets two clients drift apart without anybody
 * noticing, and the match diverges.
 *
 * These tests run two worlds with the same seed and the same inputs, and
 * require them to agree at every tick. Then they introduce the smallest
 * divergence a subsystem could have and require the clients to notice.
 */

/** Run the world for a number of ticks with the scripted inputs. */
function advance(world: QualifiedWorld, ticks: number, seed = 7701): void {
    const inputs = scriptedInputs(seed, ticks, 9);
    for (let tick = 1; tick <= ticks; tick++) {
        const input = inputs.find((candidate) => candidate.tick === tick);
        stepQualifiedWorld(world, tick, new Map(), () => input);
    }
}

describe("Ares two-client lockstep", () => {
    test("two clients with the same seed agree at every tick", () => {
        const first = createQualifiedWorld({ seed: 7702 });
        const second = createQualifiedWorld({ seed: 7702 });

        for (let tick = 1; tick <= 40; tick++) {
            advance(first, 1, 7702 + tick);
            advance(second, 1, 7702 + tick);
            expect(first.game.getHash()).toBe(second.game.getHash());
        }
    });

    test("two clients that see the same Ares state agree after many ticks", () => {
        const first = createQualifiedWorld({ seed: 7703 });
        const second = createQualifiedWorld({ seed: 7703 });

        // Both clients hold the same Ares state.
        for (const world of [first, second]) {
            world.players[0].tiberiumStorage = 120;
            world.players[1].aresFirestormActive = true;
        }

        advance(first, 60, 7703);
        advance(second, 60, 7703);

        expect(first.game.getHash()).toBe(second.game.getHash());
    });

    test("two clients that disagree about the stored tiberium drift apart", () => {
        const first = createQualifiedWorld({ seed: 7704 });
        const second = createQualifiedWorld({ seed: 7704 });

        first.players[0].tiberiumStorage = 120;
        second.players[0].tiberiumStorage = 0;

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("two clients that disagree about the Firestorm wall drift apart", () => {
        const first = createQualifiedWorld({ seed: 7705 });
        const second = createQualifiedWorld({ seed: 7705 });

        first.players[0].aresFirestormActive = true;
        second.players[0].aresFirestormActive = false;

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("two clients that disagree about the EMP drift apart", () => {
        const first = createQualifiedWorld({ seed: 7708 });
        const second = createQualifiedWorld({ seed: 7708 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
        const empTrait = new EmpTrait(object);
        const counterpartEmpTrait = new EmpTrait(counterpart);
        object.traits.add(empTrait);
        counterpart.traits.add(counterpartEmpTrait);
        empTrait.remainingFrames = 45;
        counterpartEmpTrait.remainingFrames = 0;

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("two clients that disagree about the EMP's paralysis drift apart", () => {
        const first = createQualifiedWorld({ seed: 7709 });
        const second = createQualifiedWorld({ seed: 7709 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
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

    test("two clients that disagree about the temporal state drift apart", () => {
        const first = createQualifiedWorld({ seed: 7711 });
        const second = createQualifiedWorld({ seed: 7711 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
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

    test("two clients that agree about the Ares state stay together", () => {
        const first = createQualifiedWorld({ seed: 7710 });
        const second = createQualifiedWorld({ seed: 7710 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
        for (const [target, state] of [[object, true], [counterpart, true]] as const) {
            const empTrait = new EmpTrait(target);
            target.traits.add(empTrait);
            empTrait.remainingFrames = 45;
            empTrait.stateApplied = state;
        }

        expect(first.game.getHash()).toBe(second.game.getHash());

        advance(first, 30, 7710);
        advance(second, 30, 7710);

        expect(first.game.getHash()).toBe(second.game.getHash());
    });

    test("a divergence does not heal itself over the following ticks", () => {
        const first = createQualifiedWorld({ seed: 7706 });
        const second = createQualifiedWorld({ seed: 7706 });

        first.players[0].tiberiumStorage = 90;
        second.players[0].tiberiumStorage = 0;
        expect(first.game.getHash()).not.toBe(second.game.getHash());

        advance(first, 30, 7706);
        advance(second, 30, 7706);

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("the same seed with different inputs produces different states", () => {
        const first = createQualifiedWorld({ seed: 7707 });
        const second = createQualifiedWorld({ seed: 7707 });

        // The same seed but a different tick budget produces different
        // states, which is what makes a divergence detectable at all.
        advance(first, 10, 7707);
        advance(second, 20, 7707);

        expect(first.game.currentTick).not.toBe(second.game.currentTick);
        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });
});
