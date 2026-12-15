import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ObjectType } from "@/engine/type/ObjectType";

/**
 * The starting units of a skirmish.
 *
 * The base unit of a country is a construction vehicle, so it is looked up
 * among the vehicles. Looking it up among the buildings finds nothing, and
 * the match cannot start: the engine reports "Missing rules for object" and
 * the game never appears.
 *
 * The check reads the engine's own source, because the defect is in the
 * lookup and the rule types are what the lookup depends on. A test that
 * restated the lookup would not catch it.
 */
describe("the starting units of a skirmish", () => {
    test("the base unit is looked up among the vehicles", () => {
        const sourcePath = resolve(import.meta.dir, "../../game/Game.ts");
        expect(existsSync(sourcePath)).toBe(true);
        const source = readFileSync(sourcePath, "utf8");

        // The base unit of a country is a construction vehicle, so the
        // lookup that finds it has to be a vehicle lookup.
        const lookup = source.match(
            /const mcvRules = this\.rules\.getObject\(mcvName, ObjectType\.(\w+)\)/,
        );
        expect(lookup).not.toBeNull();
        // The source names the rule type, and the enum's key is that name.
        expect(lookup![1]).toBe("Vehicle");
        expect(ObjectType.Vehicle).toBeDefined();
    });

    test("the construction yard of a country is looked up among the buildings", () => {
        const sourcePath = resolve(import.meta.dir, "../../game/Game.ts");
        const source = readFileSync(sourcePath, "utf8");

        // The build constant is a construction yard, so that lookup is a
        // building lookup.
        const lookup = source.match(
            /const unit = this\.rules\.getObject\(unitName, ObjectType\.(\w+)\);\s*\n\s*return unit\.isAvailableTo\(player\.country\)/,
        );
        expect(lookup).not.toBeNull();
        expect(lookup![1]).toBe("Building");
    });
});
