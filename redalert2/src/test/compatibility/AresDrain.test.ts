import { describe, expect, test } from "bun:test";
import { PowerTrait } from "@/game/player/trait/PowerTrait";
import { IniSection } from "@/data/IniSection";
import { parseAresDrainRules } from "@/extensions/ares/AresTechnoTypeExtensions";

/**
 * The Ares drain.
 *
 * Antares lets a type name `Drain.Amount` and `Drain.Local`. The amount is
 * taken off the house's power output, and `Drain.Local=yes` restricts the
 * drain to the power plant that is drained rather than the house's whole
 * output.
 */
describe("the Ares drain", () => {
    /** A building that produces the given power. */
    function powerPlant(id: number, power: number): any {
        return {
            id,
            rules: { power },
            healthTrait: { health: 100 },
            empTrait: { isUnderEMP: () => false },
            garrisonTrait: { units: [] },
        };
    }

    /** A building that drains the given amount. */
    function drainingBuilding(id: number, amount: number, local = false): any {
        const section = new IniSection("Drain");
        section.set("Drain.Amount", String(amount));
        if (local) section.set("Drain.Local", "yes");
        return {
            id,
            rules: { power: 0, aresDrain: parseAresDrainRules(section) },
            healthTrait: { health: 100 },
            empTrait: { isUnderEMP: () => false },
            garrisonTrait: { units: [] },
        };
    }

    /** A world the power trait can work with. */
    function world(): any {
        return {
            traits: { filter: () => [] },
            events: { dispatch: () => { } },
        };
    }

    test("the drain rules read both keys", () => {
        const section = new IniSection("Drain");
        section.set("Drain.Amount", "50");
        section.set("Drain.Local", "yes");
        const rules = parseAresDrainRules(section);
        expect(rules?.amount).toBe(50);
        expect(rules?.local).toBe(true);
    });

    test("a type that authors no drain key carries no drain", () => {
        expect(parseAresDrainRules(new IniSection("Empty"))).toBeUndefined();
    });

    test("a draining building takes power off its house", () => {
        const player = { name: "Player 1", credits: 0 };
        const trait = new PowerTrait(player as any);
        // The house starts with 100 power from a power plant.
        trait.updateFrom(powerPlant(1, 100), "add", world());
        expect(trait.power).toBe(100);

        trait.updateFrom(drainingBuilding(2, 40), "add", world());
        expect(trait.power).toBe(60);
    });

    test("a draining building that goes away gives the power back", () => {
        const player = { name: "Player 1", credits: 0 };
        const trait = new PowerTrait(player as any);
        trait.updateFrom(powerPlant(1, 100), "add", world());
        const drainer = drainingBuilding(2, 40);
        trait.updateFrom(drainer, "add", world());
        expect(trait.power).toBe(60);

        trait.updateFrom(drainer, "remove", world());
        expect(trait.power).toBe(100);
    });

    test("a negative drain creates power", () => {
        const player = { name: "Player 1", credits: 0 };
        const trait = new PowerTrait(player as any);
        trait.updateFrom(powerPlant(1, 100), "add", world());
        trait.updateFrom(drainingBuilding(2, -25), "add", world());
        expect(trait.power).toBe(125);
    });

    test("the drain is part of the house's fingerprint", () => {
        const player = { name: "Player 1", credits: 0 };
        const first = new PowerTrait(player as any);
        const second = new PowerTrait(player as any);
        first.updateFrom(powerPlant(1, 100), "add", world());
        second.updateFrom(powerPlant(1, 100), "add", world());
        expect(first.getHash()).toBe(second.getHash());

        first.updateFrom(drainingBuilding(2, 40), "add", world());
        expect(first.getHash()).not.toBe(second.getHash());
    });

    test("the drain survives the save container round trip", () => {
        const player = { name: "Player 1", credits: 0 };
        const trait = new PowerTrait(player as any);
        trait.updateFrom(powerPlant(1, 100), "add", world());
        trait.updateFrom(drainingBuilding(2, 40), "add", world());

        const state = trait.captureState();
        const restored = new PowerTrait(player as any);
        // The world snapshot resolves the objects, so the drain lands on the
        // building that carries it again.
        const drainer = drainingBuilding(2, 40);
        restored.restoreState(state, { resolveObjectById: () => drainer });
        expect(restored.power).toBe(60);
        expect(restored.getHash()).toBe(trait.getHash());
    });
});
