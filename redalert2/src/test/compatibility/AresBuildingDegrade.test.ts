import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import {
    parseAresDegradeGeneralRules,
    resolveAresDegradeDamage,
    resolveAresDegradePercentage,
} from "@/extensions/ares/AresDegrade";

/**
 * Antares degradation.
 *
 * A building of a low-power house loses hit points on the house's
 * damage-delay tick. The `[General]` switches enable the behaviour and give
 * the default amount; the per-building `Degrade.Amount` and
 * `Degrade.Percentage` override them.
 */

function general(entries: Record<string, string>) {
    const section = new IniSection("General");
    for (const [key, value] of Object.entries(entries)) {
        section.set(key, value);
    }
    return parseAresDegradeGeneralRules(section);
}

describe("Antares degradation rules", () => {
    test("uses the documented defaults when nothing is authored", () => {
        const rules = general({});
        expect(rules.enabled).toBe(false);
        expect(rules.percentage).toBeUndefined();
        expect(rules.amountNormal).toBe(0);
        expect(rules.amountConsumer).toBe(1);
    });

    test("reads finite decimal minute intervals without fixed-point rounding", () => {
        for (const [value, ticks] of [[".02",18],[".04",36],[".033",29],["1",900],[".0167",15],["0.00222223",2]] as const)
            expect(general({DamageDelay:value}).damageDelayTicks).toBe(ticks);
        for (const value of ["","0","-0.1","0.0001","bad","2%","1e100","NaN","Infinity","0x10"])
            expect(general({DamageDelay:value}).damageDelayTicks).toBeUndefined();
        expect(general({}).damageDelayTicks).toBeUndefined();
    });

    test("parses the global switches", () => {
        const rules = general({
            "Degrade.Enabled": "yes",
            "Degrade.Percentage": "50%",
            "Degrade.AmountNormal": "3",
            "Degrade.AmountConsumer": "5",
        });
        expect(rules.enabled).toBe(true);
        expect(rules.percentage).toBe(0.5);
        expect(rules.amountNormal).toBe(3);
        expect(rules.amountConsumer).toBe(5);
    });

    test("degrades nothing while the feature is disabled", () => {
        const rules = general({ "Degrade.AmountNormal": "3" });
        expect(resolveAresDegradeDamage({ power: 0 }, rules)).toBe(0);
        expect(resolveAresDegradeDamage({ power: 10 }, rules)).toBe(0);
    });

    test("uses the normal amount for a building that draws no power", () => {
        const rules = general({ "Degrade.Enabled": "yes", "Degrade.AmountNormal": "3", "Degrade.AmountConsumer": "7" });
        expect(resolveAresDegradeDamage({ power: 0 }, rules)).toBe(3);
        expect(resolveAresDegradeDamage({ power: 50 }, rules)).toBe(3);
        expect(resolveAresDegradeDamage({}, rules)).toBe(3);
    });

    test("uses the consumer amount for a building that draws power", () => {
        // Engine Power is signed; negative values are loads, not generators.
        const rules = general({ "Degrade.Enabled": "yes", "Degrade.AmountConsumer": "7" });
        expect(resolveAresDegradeDamage({ power: -50 }, rules)).toBe(7);
    });

    test("lets the per-building amount override the global one", () => {
        const rules = general({ "Degrade.Enabled": "yes", "Degrade.AmountNormal": "3" });
        expect(resolveAresDegradeDamage({ power: 0, aresDegrade: { amount: 9 } }, rules)).toBe(9);
    });

    test("resolves the health threshold from the global and per-building values", () => {
        const rules = general({ "Degrade.Percentage": "40%" });
        expect(resolveAresDegradePercentage({}, rules, 50)).toBe(0.4);
        expect(resolveAresDegradePercentage({ aresDegrade: { percentage: 0.25 } }, rules, 50)).toBe(0.25);
        // Without a global value the caller's default applies.
        expect(resolveAresDegradePercentage({}, general({}), 0.5)).toBe(0.5);
    });

    test("preserves explicit zero versus absent or invalid percentages", () => {
        expect(resolveAresDegradePercentage({}, general({"Degrade.Percentage":"0"}),0.5)).toBe(0);
        expect(resolveAresDegradePercentage({}, general({"Degrade.Percentage":"0%"}),0.5)).toBe(0);
        expect(resolveAresDegradePercentage({}, general({"Degrade.Percentage":"bad"}),0.5)).toBe(0.5);
        expect(resolveAresDegradePercentage({aresDegrade:{percentage:0}},general({"Degrade.Percentage":"60%"}),0.5)).toBe(0);
        expect(resolveAresDegradePercentage({aresDegrade:{percentage:1}},general({"Degrade.Percentage":"0"}),0.5)).toBe(1);
    });
});
