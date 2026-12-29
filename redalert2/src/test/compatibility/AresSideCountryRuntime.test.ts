import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import { TechnoRules } from "@/game/rules/TechnoRules";
import { CountryRules } from "@/game/rules/CountryRules";
import { ParadropRules } from "@/game/rules/general/ParadropRules";
import { AresSideRegistry } from "@/extensions/ares/AresSides";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { getAresSurvivorPilotCount, getAresSurvivorPilotChance } from "@/extensions/ares/AresSurvivors";

/**
 * Runtime integration for the Antares side, country and TechnoType keys.
 *
 * These tests exercise the consumption path, not just the parser.
 */
describe("Ares side and country runtime", () => {
    test("a country's ParaDrop squad overrides the side squad", () => {
        const paradrop = new ParadropRules().readIni({
            getArray: (key: string) => key === "AllyParaDropInf" ? ["GI"] : [],
            getNumberArray: (key: string) => key === "AllyParaDropNum" ? [1] : [],
            getNumber: () => 0,
            getString: () => "",
            entries: new Map(),
        } as any);

        paradrop.registerCountryParaDrop("Yuri", ["Conscript", "E1"], 4, "PDPlane");

        expect(paradrop.getParadropSquadsForCountry("Yuri", "yuri")).toEqual([
            { inf: "Conscript", num: 4 },
            { inf: "E1", num: 4 },
        ]);
        // A country without its own squad keeps the side's squad.
        expect(paradrop.getParadropSquadsForCountry("GDI", "gdi")).toEqual([{ inf: "GI", num: 1 }]);
        // The country's own aircraft wins.
        expect(paradrop.getParadropPlaneForCountry("Yuri")).toBe("PDPlane");
    });

    test("a country without Ares keys keeps the global paradrop plane", () => {
        const paradrop = new ParadropRules().readIni({
            getArray: () => [],
            getNumberArray: () => [],
            getNumber: () => 0,
            getString: () => "",
            entries: new Map(),
        } as any);

        expect(paradrop.getParadropPlaneForCountry("GDI")).toBe("");
        expect(paradrop.getParadropSquadsForCountry("GDI", "gdi")).toEqual([]);
    });

    test("the country rules carry the observer and taunt files", () => {
        const section = new IniSection("Yuri");
        section.set("Side", "ThirdSide");
        section.set("File.ObserverFlag", "OBS.SHP");
        section.set("File.Taunt", "taunts\\tauyr%02i.wav");
        const registry = AresSideRegistry.fromIni({
            getSection: (name: string) => name === "ThirdSide"
                ? { entries: new Map() }
                : undefined,
        } as any);
        const country = new CountryRules("Yuri").readIni(section as any, registry);

        expect(country.aresFiles?.observerFlag).toBe("OBS.SHP");
        expect(country.aresFiles?.taunt).toBe("taunts\\tauyr%02i.wav");
    });

    test("a vanilla country carries no Ares payload", () => {
        const section = new IniSection("GDI");
        section.set("Side", "GDI");
        const registry = AresSideRegistry.fromIni({
            getSection: (name: string) => name === "GDI" ? { entries: new Map() } : undefined,
        } as any);
        const country = new CountryRules("GDI").readIni(section as any, registry);

        expect(country.aresFiles).toBeUndefined();
        expect(country.aresStartInMultiplayer).toBeUndefined();
    });

    test("Survivor.Pilots is honoured under the Antares spelling", () => {
        const rules = new TechnoRules(ObjectType.Vehicle, new IniSection("Vanilla"), 0, {});
        const withKey = new IniSection("WithPilots");
        withKey.set("Survivor.Pilots", "3");
        const withKeyRules = new TechnoRules(ObjectType.Vehicle, withKey, 0, {});

        expect(getAresSurvivorPilotCount({ rules: withKeyRules })).toBe(3);
        // The documented Ares spelling keeps working too.
        const withAlias = new IniSection("WithAlias");
        withAlias.set("Survivor.PilotCount", "4");
        const withAliasRules = new TechnoRules(ObjectType.Vehicle, withAlias, 0, {});
        expect(getAresSurvivorPilotCount({ rules: withAliasRules })).toBe(4);
        // Without the key the Crewed fallback applies.
        expect(getAresSurvivorPilotCount({ rules })).toBe(0);
    });

    test("the base Survivor.PilotChance applies to every rank", () => {
        const section = new IniSection("PilotChance");
        section.set("Survivor.PilotChance", "40");
        section.set("Survivor.VeteranPilotChance", "80");
        const rules = new TechnoRules(ObjectType.Vehicle, section, 0, {});

        expect(getAresSurvivorPilotChance({ rules, veteranLevel: VeteranLevel.None }, 15)).toBe(40);
        expect(getAresSurvivorPilotChance({ rules, veteranLevel: VeteranLevel.Veteran }, 15)).toBe(80);
        // A rank that authors no key of its own falls back to the base.
        expect(getAresSurvivorPilotChance({ rules, veteranLevel: VeteranLevel.Elite }, 15)).toBe(40);
    });
});
