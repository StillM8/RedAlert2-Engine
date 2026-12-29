import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import {
    parseAresTypeEditingRules,
    type AresTypeEditingRules,
} from "@/extensions/ares/AresAntaresTypeRules";

/**
 * The Antares per-TechnoType keys the engine reads for smoke and refinery
 * storage behaviour.
 */
describe("Antares type editing rules", () => {
    test("carries no payload when the type authors none of the keys", () => {
        const rules = parseAresTypeEditingRules(new IniSection("PlainType"));
        expect(rules).toBeUndefined();
    });

    test("reads the authored smoke animation and chances", () => {
        const section = new IniSection("SmokeType");
        section.set("Smoke.Anim", "MYSMOOK");
        section.set("Smoke.ChanceRed", "0.5");
        section.set("Smoke.ChanceDead", "0.25");

        const rules = parseAresTypeEditingRules(section) as AresTypeEditingRules;

        expect(rules.smoke.anim).toBe("MYSMOOK");
        expect(rules.smoke.chanceRed).toBe(0.5);
        expect(rules.smoke.chanceDead).toBe(0.25);
    });

    test("reads the refinery storage flag", () => {
        const section = new IniSection("RefineryType");
        section.set("Refinery.UseStorage", "yes");

        const rules = parseAresTypeEditingRules(section) as AresTypeEditingRules;

        expect(rules.refinery.useStorage).toBe(true);
    });

    test("the refinery storage flag defaults to off", () => {
        const section = new IniSection("RefineryType");
        section.set("Smoke.Anim", "MYSMOOK");

        const rules = parseAresTypeEditingRules(section) as AresTypeEditingRules;

        expect(rules.refinery.useStorage).toBe(false);
    });

    test("the keys are matched case-insensitively, because INI spelling is not significant", () => {
        const section = new IniSection("RefineryType");
        section.set("refinery.usestorage", "YES");
        section.set("smoke.anim", "MYSMOOK");

        const rules = parseAresTypeEditingRules(section) as AresTypeEditingRules;

        expect(rules.refinery.useStorage).toBe(true);
        expect(rules.smoke.anim).toBe("MYSMOOK");
    });
});
