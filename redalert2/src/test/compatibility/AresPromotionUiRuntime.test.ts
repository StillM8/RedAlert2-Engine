import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import { TechnoRules } from "@/game/rules/TechnoRules";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { applyAresPromotionTypeConversion } from "@/extensions/ares/AresPromotionTypeConversion";
import { applyAresUiColors, ARES_UI_COLOR_CSS_VARIABLES } from "@/gui/AresUiColors";
import { parseAresUiColorRules } from "@/extensions/ares/AresUiSettings";

/**
 * Runtime integration for the Antares promotion conversion and the interface
 * colours.
 */
describe("Ares promotion and interface runtime", () => {
    test("the promotion conversion replaces the unit with the authored type", () => {
        const section = new IniSection("Promoting");
        section.set("Promote.VeteranType", "VeteranTank");
        section.set("Promote.VeteranExperience", "100");
        const rules = new TechnoRules(ObjectType.Vehicle, section, 0, {});

        const replacement: any = {
            name: "VeteranTank",
            rules: { name: "VeteranTank", type: ObjectType.Vehicle },
            healthTrait: { health: 100 },
            veteranTrait: { xp: 0, gainXP: (amount: number) => { replacement.veteranTrait.xp += amount; } },
            unitOrderTrait: { addTask: () => undefined },
        };
        const original: any = {
            name: "Tank",
            rules,
            tile: { rx: 1, ry: 1, z: 0 },
            owner: { name: "Player" },
            position: { getMapPosition: () => ({ x: 0, y: 0, z: 0 }), subCell: 0 },
            direction: 90,
            purchaseValue: 500,
            healthTrait: { health: 100 },
            unitOrderTrait: { getTasks: () => [] },
            dispose: () => undefined,
        };
        const gameManager: any = {
            rules: {
                infantryRules: new Map(),
                vehicleRules: new Map([["VeteranTank", replacement.rules]]),
                aircraftRules: new Map(),
            },
            unspawnObject: () => undefined,
            createUnitForPlayer: () => replacement,
            changeObjectOwner: () => undefined,
            getUnitSelection: () => undefined,
            spawnObject: () => undefined,
        };

        const result = applyAresPromotionTypeConversion(original, gameManager, VeteranLevel.Veteran);
        expect(result.converted).toBe(true);
        expect(result.replacement).toBe(replacement);
        // The authored experience is granted on top of the unit's own.
        expect(result.experience).toBe(100);
    });

    test("a promotion without an authored type converts nothing", () => {
        const rules = new TechnoRules(ObjectType.Vehicle, new IniSection("Vanilla"), 0, {});
        const original: any = { name: "Tank", rules };
        const gameManager: any = { rules: { infantryRules: new Map(), vehicleRules: new Map(), aircraftRules: new Map() } };

        const result = applyAresPromotionTypeConversion(original, gameManager, VeteranLevel.Veteran);
        expect(result.converted).toBe(false);
        expect(result.experience).toBe(0);
    });

    test("the interface colours are published as CSS custom properties", () => {
        const section = new IniSection("UISettings");
        section.set("Color.Border1", "0x112233");
        section.set("Color.Selection", "0x445566");
        const colors = parseAresUiColorRules(section as any);

        const published = applyAresUiColors(colors, undefined);
        expect(published[ARES_UI_COLOR_CSS_VARIABLES.border1]).toBe("rgb(17, 34, 51)");
        expect(published[ARES_UI_COLOR_CSS_VARIABLES.selection]).toBe("rgb(68, 85, 102)");
    });

    test("without authored colours nothing is published", () => {
        expect(applyAresUiColors(undefined, undefined)).toEqual({});
    });
});
