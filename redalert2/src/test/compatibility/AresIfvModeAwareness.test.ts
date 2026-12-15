import { describe, expect, test } from "bun:test";
import { aresIfvModeOf } from "@/extensions/ares/AresAiData";

/**
 * The built-in AI's awareness of the Ares IFV modes.
 *
 * An IFV fires a different weapon depending on the mode its passenger
 * selected, so the AI has to know which mode a unit is in or it reasons
 * about a weapon the unit is not using.
 */
describe("Ares IFV mode awareness", () => {
    test("a unit that is not an IFV has no IFV mode", () => {
        expect(aresIfvModeOf({ name: "PlainTank" })).toBeUndefined();
        expect(aresIfvModeOf(undefined)).toBeUndefined();
    });

    test("the mode comes from the passenger the IFV carries", () => {
        const rules = {
            name: "IFV",
            ares: { ifv: { weaponUiNames: new Map([[1, "Machine Gun"], [2, "Repair Kit"]]) } },
        };

        expect(aresIfvModeOf(rules, [{ rules: { ifvMode: 0 } }])?.mode).toBe(0);
        expect(aresIfvModeOf(rules, [{ rules: { ifvMode: 1 } }])?.mode).toBe(1);
        expect(aresIfvModeOf(rules, [{ rules: { ifvMode: 4 } }])?.mode).toBe(4);
    });

    test("an IFV with no passenger is in the first mode", () => {
        const rules = {
            name: "IFV",
            ares: { ifv: { weaponUiNames: new Map([[1, "Machine Gun"]]) } },
        };

        expect(aresIfvModeOf(rules, [])?.mode).toBe(0);
    });

    test("the weapon name comes from the one-based weapon number", () => {
        const rules = {
            name: "IFV",
            ares: {
                ifv: {
                    weaponUiNames: new Map([[1, "Machine Gun"], [2, "Repair Kit"], [5, "Rocket"]]),
                },
            },
        };

        // IFVMode is zero-based and WeaponX is one-based.
        expect(aresIfvModeOf(rules, [{ rules: { ifvMode: 0 } }])?.weaponName).toBe("Machine Gun");
        expect(aresIfvModeOf(rules, [{ rules: { ifvMode: 1 } }])?.weaponName).toBe("Repair Kit");
        expect(aresIfvModeOf(rules, [{ rules: { ifvMode: 4 } }])?.weaponName).toBe("Rocket");
    });

    test("a mode without an authored weapon name has none", () => {
        const rules = {
            name: "IFV",
            ares: { ifv: { weaponUiNames: new Map([[1, "Machine Gun"]]) } },
        };

        expect(aresIfvModeOf(rules, [{ rules: { ifvMode: 3 } }])?.weaponName).toBeUndefined();
    });

    test("the turret the mode selects comes from the authored turret index", () => {
        const rules = {
            name: "IFV",
            ares: {
                ifv: {
                    weaponUiNames: new Map([[1, "Machine Gun"], [2, "Repair Kit"]]),
                    weaponTurretIndexes: new Map([[1, 0], [2, 1]]),
                },
            },
        };

        expect(aresIfvModeOf(rules, [{ rules: { ifvMode: 0 } }])?.turretIndex).toBe(0);
        expect(aresIfvModeOf(rules, [{ rules: { ifvMode: 1 } }])?.turretIndex).toBe(1);
    });
});
