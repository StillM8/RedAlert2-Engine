import { describe, expect, test } from "bun:test";
import { AudioVisualRules } from "@/game/rules/AudioVisualRules";
import { IniFile } from "@/data/IniFile";

/**
 * The Antares deactivation dimming.
 *
 * Antares draws a deactivated unit dimmer, with a separate factor for each
 * reason it can be deactivated: under an EMP, without the power it needs,
 * or without the operator it needs.
 */
describe("the deactivation dimming", () => {
    /** The rules with the authored values. */
    function rulesWith(values: Record<string, string>): AudioVisualRules {
        const ini = new IniFile("[AudioVisual]\n");
        const section = ini.getSection("AudioVisual")!;
        for (const [key, value] of Object.entries(values)) {
            section.set(key, value);
        }
        const rules = new AudioVisualRules();
        rules.readIni(section);
        return rules;
    }

    test("the Antares defaults are used when the content authors none", () => {
        const rules = rulesWith({});
        expect(rules.deactivateDimPowered).toBe(0.5);
        expect(rules.deactivateDimEMP).toBe(0.8);
        expect(rules.deactivateDimOperator).toBe(0.65);
    });

    test("the content may author each factor", () => {
        const rules = rulesWith({
            DeactivateDimPowered: "0.25",
            DeactivateDimEMP: "0.9",
            DeactivateDimOperator: "0.4",
        });
        expect(rules.deactivateDimPowered).toBe(0.25);
        expect(rules.deactivateDimEMP).toBe(0.9);
        expect(rules.deactivateDimOperator).toBe(0.4);
    });

    test("one factor does not affect the others", () => {
        const rules = rulesWith({ DeactivateDimEMP: "0.1" });
        expect(rules.deactivateDimEMP).toBe(0.1);
        expect(rules.deactivateDimPowered).toBe(0.5);
        expect(rules.deactivateDimOperator).toBe(0.65);
    });
});
