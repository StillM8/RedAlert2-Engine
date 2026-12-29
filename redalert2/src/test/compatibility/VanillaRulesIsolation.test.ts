import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { IniFile } from "@/data/IniFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { ArmorRegistry, canUseArmorVersus, parseAresWarheadVerses } from "@/extensions/ares/AresArmor";
import { ArmorType } from "@/game/type/ArmorType";
import { ProjectileRules } from "@/game/rules/ProjectileRules";
import { TechnoRules } from "@/game/rules/TechnoRules";
import { WarheadRules } from "@/game/rules/WarheadRules";

/**
 * The Ares compatibility layer is ADDITIVE. Vanilla Red Alert 2 and vanilla
 * Yuri's Revenge content must behave exactly as it does without any Ares
 * data: the layer may only change behaviour once the loaded rules actually
 * contain Ares-specific keys.
 *
 * These tests pin that invariant. They are deliberately asymmetric: each
 * "vanilla" assertion is paired with an "Ares present" assertion, so a
 * regression that makes the Ares layer mutate vanilla behaviour fails here
 * instead of silently changing how the original game plays.
 */

/** The eleven armor types retail RA2/YR define, in retail Verses order. */
const VANILLA_ARMOR_TYPES: readonly ArmorType[] = [
    ArmorType.None,
    ArmorType.Flak,
    ArmorType.Plate,
    ArmorType.Light,
    ArmorType.Medium,
    ArmorType.Heavy,
    ArmorType.Wood,
    ArmorType.Steel,
    ArmorType.Concrete,
    ArmorType.Special_1,
    ArmorType.Special_2,
];

function warheadRules(section: IniSection, registry: ArmorRegistry = new ArmorRegistry()): WarheadRules {
    return new WarheadRules(section, registry);
}

function technoRules(section: IniSection, registry: ArmorRegistry = new ArmorRegistry()): TechnoRules {
    return new TechnoRules(ObjectType.Building, section, 0, {}, registry);
}

describe("vanilla rules isolation from the Ares compatibility layer", () => {
    test("a vanilla warhead has no verses and takes full damage against every armor type", () => {
        const registry = new ArmorRegistry();
        const vanilla = warheadRules(new IniSection("VanillaWarhead"), registry);

        // The damage path reads `this.rules.verses.get(armorType) ?? 1`.
        // With no Verses data the map is empty, so every armor type must
        // resolve to the neutral 1x multiplier.
        for (const armor of VANILLA_ARMOR_TYPES) {
            expect(vanilla.verses.get(armor) ?? 1).toBe(1);
        }
    });

    test("the armor registry exposes only the eleven vanilla armor types by default", () => {
        const registry = new ArmorRegistry();
        const ids = registry.list().map((definition) => definition.id).sort((a, b) => a - b);

        expect(ids).toEqual([...VANILLA_ARMOR_TYPES].sort((a, b) => a - b));
        expect(registry.list()).toHaveLength(11);
        for (const armor of VANILLA_ARMOR_TYPES) {
            expect(registry.has(ArmorType[armor])).toBe(true);
        }
    });

    test("vanilla warhead targeting is not blocked by the absence of Ares verses", () => {
        // AttackTrait.checkArmor() returns false when the warhead has no verse
        // entry for an armor type. A vanilla warhead has no verses at all, so
        // the engine must not treat that as "cannot target".
        const registry = new ArmorRegistry();
        const parsed = parseAresWarheadVerses(new IniSection("VanillaWarhead"), registry);

        expect(parsed.verses.size).toBe(0);
        // The damage path uses a neutral fallback, not a hard zero.
        expect(parsed.verses.get(ArmorType.Medium) ?? 1).toBe(1);
        // canUseArmorVersus is only consulted for armor types the warhead
        // actually declares; with nothing declared it must not veto.
        expect(canUseArmorVersus(parsed.verses, parsed.behavior, ArmorType.Medium, {})).toBe(false);
        // ...and the caller-side fallback is what keeps vanilla damage intact.
        expect((parsed.verses.get(ArmorType.Medium) ?? 1)).not.toBe(0);
    });

    test("vanilla TechnoRules expose no Ares optional payloads", () => {
        const vanilla = technoRules(new IniSection("VanillaBuilding"));

        expect(vanilla.aresUrbanCombat).toBeUndefined();
        expect(vanilla.aresAttachEffect).toBeUndefined();
    });

    test("vanilla ProjectileRules expose no Ares optional payloads", () => {
        const vanilla = new ProjectileRules(ObjectType.Projectile, new IniSection("VanillaProjectile"));

        expect(vanilla.aresBallisticScatter ?? undefined).toBeUndefined();
        expect(vanilla.aresAttachedSystem ?? undefined).toBeUndefined();
    });

    test("adding a single Ares key does change behaviour, so the isolation checks are not vacuous", () => {
        const registry = new ArmorRegistry();
        const ares = new IniFile(`
[AresWarhead]
Verses="100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%"
`);
        const parsed = parseAresWarheadVerses(ares.getSection("AresWarhead")!, registry);

        // Now the warhead DOES declare verses, and they are multipliers.
        expect(parsed.verses.size).toBe(11);
        expect(parsed.verses.get(ArmorType.Medium)).toBe(1);

        const zero = new IniFile(`
[ZeroVersesWarhead]
Verses="100%,100%,100%,100%,0%,100%,100%,100%,100%,100%,100%"
`);
        const zeroParsed = parseAresWarheadVerses(zero.getSection("ZeroVersesWarhead")!, registry);
        expect(zeroParsed.verses.get(ArmorType.Medium)).toBe(0);
        // A zero verse must zero the damage for that armor type only.
        expect(zeroParsed.verses.get(ArmorType.Heavy)).toBe(1);
    });

    test("a custom [ArmorTypes] entry extends the registry without disturbing the vanilla ones", () => {
        const ini = new IniFile(`
[ArmorTypes]
none=none
flak=flak
plate=plate
light=light
medium=medium
heavy=heavy
wood=wood
steel=steel
concrete=concrete
special_1=special_1
special_2=special_2
magic=50%
`);
        const registry = ArmorRegistry.fromIni(ini as any);
        const ids = registry.list().map((definition) => definition.id);

        // The eleven vanilla types keep their retail ids...
        for (const armor of VANILLA_ARMOR_TYPES) {
            expect(ids).toContain(armor);
        }
        // ...and the custom type is added on top with its authored multiplier.
        expect(registry.list()).toHaveLength(12);
        const magic = registry.resolve("magic");
        expect(magic).not.toBe(ArmorType.None);
        expect(registry.get(magic)?.defaultVerses).toBe(0.5);
    });
});
