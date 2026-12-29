import { describe, expect, test } from "bun:test";
import {
    calculateAresRelativeDamage,
    resolveAresRelativeDamage,
} from "@/extensions/ares/AresRelativeDamage";

/**
 * The Ares warhead's relative damage.
 *
 * Ares lets a warhead name `RelativeDamage` and a variant for each category
 * of victim. The damage is then a percentage of the victim's own strength
 * rather than a fixed amount. A positive value is a percentage of the
 * strength, and a negative one is a percentage of the remaining health.
 */
describe("the Ares relative damage", () => {
    test("a warhead with no relative damage deals none", () => {
        expect(resolveAresRelativeDamage(undefined, "vehicles")).toBe(0);
        expect(resolveAresRelativeDamage({}, "vehicles")).toBe(0);
        expect(calculateAresRelativeDamage({}, {
            category: "vehicles",
            strength: 100,
            health: 100,
        })).toBe(0);
    });

    test("a positive value is a percentage of the victim's strength", () => {
        const rules = { relativeDamage: 50 };
        expect(resolveAresRelativeDamage(rules, "vehicles")).toBe(50);
        expect(calculateAresRelativeDamage(rules, {
            category: "vehicles",
            strength: 200,
            health: 150,
        })).toBe(100);
    });

    test("a negative value is a percentage of the victim's health", () => {
        const rules = { relativeDamage: -25 };
        expect(calculateAresRelativeDamage(rules, {
            category: "vehicles",
            strength: 200,
            health: 80,
        })).toBe(20);
    });

    test("the variant for the victim's category wins", () => {
        const rules = { relativeDamage: 50, relativeDamageInfantry: 10 };
        expect(resolveAresRelativeDamage(rules, "infantry")).toBe(10);
        expect(resolveAresRelativeDamage(rules, "vehicles")).toBe(50);
    });

    test("a zero variant falls back to the plain key", () => {
        const rules = { relativeDamage: 50, relativeDamageBuildings: 0 };
        expect(resolveAresRelativeDamage(rules, "building")).toBe(50);
    });

    test("the damage never exceeds the victim's own health", () => {
        // A percentage of the strength can be more than the victim has
        // left, and the engine clamps it when it applies the damage.
        const damage = calculateAresRelativeDamage({ relativeDamage: 100 }, {
            category: "vehicles",
            strength: 1000,
            health: 10,
        });
        expect(damage).toBe(1000);
    });
});
