import { describe, expect, test } from "bun:test";
import {
    aresAttachEffectMultipliersOf,
    isAresAttachEffectWeakening,
} from "@/extensions/ares/AresAiData";

/**
 * Ares AttachEffect AI behaviour, on the AI's OWN units.
 *
 * The target side of the AttachEffect weighting already exists: a weakened
 * TARGET is a cheaper kill. This covers the other side — a weakened unit of
 * the AI's OWN is losing the trade, so the AI must know it and pull the unit
 * back instead of feeding it into the fight.
 */

function unitWithEffect(multipliers: {
    armor?: number;
    firepower?: number;
    rof?: number;
}): any {
    return {
        id: 1,
        name: "WeakenedTank",
        aresAttachEffect: {
            weakened: (multipliers.armor ?? 1) < 1 ||
                (multipliers.firepower ?? 1) < 1 ||
                (multipliers.rof ?? 1) < 1,
            armorMultiplier: multipliers.armor ?? 1,
            firepowerMultiplier: multipliers.firepower ?? 1,
            rofMultiplier: multipliers.rof ?? 1,
        },
    };
}

describe("Ares AttachEffect AI (own units)", () => {
    test("the aggregate multipliers are read from the unit's live state", () => {
        const unit = unitWithEffect({ armor: 0.5, firepower: 0.75, rof: 0.5 });

        const multipliers = aresAttachEffectMultipliersOf(unit);

        expect(multipliers?.armor).toBe(0.5);
        expect(multipliers?.firepower).toBe(0.75);
        expect(multipliers?.rof).toBe(0.5);
    });

    test("a reduced armour, firepower, or rate of fire weakens the unit", () => {
        expect(isAresAttachEffectWeakening({ armor: 0.5, firepower: 1, rof: 1, speed: 1 })).toBe(true);
        expect(isAresAttachEffectWeakening({ armor: 1, firepower: 0.5, rof: 1, speed: 1 })).toBe(true);
        expect(isAresAttachEffectWeakening({ armor: 1, firepower: 1, rof: 0.5, speed: 1 })).toBe(true);
    });

    test("a unit with no attached effect is never weakened", () => {
        expect(isAresAttachEffectWeakening(undefined)).toBe(false);
        expect(aresAttachEffectMultipliersOf({ id: 1 })).toBeUndefined();
        expect(isAresAttachEffectWeakening(
            aresAttachEffectMultipliersOf({ id: 1 }),
        )).toBe(false);
    });

    test("a neutral effect stack does not weaken the unit", () => {
        const unit = unitWithEffect({ armor: 1, firepower: 1, rof: 1 });

        expect(isAresAttachEffectWeakening(aresAttachEffectMultipliersOf(unit))).toBe(false);
    });

    test("a buffing effect stack does not weaken the unit", () => {
        // Ares allows an effect that strengthens as well as weakens; a
        // strengthened unit must not be pulled out of the fight.
        const unit = unitWithEffect({ armor: 1.5, firepower: 1.5, rof: 1.5 });

        expect(isAresAttachEffectWeakening(aresAttachEffectMultipliersOf(unit))).toBe(false);
    });

    test("the live trait is preferred over the snapshot when both are present", () => {
        const unit = {
            id: 1,
            aresAttachEffectTrait: {
                getAggregateMultipliers: () => ({
                    armor: 0.25,
                    firepower: 1,
                    rof: 1,
                    speed: 1,
                }),
            },
            aresAttachEffect: {
                weakened: false,
                armorMultiplier: 1,
                firepowerMultiplier: 1,
                rofMultiplier: 1,
            },
        };

        expect(aresAttachEffectMultipliersOf(unit)?.armor).toBe(0.25);
        expect(isAresAttachEffectWeakening(aresAttachEffectMultipliersOf(unit))).toBe(true);
    });
});
