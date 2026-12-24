import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";
import { TechnoRules } from "@/game/rules/TechnoRules";
import { Production } from "@/game/player/production/Production";
import { FactoryType } from "@/game/rules/TechnoRules";

/**
 * Antares BuildingType keys consumed by the production path.
 *
 * - `Factory.ExplicitOnly`: a factory only builds the types that name it in
 *   their `BuiltAt` list.
 * - `PrerequisiteOverride`: an alternative prerequisite list that replaces
 *   the normal one.
 */

function buildingRules(name: string, entries: Record<string, string>): TechnoRules {
    const section = new IniSection(name);
    for (const [key, value] of Object.entries(entries)) {
        section.set(key, value);
    }
    return new TechnoRules(ObjectType.Building, section, 0, {}, new ArmorRegistry());
}

function infantryRules(name: string, entries: Record<string, string>): TechnoRules {
    const section = new IniSection(name);
    for (const [key, value] of Object.entries(entries)) {
        section.set(key, value);
    }
    return new TechnoRules(ObjectType.Infantry, section, 0, {}, new ArmorRegistry());
}

function makeProduction(buildings: any[], objects: any[] = [], theater = "SNOW") {
    const player = {
        country: { name: "Indigo" },
        buildings: new Set(buildings),
        getOwnedObjects: () => [...buildings, ...objects],
        stolenTech: new Set<number>(),
    };
    const generalRules = {
        genericPrerequisites: new Map<string, string[]>(),
        genericPrerequisiteAlternates: new Map<string, string[]>(),
    };
    const production = new Production(player, 9, { superWeapons: true }, { general: generalRules }, objects, theater);
    (production as any).rules = { general: generalRules };
    return production;
}

describe("Antares Factory.ExplicitOnly", () => {
    function factoryBuilding(name: string, entries: Record<string, string>) {
        const rules = buildingRules(name, entries);
        return {
            name,
            rules,
            factoryTrait: { type: FactoryType.InfantryType },
        };
    }

    test("lets an ordinary factory build any type of its category", () => {
        const factory = factoryBuilding("GAPILE", {});
        const production = makeProduction([factory]);
        const infantry = infantryRules("GI", {});
        expect(production.hasFactoryFor(infantry)).toBe(true);
    });

    test("refuses a type an explicit-only factory does not list", () => {
        const factory = factoryBuilding("GAPILE", { "Factory.ExplicitOnly": "yes" });
        const production = makeProduction([factory]);
        const infantry = infantryRules("GI", {});
        expect(production.hasFactoryFor(infantry)).toBe(false);
    });

    test("allows a type an explicit-only factory lists in BuiltAt", () => {
        const factory = factoryBuilding("GAPILE", { "Factory.ExplicitOnly": "yes" });
        const production = makeProduction([factory]);
        const infantry = infantryRules("GI", { "BuiltAt": "GAPILE" });
        (infantry as any).builtAt = ["GAPILE"];
        expect(production.hasFactoryFor(infantry)).toBe(true);
    });

    test("keeps an ordinary factory working alongside an explicit-only one", () => {
        const explicit = factoryBuilding("GAPILE", { "Factory.ExplicitOnly": "yes" });
        const ordinary = factoryBuilding("YABRCK", {});
        const production = makeProduction([explicit, ordinary]);
        const infantry = infantryRules("GI", {});
        expect(production.hasFactoryFor(infantry)).toBe(true);
    });
});

describe("Antares PrerequisiteOverride", () => {
    test("satisfies the prerequisites when the house owns an override item", () => {
        const production = makeProduction(
            [],
            [{ name: "GACNST" }],
        );
        const infantry = infantryRules("GI", { "Prerequisite": "GAPILE", "PrerequisiteOverride": "GACNST" });
        expect(infantry.prerequisiteOverride).toEqual(["GACNST"]);
        expect(production.meetsPrerequisites(infantry)).toBe(true);
    });

    test("keeps the normal prerequisites when the override is not satisfied", () => {
        const production = makeProduction([], [{ name: "GAPILE" }]);
        const infantry = infantryRules("GI", { "Prerequisite": "GAPILE", "PrerequisiteOverride": "GACNST" });
        expect(production.meetsPrerequisites(infantry)).toBe(true);
    });

    test("fails both lists when neither is satisfied", () => {
        const production = makeProduction([], []);
        const infantry = infantryRules("GI", { "Prerequisite": "GAPILE", "PrerequisiteOverride": "GACNST" });
        expect(production.meetsPrerequisites(infantry)).toBe(false);
    });

    test("leaves a type without the key on its normal prerequisites", () => {
        const production = makeProduction([], [{ name: "GACNST" }]);
        const infantry = infantryRules("GI", { "Prerequisite": "GAPILE" });
        expect(infantry.prerequisiteOverride).toBeUndefined();
        expect(production.meetsPrerequisites(infantry)).toBe(false);
    });
});

describe("Ares override gate order", () => {
    const permitA = {name: "PermitA"};
    const permitB = {name: "PermitB"};
    const blocker = {name: "Blocker"};
    const factory = {name:"Barracks",rules:buildingRules("Barracks",{Factory:"InfantryType",Owner:"Indigo,Ochre"}),factoryTrait:{type:FactoryType.InfantryType}};
    const fixture = (extra:Record<string,string>={}) => infantryRules("Scout", {
        "Owner":"Indigo,Ochre", "Prerequisite":"Lab", "PrerequisiteOverride":"PermitA,PermitB", "TechLevel":"1", ...extra,
    });
    test("one override permit suffices, while an empty override does not grant production", () => {
        expect(makeProduction([factory],[permitA]).meetsPrerequisites(fixture())).toBe(true);
        expect(makeProduction([factory],[permitB]).meetsPrerequisites(fixture())).toBe(true);
        expect(makeProduction([factory]).meetsPrerequisites(fixture({"PrerequisiteOverride":""}))).toBe(false);
        expect(makeProduction([factory],[{name:"Lab"}]).meetsPrerequisites(fixture())).toBe(true);
    });
    test("override does not bypass the negative, required-theater or numbered stolen-tech gates", () => {
        const owned=[permitA,permitB];
        const production=makeProduction([factory],[...owned,blocker]);
        expect(production.meetsPrerequisites(fixture({"Prerequisite.Negative":"Blocker"}))).toBe(false);
        expect(production.meetsPrerequisites(fixture({"Prerequisite.RequiredTheaters":"TEMPERATE"}))).toBe(false);
        const requires=fixture({"Prerequisite.RequiredTheaters":"SNOW","Prerequisite.StolenTechs":"4"});
        expect(production.meetsPrerequisites(requires)).toBe(false);
        production.addStolenTech(4);
        expect(production.meetsPrerequisites(requires)).toBe(true);
    });
    test("honors the override before ordinary house, technology level and legacy stolen-tech checks", () => {
        const production=makeProduction([factory],[permitB]);
        const locked=fixture({"RequiredHouses":"Ochre","TechLevel":"10","RequiresStolenAlliedTech":"yes"});
        expect(production.isAvailableForProduction(locked)).toBe(true);
        expect(makeProduction([factory],[{name:"Lab"}]).isAvailableForProduction(locked)).toBe(false);
        expect(makeProduction([], [permitB]).isAvailableForProduction(locked)).toBe(false);
        expect(production.isAvailableForProduction(fixture({"BuildLimit":"0"}))).toBe(false);
        (production as any).rules.getObjectTechLevelOverride=()=>-1;
        expect(production.isAvailableForProduction(locked)).toBe(false);
    });
});
