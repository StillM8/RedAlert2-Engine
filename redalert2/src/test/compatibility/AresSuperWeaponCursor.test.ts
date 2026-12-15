import { describe, expect, test } from "bun:test";
import { PointerType } from "@/engine/type/PointerType";
import {
    resolveAresSuperWeaponCursor,
    resolveAresSuperWeaponNoCursor,
} from "@/extensions/ares/AresSuperWeaponCursor";
import { SuperWeaponType } from "@/game/type/SuperWeaponType";
import { IniSection } from "@/data/IniSection";
import { parseAresSuperWeaponDefinition } from "@/extensions/ares/AresSuperWeapons";

/**
 * The cursor a superweapon shows while the player aims it.
 *
 * Ares names the cursor in the superweapon's own section, and the engine
 * resolves the name to the pointer that draws the same shape. The two-stage
 * dependent path uses the dependent's cursor, because the dependent is the
 * weapon that actually lands.
 */

describe("Ares superweapon cursor", () => {
    test("an authored cursor name wins over the vanilla per-type pointer", () => {
        expect(resolveAresSuperWeaponCursor({
            swCursor: "nuke",
            type: SuperWeaponType.ChronoSphere,
        })).toBe(PointerType.Nuke);
    });

    test("without an authored cursor the vanilla per-type pointer is used", () => {
        expect(resolveAresSuperWeaponCursor({ type: SuperWeaponType.ChronoSphere }))
            .toBe(PointerType.Chrono);
        expect(resolveAresSuperWeaponCursor({ type: SuperWeaponType.MultiMissile }))
            .toBe(PointerType.Nuke);
        expect(resolveAresSuperWeaponCursor({ type: SuperWeaponType.LightningStorm }))
            .toBe(PointerType.Storm);
        expect(resolveAresSuperWeaponCursor({ type: SuperWeaponType.ParaDrop }))
            .toBe(PointerType.Para);
    });

    test("a cursor name the engine cannot draw leaves the vanilla pointer", () => {
        expect(resolveAresSuperWeaponCursor({
            swCursor: "CUR_42",
            type: SuperWeaponType.ChronoSphere,
        })).toBe(PointerType.Chrono);
    });

    test("a type with no known pointer has no cursor", () => {
        expect(resolveAresSuperWeaponCursor({})).toBeUndefined();
        expect(resolveAresSuperWeaponCursor(undefined)).toBeUndefined();
    });

    test("the cursor name is matched case-insensitively", () => {
        expect(resolveAresSuperWeaponCursor({ swCursor: "Nuke" })).toBe(PointerType.Nuke);
        expect(resolveAresSuperWeaponCursor({ swCursor: "  nuke  " })).toBe(PointerType.Nuke);
    });

    test("the NoCursor name is used when the weapon cannot be fired", () => {
        expect(resolveAresSuperWeaponNoCursor({ swNoCursor: "nomove" }, PointerType.Nuke))
            .toBe(PointerType.NoMove);
    });

    test("without an authored NoCursor the enabled pointer is kept", () => {
        expect(resolveAresSuperWeaponNoCursor({}, PointerType.Nuke)).toBe(PointerType.Nuke);
        expect(resolveAresSuperWeaponNoCursor({}, undefined)).toBeUndefined();
    });
});

describe("Ares superweapon cursor parsing", () => {
    test("parses the Cursor and NoCursor keys", () => {
        const section = new IniSection("MOBlast");
        section.set("Type", "GenericWarhead");
        section.set("Cursor", "nuke");
        section.set("NoCursor", "nomove");
        const definition = parseAresSuperWeaponDefinition(section)!;
        expect(definition.swCursor).toBe("nuke");
        expect(definition.swNoCursor).toBe("nomove");
    });

    test("the SW. spelling is accepted as an alias", () => {
        const section = new IniSection("MOBlast");
        section.set("Type", "GenericWarhead");
        section.set("SW.Cursor", "storm");
        section.set("SW.NoCursor", "nomove");
        const definition = parseAresSuperWeaponDefinition(section)!;
        expect(definition.swCursor).toBe("storm");
        expect(definition.swNoCursor).toBe("nomove");
    });

    test("a content that names no cursor has none", () => {
        const section = new IniSection("MOBlast");
        section.set("Type", "GenericWarhead");
        const definition = parseAresSuperWeaponDefinition(section)!;
        expect(definition.swCursor).toBeUndefined();
        expect(definition.swNoCursor).toBeUndefined();
    });
});
