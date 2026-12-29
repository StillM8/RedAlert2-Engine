import { expect, test } from "bun:test";
import { CombatantSidebarModel } from "@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel";
import { SidebarCategory, SidebarItemStatus, SidebarItemTargetType } from "@/gui/screen/game/component/hud/viewmodel/SidebarModel";
import { QueueType } from "@/game/player/production/ProductionQueue";
import { ObjectType } from "@/engine/type/ObjectType";
import { Replay } from "@/network/gamestate/Replay";

import { superWeaponTabBattle as battle, tabSpecialNames as names } from "../helpers/PhobosSuperWeaponTab";

test("the four documented tabs get their own granted special on a real mission sidebar", () => {
    const b = battle();
    try {
        b.step(3); b.rebuild();
        expect(b.specialNames()).toEqual([["North"],["East"],["South"],["West"]]);
        expect(b.model.tabs.map(t => t.flashing)).toEqual([true,true,true,false]);
        for (const [i,name] of names.entries()) {
            b.model.selectTab(i);
            const special = b.model.activeTab.items.find(x => x.target.type === SidebarItemTargetType.Special);
            expect(special.target.rules).toBe(b.local.superWeaponsTrait.get(name).rules);
            expect(special.cameo).toBe(name.toLowerCase()+"icon");
        }
        const hash = b.game.getHash();
        b.model.updateSuperWeapons(); b.model.updateSuperWeapons();
        expect(b.specialNames()).toEqual([["North"],["East"],["South"],["West"]]);
        expect(b.game.getHash()).toBe(hash);
    } finally { b.dispose(); }
});

test("refresh preserves an in-progress production cameo, updates a charging special, and removes only sold grants", () => {
    const b = battle();
    try {
        b.step(3); b.rebuild();
        b.actions.queueForProduction(QueueType.Infantry, ObjectType.Infantry, "MECHANIC", 1);
        b.step(12);
        const infantry = b.model.tabs[SidebarCategory.Infantry];
        b.model.updateFromQueue(b.local.production.getQueue(QueueType.Infantry));
        expect(infantry.items.map(i => i.target.rules.name)).toEqual(["MECHANIC","South"]);
        const mechanic = infantry.items[0], progress = mechanic.progress;
        expect(progress).toBeGreaterThan(0); expect(progress).toBeLessThan(1);
        b.model.updateSuperWeapons();
        expect(infantry.items[0]).toBe(mechanic);
        expect(mechanic.progress).toBe(progress);
        const vehicles = b.model.tabs[SidebarCategory.Vehicles];
        b.model.selectTab(SidebarCategory.Vehicles);
        expect(vehicles.items[0].status).toBe(SidebarItemStatus.Started);
        b.step(100); b.model.updateSuperWeapons();
        expect(vehicles.items[0].status).toBe(SidebarItemStatus.Ready);
        expect(vehicles.items[0].progress).toBe(1); expect(vehicles.flashing).toBe(true);
        const provider = Array.from(b.local.buildings as Set<any>).find(o => o.name === "HUBB");
        b.actions.sellBuilding(provider.id);
        for (let i=0; i<120 && b.game.world.hasObjectId(provider.id); i++) b.step();
        expect(b.game.world.hasObjectId(provider.id)).toBe(false);
        b.model.updateSuperWeapons();
        expect(b.specialNames()).toEqual([["North"],["East"],[],[]]);
        expect(vehicles.disabled).toBe(true); expect(vehicles.flashing).toBe(false);
        expect(b.model.activeTabId).toBe(SidebarCategory.Structures);
        expect(infantry.items[0]).toBe(mechanic);
        b.rebuild(); expect(b.specialNames()).toEqual([["North"],["East"],[],[]]);
    } finally { b.dispose(); }
});

for (const [label,tags,stock] of [
    ["stock with valid tags",["0","1","2","3"],true],
    ["unspecified, invalid, fractional and out-of-range",[undefined,"bad","1.5","4"],false],
    ["out-of-range, percent, empty and trailing text",["-1","200%","","2x"],false],
] as const) test(label + ": no special escapes the original arsenal tab", () => {
    const b = battle(tags, stock);
    try {
        b.step(3); b.rebuild();
        expect(b.specialNames()).toEqual([[],["East","North","South","West"],[],[]]);
        b.model.updateSuperWeapons();
        expect(b.specialNames()).toEqual([[],["East","North","South","West"],[],[]]);
    } finally { b.dispose(); }
});

test("hidden autofire special does not enable its destination tab", () => {
    const b = battle(undefined, false, undefined, true);
    try {
        b.step(3); b.rebuild();
        expect(b.local.superWeaponsTrait.get("West")).toBeDefined();
        expect(b.specialNames()).toEqual([["North"],["East"],["South"],[]]);
        expect(b.model.tabs[SidebarCategory.Vehicles].disabled).toBe(true);
    } finally { b.dispose(); }
});

test("a rebuilt sidebar derives the same tab placement and remaining charge from a cold checkpoint", () => {
    const b = battle(); let cold: ReturnType<typeof battle> | undefined;
    try {
        b.step(12); b.rebuild();
        const state = new Replay(); state.unserialize(b.checkpoint());
        cold = battle(undefined, false, state); cold.step(b.game.currentTick); cold.rebuild();
        expect(cold.specialNames()).toEqual([["North"],["East"],["South"],["West"]]);
        expect(cold.game.getHash()).toBe(b.game.getHash());
        const view = (m: CombatantSidebarModel) => m.tabs.flatMap(t => t.items
            .filter(i => i.target.type === SidebarItemTargetType.Special)
            .map(i => [t.id, i.target.rules.name, i.status, i.progress]));
        expect(view(cold.model)).toEqual(view(b.model));
        cold.step(100); b.step(100); cold.model.updateSuperWeapons(); b.model.updateSuperWeapons();
        expect(view(cold.model)).toEqual(view(b.model));
        expect(cold.game.getHash()).toBe(b.game.getHash());
    } finally { cold?.dispose(); b.dispose(); }
});
