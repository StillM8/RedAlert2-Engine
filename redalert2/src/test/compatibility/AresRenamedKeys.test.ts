import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { WarheadRules } from "@/game/rules/WarheadRules";
import { TechnoRules } from "@/game/rules/TechnoRules";
import { ObjectType } from "@/engine/type/ObjectType";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";

/**
 * The Ares warhead and techno type keys the engine read under another name.
 *
 * Ares names the key that destroys a wall `BridgeAbsoluteDestroyer`, and the
 * engine calls it `WallAbsoluteDestroyer`. Ares lets a type name the voice
 * it plays when it is lost, and the engine used the retail line for every
 * type.
 */
describe("the Ares keys the engine read under another name", () => {
    /** The warhead rules for a section. */
    function warheadRules(section: IniSection): WarheadRules {
        return new WarheadRules(section as any, new ArmorRegistry());
    }

    test("a warhead that names BridgeAbsoluteDestroyer destroys the walls it hits", () => {
        const section = new IniSection("W");
        section.set("BridgeAbsoluteDestroyer", "yes");
        expect(warheadRules(section).wallAbsoluteDestroyer).toBe(true);
    });

    test("a warhead that names the engine's own key still works", () => {
        const section = new IniSection("W");
        section.set("WallAbsoluteDestroyer", "yes");
        expect(warheadRules(section).wallAbsoluteDestroyer).toBe(true);
    });

    test("a warhead that names neither leaves the walls alone", () => {
        const section = new IniSection("W");
        expect(warheadRules(section).wallAbsoluteDestroyer).toBe(false);
    });

    test("a type names the voice it plays when it is lost", () => {
        const section = new IniSection("E1");
        section.set("EVA.Lost", "EVA_MyUnitLost");
        const rules = new TechnoRules(
            ObjectType.Infantry,
            section,
            0,
            {} as any,
            new ArmorRegistry(),
        );
        expect(rules.evaLost).toBe("EVA_MyUnitLost");
    });

    test("a type that names no line keeps the retail one", () => {
        const section = new IniSection("E1");
        const rules = new TechnoRules(
            ObjectType.Infantry,
            section,
            0,
            {} as any,
            new ArmorRegistry(),
        );
        expect(rules.evaLost).toBeUndefined();
    });
});
