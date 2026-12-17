import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createQualifiedWorld } from "@/test/helpers/DeterministicRestoreHarness";
import { BerserkTrait } from "@/game/gameobject/trait/BerserkTrait";
import { CloakableTrait } from "@/game/gameobject/trait/CloakableTrait";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";

/**
 * The Ares and retail traits' contribution to the lockstep fingerprint.
 *
 * The project runs lockstep multiplayer, so every trait whose state changes
 * the simulation has to be part of the canonical fingerprint. A trait that
 * holds mutable tick state and does not hash it lets two clients that
 * disagree about it continue together, and the match diverges.
 */
describe("the trait state certification", () => {
    test("the berserk timers are part of the fingerprint", () => {
        const first = createQualifiedWorld({ seed: 5180 });
        const second = createQualifiedWorld({ seed: 5180 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
        const trait = new BerserkTrait(object);
        const counterpartTrait = new BerserkTrait(counterpart);
        object.traits.add(trait);
        counterpart.traits.add(counterpartTrait);

        trait.refresh(120, first.game);
        expect(trait.isActive()).toBe(true);

        // The two worlds disagree about the berserk.
        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("the cloak state is part of the fingerprint", () => {
        const first = createQualifiedWorld({ seed: 5181 });
        const second = createQualifiedWorld({ seed: 5181 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
        const trait = new CloakableTrait(object, 0.5);
        const counterpartTrait = new CloakableTrait(counterpart, 0.5);
        object.traits.add(trait);
        counterpart.traits.add(counterpartTrait);

        // One of the two is cloaked and the other is not.
        (trait as any).isActive = true;
        expect(trait.isCloaked()).toBe(true);
        expect(counterpartTrait.isCloaked()).toBe(false);

        expect(first.game.getHash()).not.toBe(second.game.getHash());
    });

    test("the traits that hold simulation state are all hashed", () => {
        // Every trait that owns mutable state must mix it into the hash, or
        // two clients that disagree about it continue together.
        const traits = [
            "BerserkTrait",
            "CloakableTrait",
            "ParasiteableTrait",
            "DockTrait",
            "UnitRepairTrait",
            "OilDerrickTrait",
            "SlaveMinerTrait",
            "SubmergibleTrait",
            "OpenToppedTrait",
            "CrewedTrait",
            "DisguiseTrait",
            "AresAirRateTrait",
            "PsychicDetectorTrait",
            "IdleActionTrait",
            "TiberiumTreeTrait",
            "OverpoweredTrait",
        ];
        for (const name of traits) {
            const source = readFileSync(
                resolve(import.meta.dir, `../../game/gameobject/trait/${name}.ts`),
                "utf8",
            );
            expect(source).toContain("getHash()");
        }
    });

    test("two units in the same state agree", () => {
        const first = createQualifiedWorld({ seed: 5182 });
        const second = createQualifiedWorld({ seed: 5182 });

        const object = first.game.world.getAllObjects()[0] as any;
        const counterpart = second.game.world.getAllObjects()[0] as any;
        for (const [target, world] of [[object, first.game], [counterpart, second.game]] as const) {
            const trait = new BerserkTrait(target);
            target.traits.add(trait);
            trait.refresh(120, world);
        }

        expect(first.game.getHash()).toBe(second.game.getHash());
    });
});
