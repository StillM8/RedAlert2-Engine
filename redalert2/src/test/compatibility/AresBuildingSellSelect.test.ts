import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";
import { TechnoRules } from "@/game/rules/TechnoRules";
import { SellObjectAction } from "@/game/action/SellObjectAction";
import { SellMode } from "@/gui/screen/game/worldInteraction/SellMode";
import { DockableTrait } from "@/game/gameobject/trait/DockableTrait";

/**
 * Antares `UnitSell` and `MassSelectable`.
 *
 * `UnitSell` decides whether a unit docked inside a building can be sold independently
 * of the structure; it defaults to the building's `UnitRepair` flag.
 * `MassSelectable` decides whether a building joins a multi-selection.
 */

function buildingRules(entries: Record<string, string>): TechnoRules {
    const section = new IniSection("AntaresBuilding");
    for (const [key, value] of Object.entries(entries)) {
        section.set(key, value);
    }
    return new TechnoRules(ObjectType.Building, section, 0, {}, new ArmorRegistry());
}

function makeDockedUnit(dock: any) {
    const dockable = new DockableTrait();
    dockable.dock = dock;
    dock.dockTrait = { occupiesDockTile: () => true };
    return {
        isTechno: () => true,
        isBuilding: () => false,
        isSpawned: true,
        rules: { unsellable: false },
        traits: {
            find: (type: any) => (type === DockableTrait ? dockable : undefined),
        },
        owner: {},
    };
}

describe("Antares UnitSell", () => {
    function isSellable(dockRules: TechnoRules) {
        const dock = { rules: dockRules, owner: {} };
        const unit = makeDockedUnit(dock);
        const game = {
            getWorld: () => ({ hasObjectId: () => true }),
            getObjectById: () => unit,
            areFriendly: () => false,
            sellTrait: { sell: () => undefined },
        };
        const action = new SellObjectAction(game as any);
        (action as any).objectId = 1;
        (action as any).player = unit.owner;
        let sold = false;
        (game.sellTrait as any).sell = () => { sold = true; };
        action.process();
        return sold;
    }

    test("does not sell a docked unit when the building does not allow it", () => {
        const rules = buildingRules({});
        rules.unitSell = false;
        expect(isSellable(rules)).toBe(false);
    });

    test("sells a docked unit when the building allows it", () => {
        const rules = buildingRules({});
        rules.unitSell = true;
        expect(isSellable(rules)).toBe(true);
    });

    test("lets an authored UnitSell override the building's own flag", () => {
        const rules = buildingRules({ "UnitSell": "yes" });
        rules.unitSell = false;
        expect(isSellable(rules)).toBe(true);

        const refused = buildingRules({ "UnitSell": "no" });
        refused.unitSell = true;
        expect(isSellable(refused)).toBe(false);
    });
});

describe("Antares MassSelectable", () => {
    test("keeps a building out of a multi-selection without the key", () => {
        const rules = buildingRules({});
        const selection = rules.aresBuilding?.massSelectable;
        expect(selection).toBeUndefined();
    });

    test("lets a building join a multi-selection when it is mass-selectable", () => {
        const rules = buildingRules({ "MassSelectable": "yes" });
        expect(rules.aresBuilding?.massSelectable).toBe(true);
    });

    test("keeps a building out of a multi-selection when it is explicitly not", () => {
        const rules = buildingRules({ "MassSelectable": "no" });
        expect(rules.aresBuilding?.massSelectable).toBe(false);
    });
});

describe("Antares sell refund", () => {
    test("uses the authored UnitSell for the sell-mode refund check", () => {
        const rules = buildingRules({ "UnitSell": "yes" });
        rules.unitSell = false;
        const dock = { rules, owner: {} };
        const unit = makeDockedUnit(dock);
        const mode = new SellMode(
            { sellTrait: { computeRefundValue: () => 100 } } as any,
            unit.owner,
            {} as any,
            {} as any,
            {} as any,
        );
        expect(mode.isRefundableObject(unit)).toBe(true);
    });

    test("refuses the refund when the building forbids selling its units", () => {
        const rules = buildingRules({ "UnitSell": "no" });
        rules.unitSell = true;
        const dock = { rules, owner: {} };
        const unit = makeDockedUnit(dock);
        const mode = new SellMode(
            { sellTrait: { computeRefundValue: () => 100 } } as any,
            unit.owner,
            {} as any,
            {} as any,
            {} as any,
        );
        expect(mode.isRefundableObject(unit)).toBe(false);
    });
});
