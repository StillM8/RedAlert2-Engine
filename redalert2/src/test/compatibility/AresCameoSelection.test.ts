import { describe, expect, test } from "bun:test";
import {
    isAresCameoElite,
    resolveAresCameoPcxName,
    resolveAresLegacyCameo,
} from "@/extensions/ares/AresCameoSelection";
import { IniSection } from "@/data/IniSection";
import { CountryRules } from "@/game/rules/CountryRules";

/**
 * The per-sidebar-item cameo selection.
 *
 * Ares does not pick the cameo by looking at the factory a unit comes out
 * of. It asks whether the *house* builds the type veteran: the country's
 * veteran lists name the types that start veteran, and an infiltrated
 * factory makes everything it builds veteran as well.
 *
 * The legacy fallback precedence is the other half: a veteran unit wears the
 * alternate cameo, and a unit with no alternate keeps the base one.
 */

describe("Ares cameo selection by house", () => {
    test("a country veteran list makes only the listed types elite", () => {
        const house = { veteranInfantry: ["E1"] };
        expect(isAresCameoElite({ category: "infantry", name: "E1" }, house)).toBe(true);
        expect(isAresCameoElite({ category: "infantry", name: "E2" }, house)).toBe(false);
    });

    test("the veteran list lookup is case-insensitive", () => {
        const house = { veteranUnits: ["Apocalypse"] };
        expect(isAresCameoElite({ category: "unit", name: "apocalypse" }, house)).toBe(true);
    });

    test("an infiltrated barracks makes land infantry elite but not naval infantry", () => {
        const house = { barracksInfiltrated: true };
        expect(isAresCameoElite({ category: "infantry", name: "E1", trainable: true }, house)).toBe(true);
        expect(isAresCameoElite({ category: "infantry", name: "SHAB", naval: true, trainable: true }, house)).toBe(false);
    });

    test("an infantry that cannot gain a rank is not elite from infiltration", () => {
        const house = { barracksInfiltrated: true };
        expect(isAresCameoElite({ category: "infantry", name: "E1", trainable: false }, house)).toBe(false);
    });

    test("land and naval vehicles use their own factory infiltration flags", () => {
        const house = { warFactoryInfiltrated: true };
        expect(isAresCameoElite({ category: "unit", name: "Apocalypse", trainable: true }, house)).toBe(true);
        expect(isAresCameoElite({ category: "unit", name: "Lighter", naval: true, trainable: true }, house)).toBe(false);

        const naval = { navalYardInfiltrated: true };
        expect(isAresCameoElite({ category: "unit", name: "Lighter", naval: true, trainable: true }, naval)).toBe(true);
        expect(isAresCameoElite({ category: "unit", name: "Apocalypse", trainable: true }, naval)).toBe(false);
    });

    test("aircraft use the aircraft factory infiltration flag", () => {
        const house = { aircraftFactoryInfiltrated: true };
        expect(isAresCameoElite({ category: "aircraft", name: "Kirov", trainable: true }, house)).toBe(true);
        expect(isAresCameoElite({ category: "aircraft", name: "BlackEagle" }, { aircraftFactoryInfiltrated: false })).toBe(false);
    });

    test("a building that undeploys into a unit follows the unit's rule", () => {
        const house = { warFactoryInfiltrated: true };
        expect(isAresCameoElite({
            category: "building",
            name: "GACNSTL",
            undeploysInto: { category: "unit", name: "Apocalypse", trainable: true },
        }, house)).toBe(true);
        expect(isAresCameoElite({
            category: "building",
            name: "GACNSTL",
            undeploysInto: { category: "unit", name: "Apocalypse", trainable: true },
        }, { veteranUnits: ["Apocalypse"] })).toBe(true);
        expect(isAresCameoElite({
            category: "building",
            name: "GACNSTL",
            undeploysInto: { category: "unit", name: "Apocalypse", trainable: true },
        }, {})).toBe(false);
    });

    test("a building that does not undeploy follows the building rules", () => {
        expect(isAresCameoElite({ category: "building", name: "Clonaloo", trainable: true }, { buildingInfiltrated: true })).toBe(true);
        expect(isAresCameoElite({ category: "building", name: "Clonaloo" }, { veteranBuildings: ["Clonaloo"] })).toBe(true);
        expect(isAresCameoElite({ category: "building", name: "Clonaloo" }, {})).toBe(false);
    });

    test("no house means no elite cameo", () => {
        expect(isAresCameoElite({ category: "infantry", name: "E1" }, undefined)).toBe(false);
        expect(isAresCameoElite(undefined, { veteranInfantry: ["E1"] })).toBe(false);
    });
});

describe("Ares legacy cameo fallback precedence", () => {
    test("a veteran unit wears the alternate cameo", () => {
        expect(resolveAresLegacyCameo({ cameo: "base", altCameo: "elite" }, true)).toBe("elite");
        expect(resolveAresLegacyCameo({ cameo: "base", altCameo: "elite" }, false)).toBe("base");
    });

    test("a unit with no alternate cameo keeps the base one", () => {
        expect(resolveAresLegacyCameo({ cameo: "base" }, true)).toBe("base");
    });

    test("the PCX cameo follows the same precedence", () => {
        expect(resolveAresCameoPcxName({ cameoPcx: "base.pcx", altCameoPcx: "elite.pcx" }, true)).toBe("elite.pcx");
        expect(resolveAresCameoPcxName({ cameoPcx: "base.pcx", altCameoPcx: "elite.pcx" }, false)).toBe("base.pcx");
        expect(resolveAresCameoPcxName({ cameoPcx: "base.pcx" }, true)).toBe("base.pcx");
        expect(resolveAresCameoPcxName({}, true)).toBeUndefined();
    });
});

describe("Ares country veteran building list", () => {
    test("parses VeteranBuildings from the country section", () => {
        const section = new IniSection("Americans");
        section.set("Side", "GDI");
        section.set("VeteranBuildings", "Clonaloo,Overmind");
        const rules = new CountryRules("Americans").readIni(section);
        expect((rules as any).veteranBuildings).toEqual(["Clonaloo", "Overmind"]);
    });

    test("an absent VeteranBuildings list is empty", () => {
        const section = new IniSection("Americans");
        section.set("Side", "GDI");
        const rules = new CountryRules("Americans").readIni(section);
        expect((rules as any).veteranBuildings).toEqual([]);
    });
});
