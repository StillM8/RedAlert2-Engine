import { describe, expect, test } from "bun:test";
import {
    evaluateAresAbductionTarget,
    isAresAbductorWeapon,
} from "@/extensions/ares/AresChronoPrisonAiEligibility";

describe("Ares Chrono Prison AI eligibility", () => {
    test("a weapon without the Abductor flag never abducts", () => {
        const evaluation = evaluateAresAbductionTarget({ abductor: false }, {
            chronoPrison: null,
        });

        expect(evaluation.eligible).toBe(false);
        expect(isAresAbductorWeapon({ abductor: false })).toBe(false);
    });

    test("an abductor weapon abducts an ordinary target", () => {
        const evaluation = evaluateAresAbductionTarget(
            { abductor: true, abductBelowPercent: 1, maxHealth: 0 },
            { chronoPrison: null, maxHitPoints: 100, hitPoints: 100 },
        );

        expect(evaluation.eligible).toBe(true);
    });

    test("ImmuneToAbduction excludes the target", () => {
        const evaluation = evaluateAresAbductionTarget(
            { abductor: true },
            { chronoPrison: { immuneToAbduction: true, passengerTurret: false } },
        );

        expect(evaluation.eligible).toBe(false);
        expect(evaluation.reason).toBe("immune-to-abduction");
    });

    test("AbductBelowPercent only abducts a weakened target", () => {
        const weapon = { abductor: true, abductBelowPercent: 0.5 };

        const healthy = evaluateAresAbductionTarget(weapon, {
            chronoPrison: null,
            maxHitPoints: 100,
            hitPoints: 80,
        });
        expect(healthy.eligible).toBe(false);
        expect(healthy.reason).toBe("above-health-gate");

        const weakened = evaluateAresAbductionTarget(weapon, {
            chronoPrison: null,
            maxHitPoints: 100,
            hitPoints: 30,
        });
        expect(weakened.eligible).toBe(true);
    });

    test("MaxHealth excludes a target above the absolute ceiling", () => {
        const weapon = { abductor: true, abductBelowPercent: 1, maxHealth: 500 };

        const heavy = evaluateAresAbductionTarget(weapon, {
            chronoPrison: null,
            maxHitPoints: 2000,
            hitPoints: 1200,
        });
        expect(heavy.eligible).toBe(false);
        expect(heavy.reason).toBe("above-health-gate");

        const light = evaluateAresAbductionTarget(weapon, {
            chronoPrison: null,
            maxHitPoints: 200,
            hitPoints: 120,
        });
        expect(light.eligible).toBe(true);
    });

    test("an unknown health fraction does not block abduction", () => {
        // The gate compares against a fraction; when the health is unknown the
        // rule cannot be evaluated and must not silently veto the target.
        const evaluation = evaluateAresAbductionTarget(
            { abductor: true, abductBelowPercent: 0.5 },
            { chronoPrison: null },
        );

        expect(evaluation.eligible).toBe(true);
    });

    test("isAresAbductorWeapon identifies the authored capability", () => {
        expect(isAresAbductorWeapon({ abductor: true })).toBe(true);
        expect(isAresAbductorWeapon({ abductor: false })).toBe(false);
        expect(isAresAbductorWeapon(undefined)).toBe(false);
        expect(isAresAbductorWeapon(null)).toBe(false);
    });
});
