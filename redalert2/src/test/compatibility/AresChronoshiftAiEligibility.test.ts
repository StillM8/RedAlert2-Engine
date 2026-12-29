import { describe, expect, test } from "bun:test";
import {
    aresChronosphereRulesFromSuperweapon,
    evaluateAresChronoshiftSquad,
} from "@/extensions/ares/AresChronoshiftAiEligibility";

describe("Ares Chronoshift AI eligibility", () => {
    test("a squad with no Ares chronoshift data is eligible under the documented default", () => {
        const evaluation = evaluateAresChronoshiftSquad(
            [
                { category: "unit", chronoshift: null },
                { category: "unit", chronoshift: undefined },
            ],
            undefined,
        );

        expect(evaluation.eligible).toBe(true);
        expect(evaluation.eligibleCount).toBe(2);
        expect(evaluation.totalCount).toBe(2);
    });

    test("a member with Chronoshift.Allow=no makes the whole squad ineligible", () => {
        // A chronoshift moves the squad as one unit, so a single ineligible
        // member must block the whole push rather than be left behind.
        const evaluation = evaluateAresChronoshiftSquad(
            [
                { category: "unit", chronoshift: { allow: true, isVehicle: false, crushable: true } },
                { category: "unit", chronoshift: { allow: false, isVehicle: false, crushable: true } },
            ],
            undefined,
        );

        expect(evaluation.eligible).toBe(false);
        expect(evaluation.eligibleCount).toBe(1);
        expect(evaluation.totalCount).toBe(2);
        expect(evaluation.reason).toBe("not-allowed");
    });

    test("a Chronosphere that does not affect units blocks the push", () => {
        const evaluation = evaluateAresChronoshiftSquad(
            [{ category: "unit", chronoshift: null }],
            { affectedTargets: "buildings" },
        );

        expect(evaluation.eligible).toBe(false);
        expect(evaluation.reason).toBe("category-not-affected");
    });

    test("a Chronosphere that affects units allows the push", () => {
        const evaluation = evaluateAresChronoshiftSquad(
            [{ category: "unit", chronoshift: null }],
            { affectedTargets: "infantry,units" },
        );

        expect(evaluation.eligible).toBe(true);
    });

    test("a plain building stays a building, so a units-only Chronosphere excludes it", () => {
        // ReconsiderBuildings only reclassifies a building that is authored as
        // Chronoshift.IsVehicle. A plain building remains "building".
        const unitsOnly = evaluateAresChronoshiftSquad(
            [{ category: "building", chronoshift: null }],
            { affectedTargets: "infantry,units" },
        );
        expect(unitsOnly.eligible).toBe(false);
        expect(unitsOnly.reason).toBe("category-not-affected");

        const allCategories = evaluateAresChronoshiftSquad(
            [{ category: "building", chronoshift: null }],
            { affectedTargets: "all" },
        );
        expect(allCategories.eligible).toBe(true);
    });

    test("ReconsiderBuildings reclassifies an IsVehicle building into the unit category", () => {
        const vehicleBuilding = { allow: true, isVehicle: true, crushable: true };

        const withoutReconsider = evaluateAresChronoshiftSquad(
            [{ category: "building", chronoshift: vehicleBuilding }],
            { affectedTargets: "infantry,units", reconsiderBuildings: false },
        );
        expect(withoutReconsider.eligible).toBe(false);

        const withReconsider = evaluateAresChronoshiftSquad(
            [{ category: "building", chronoshift: vehicleBuilding }],
            { affectedTargets: "infantry,units", reconsiderBuildings: true },
        );
        expect(withReconsider.eligible).toBe(true);
    });

    test("a building authored as Chronoshift.IsVehicle is eligible through the vehicle category", () => {
        const evaluation = evaluateAresChronoshiftSquad(
            [{ category: "building", chronoshift: { allow: true, isVehicle: true, crushable: true } }],
            { affectedTargets: "infantry,units" },
        );

        expect(evaluation.eligible).toBe(true);
    });

    test("an empty squad is rejected rather than treated as eligible", () => {
        const evaluation = evaluateAresChronoshiftSquad([], undefined);

        expect(evaluation.eligible).toBe(false);
        expect(evaluation.reason).toBe("empty-squad");
    });

    test("the superweapon definition is mapped onto the runtime's chronosphere rules", () => {
        const rules = aresChronosphereRulesFromSuperweapon({
            swAffectsTarget: "infantry,units",
            chronosphereReconsiderBuildings: true,
            chronosphereKillOrganic: false,
            chronosphereKillCargo: true,
        });

        expect(rules).toMatchObject({
            affectedTargets: "infantry,units",
            reconsiderBuildings: true,
            killOrganic: false,
            killCargo: true,
        });
    });

    test("no Ares superweapon data yields no chronosphere override", () => {
        expect(aresChronosphereRulesFromSuperweapon(undefined)).toBeUndefined();
        expect(aresChronosphereRulesFromSuperweapon(null)).toBeUndefined();
    });
});
