import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import {
    doesAresMutateKill,
    isAresMutateAffected,
    ARES_DEFAULT_MUTATE_RULES,
} from "@/extensions/ares/AresMutate";
import { resolveAresTemporalEraseTicks } from "@/extensions/ares/AresTemporalHealthFactor";
import {
    parseAresGraphicsAdvancedRules,
    parseAresUiColorRules,
    aresColorToCss,
    resolveAresForcedRendererPath,
} from "@/extensions/ares/AresUiSettings";

/**
 * Antares 3.0p1 superweapon, temporal and interface keys.
 *
 * The reference is `src/Misc/SWTypes/GeneticMutator.cpp`,
 * `src/Ext/Techno/Hooks.Temporal.cpp`, `src/Ares.UISettings.cpp` and
 * `src/Ares.GlobalControls.cpp`.
 */
describe("Ares mutator, temporal and interface extensions", () => {
    test("the mutator affects everything without the authored switches", () => {
        expect(isAresMutateAffected(ARES_DEFAULT_MUTATE_RULES, { cyborg: true })).toBe(true);
        expect(isAresMutateAffected(ARES_DEFAULT_MUTATE_RULES, { isHuman: false })).toBe(true);
        expect(doesAresMutateKill(ARES_DEFAULT_MUTATE_RULES, { natural: true })).toBe(false);
    });

    test("Mutate.IgnoreCyborg skips cyborg infantry", () => {
        const rules = { ...ARES_DEFAULT_MUTATE_RULES, ignoreCyborg: true };
        expect(isAresMutateAffected(rules, { cyborg: true })).toBe(false);
        expect(isAresMutateAffected(rules, { cyborg: false })).toBe(true);
    });

    test("Mutate.IgnoreNotHuman skips non-human infantry", () => {
        const rules = { ...ARES_DEFAULT_MUTATE_RULES, ignoreNotHuman: true };
        expect(isAresMutateAffected(rules, { isHuman: false })).toBe(false);
        expect(isAresMutateAffected(rules, { isHuman: true })).toBe(true);
    });

    test("Mutate.KillNatural kills natural infantry instead of mutating them", () => {
        const rules = { ...ARES_DEFAULT_MUTATE_RULES, killNatural: true };
        expect(doesAresMutateKill(rules, { natural: true })).toBe(true);
        expect(doesAresMutateKill(rules, { natural: false })).toBe(false);
    });

    test("Temporal.HealthFactor shortens the erase of a wounded victim", () => {
        const base = 1000;
        // Without the key the erase takes the full duration.
        expect(resolveAresTemporalEraseTicks(base, undefined, 500, 1000)).toBe(base);
        // A healthy victim also takes the full duration.
        expect(resolveAresTemporalEraseTicks(base, 1, 1000, 1000)).toBe(base);
        // A wounded victim is erased faster.
        expect(resolveAresTemporalEraseTicks(base, 1, 500, 1000)).toBe(500);
        expect(resolveAresTemporalEraseTicks(base, 0.5, 500, 1000)).toBe(750);
    });

    test("the interface colours fall back to the retail defaults", () => {
        const section = new IniSection("UISettings");
        section.set("Color.Border1", "0x123456");
        const rules = parseAresUiColorRules(section);

        expect(rules?.border1).toBe(0x123456);
        expect(rules?.border2).toBe(0x807A68);
        expect(rules?.caret).toBe(0xFFFF);
        expect(rules?.selection).toBe(0xFF);
    });

    test("every interface colour is read", () => {
        const section = new IniSection("UISettings");
        section.set("Color.Border1", "1");
        section.set("Color.Border2", "2");
        section.set("Color.Caret", "3");
        section.set("Color.Selection", "4");
        const rules = parseAresUiColorRules(section);

        expect(rules?.border1).toBe(1);
        expect(rules?.border2).toBe(2);
        expect(rules?.caret).toBe(3);
        expect(rules?.selection).toBe(4);
    });

    test("a UI section without the colours carries no payload", () => {
        expect(parseAresUiColorRules(new IniSection("UISettings"))).toBeUndefined();
    });

    test("the packed colour becomes a CSS triple", () => {
        expect(aresColorToCss(0xC5BEA7)).toBe("rgb(197, 190, 167)");
    });

    test("Graphics.Advanced reads the forced renderer", () => {
        const hardware = new IniSection("Graphics.Advanced");
        hardware.set("DirectX.Force", "hardware");
        expect(resolveAresForcedRendererPath(parseAresGraphicsAdvancedRules(hardware))).toBe("hardware");

        const emulation = new IniSection("Graphics.Advanced");
        emulation.set("DirectX.Force", "emulation");
        expect(resolveAresForcedRendererPath(parseAresGraphicsAdvancedRules(emulation))).toBe("emulation");

        expect(parseAresGraphicsAdvancedRules(new IniSection("Graphics.Advanced"))).toBeUndefined();
    });
});
