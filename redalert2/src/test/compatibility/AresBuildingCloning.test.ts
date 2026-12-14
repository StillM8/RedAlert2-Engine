import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";
import { TechnoRules } from "@/game/rules/TechnoRules";
import { FactoryTrait } from "@/game/gameobject/trait/FactoryTrait";
import { FactoryType } from "@/game/rules/TechnoRules";

/**
 * Antares `CloningFacility` and `Factory.ExplicitOnly`.
 *
 * Antares clones the *produced* type, not the facility: the produced type
 * carries `Cloneable`, `ClonedAt` and `ClonedAs`, and the facility carries
 * `CloningFacility=yes`.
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

describe("Antares CloningFacility", () => {
    function makeWorld(created: any[]) {
        return {
            rules: {
                getObject: (name: string, type: any) =>
                    infantryRules(name, {}),
            },
            createUnitForPlayer: (rules: any) => {
                const unit = {
                    rules,
                    isInfantry: () => true,
                    position: { subCell: 0 },
                    unitOrderTrait: { addTaskNext: () => undefined },
                    direction: 270,
                };
                created.push(unit);
                return unit;
            },
            spawnObject: () => undefined,
            map: { tiles: { getByMapCoords: () => ({ rx: 0, ry: 0 }) } },
        } as any;
    }

    function makeFacility(name: string, cloning: boolean, owner?: any) {
        const rules = buildingRules(name, cloning ? { "CloningFacility": "yes" } : {});
        return {
            name,
            rules,
            owner: owner ?? { buildings: new Set<any>(), credits: 0 },
            factoryTrait: {
                type: FactoryType.InfantryType,
                status: 0,
                deliveringUnit: undefined,
                produceGroundUnitAt: () => undefined,
            },
            rallyTrait: { getRallyPoint: () => undefined },
            getFoundation: () => ({ width: 2, height: 2 }),
            tile: { rx: 0, ry: 0 },
        };
    }

    test("clones a produced unit into a cloning facility", () => {
        const created: any[] = [];
        const owner = { buildings: new Set<any>(), credits: 0 };
        const facility = makeFacility("CLONEFAC", true, owner);
        const factory = makeFacility("GAPILE", false, owner);
        owner.buildings.add(facility);
        owner.buildings.add(factory);

        const trait = new FactoryTrait(FactoryType.InfantryType, false);
        const produced = infantryRules("GI", {});
        (produced as any).cloneable = true;
        (produced as any).clonedAt = [];
        (produced as any).clonedAs = undefined;

        (trait as any).produceAresClones(factory, { rules: produced }, makeWorld(created));
        expect(created.length).toBe(1);
    });

    test("does not clone when the produced type is not cloneable", () => {
        const created: any[] = [];
        const facility = makeFacility("CLONEFAC", true);
        const factory = makeFacility("GAPILE", false);
        facility.owner.buildings.add(facility);
        facility.owner.buildings.add(factory);

        const trait = new FactoryTrait(FactoryType.InfantryType, false);
        const produced = infantryRules("GI", {});
        (produced as any).cloneable = false;

        (trait as any).produceAresClones(factory, { rules: produced }, makeWorld(created));
        expect(created.length).toBe(0);
    });

    test("does not clone when the facility does not opt in", () => {
        const created: any[] = [];
        const owner = { buildings: new Set<any>(), credits: 0 };
        const facility = makeFacility("CLONEFAC", false, owner);
        const factory = makeFacility("GAPILE", false, owner);
        owner.buildings.add(facility);
        owner.buildings.add(factory);

        const trait = new FactoryTrait(FactoryType.InfantryType, false);
        const produced = infantryRules("GI", {});
        (produced as any).cloneable = true;

        (trait as any).produceAresClones(factory, { rules: produced }, makeWorld(created));
        expect(created.length).toBe(0);
    });

    test("only the facilities named in ClonedAt clone the type", () => {
        const created: any[] = [];
        const owner = { buildings: new Set<any>(), credits: 0 };
        const named = makeFacility("CLONEFAC", true, owner);
        const other = makeFacility("OTHERFAC", true, owner);
        const factory = makeFacility("GAPILE", false, owner);
        owner.buildings.add(named);
        owner.buildings.add(other);
        owner.buildings.add(factory);

        const trait = new FactoryTrait(FactoryType.InfantryType, false);
        const produced = infantryRules("GI", {});
        (produced as any).cloneable = true;
        (produced as any).clonedAt = ["CLONEFAC"];
        (produced as any).clonedAs = undefined;

        (trait as any).produceAresClones(factory, { rules: produced }, makeWorld(created));
        expect(created.length).toBe(1);
    });

    test("cancels the clone when the substitute type has a different category", () => {
        const created: any[] = [];
        const owner = { buildings: new Set<any>(), credits: 0 };
        const facility = makeFacility("CLONEFAC", true, owner);
        const factory = makeFacility("GAPILE", false, owner);
        owner.buildings.add(facility);
        owner.buildings.add(factory);

        const trait = new FactoryTrait(FactoryType.InfantryType, false);
        const produced = infantryRules("GI", {});
        (produced as any).cloneable = true;
        (produced as any).clonedAt = [];
        (produced as any).clonedAs = "SOVTANK";

        const world = makeWorld(created);
        // The substitute is a vehicle, so the clone is cancelled.
        world.rules.getObject = () => buildingRules("SOVTANK", {});
        (trait as any).produceAresClones(factory, { rules: produced }, world);
        expect(created.length).toBe(0);
    });
});
