import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";
import { TechnoRules } from "@/game/rules/TechnoRules";
import { SoundHandler } from "@/gui/screen/game/SoundHandler";
import { EventType } from "@/game/event/EventType";
import { DockTrait } from "@/game/gameobject/trait/DockTrait";
import { RepairOrder } from "@/game/order/RepairOrder";
import { AresFakeBuildingTrait } from "@/game/gameobject/trait/AresFakeBuildingTrait";
import { AresProduceCashEvent } from "@/game/event/AresProduceCashEvent";
import { OilDerrickTrait } from "@/game/gameobject/trait/OilDerrickTrait";

/**
 * Antares BuildingType keys consumed by the presentation and order paths.
 */

function buildingRules(entries: Record<string, string>): TechnoRules {
    const section = new IniSection("AntaresBuilding");
    for (const [key, value] of Object.entries(entries)) {
        section.set(key, value);
    }
    return new TechnoRules(ObjectType.Building, section, 0, {}, new ArmorRegistry());
}

describe("Antares LostEvaEvent and Message.*", () => {
    function makeHandler(player: any) {
        const eva: string[] = [];
        const messages: { text: string; color: any }[] = [];
        const handler = new SoundHandler(
            {},
            { playEffect: () => undefined },
            { play: (name: string) => eva.push(name) },
            {},
            {},
            { addSystemMessage: (text: string, color: any) => messages.push({ text, color }) },
            {},
            player,
        );
        return { handler, eva, messages };
    }

    function captureEvent(rules: TechnoRules, oldOwner: any, newOwner: any, localPlayer: any) {
        const { handler, eva, messages } = makeHandler(localPlayer);
        (handler as any).handleBuildingCaptureEvent({
            type: EventType.BuildingCapture,
            target: {
                rules,
                owner: newOwner,
                isBuilding: () => true,
            },
            oldOwner,
        });
        return { eva, messages };
    }

    test("plays the lost EVA event and the lost message for the losing house", () => {
        const rules = buildingRules({
            "LostEvaEvent": "EVA_TechBuildingLost",
            "Message.Lost": "TXT_BuildingLost",
        });
        const localPlayer = { color: "red" };
        const { eva, messages } = captureEvent(
            rules,
            localPlayer,
            { color: "blue" },
            localPlayer,
        );
        expect(eva).toEqual(["EVA_TechBuildingLost"]);
        expect(messages.map(message => message.text)).toEqual(["TXT_BuildingLost"]);
    });

    test("plays the capture message for the capturing house", () => {
        const rules = buildingRules({ "Message.Capture": "TXT_BuildingCaptured" });
        const localPlayer = { color: "red" };
        const { eva, messages } = captureEvent(
            rules,
            { color: "blue" },
            localPlayer,
            localPlayer,
        );
        expect(eva).toEqual([]);
        expect(messages.map(message => message.text)).toEqual(["TXT_BuildingCaptured"]);
    });

    test("stays silent for a building that authors neither", () => {
        const rules = buildingRules({});
        const localPlayer = { color: "red" };
        const { eva, messages } = captureEvent(
            rules,
            localPlayer,
            localPlayer,
            localPlayer,
        );
        expect(eva).toEqual([]);
        expect(messages).toEqual([]);
    });
});

describe("Antares EngineerRepairable", () => {
    function makeOrder(rules: TechnoRules) {
        const order = new RepairOrder({} as any);
        (order as any).target = {
            obj: {
                rules,
                healthTrait: { health: 50 },
                isDestroyed: false,
                isBuilding: () => true,
            },
        };
        return order;
    }

    test("keeps a repairable building repairable without the key", () => {
        const rules = buildingRules({});
        rules.repairable = true;
        expect(makeOrder(rules).isAllowed()).toBe(true);
    });

    test("refuses a building that is explicitly not engineer-repairable", () => {
        const rules = buildingRules({ "EngineerRepairable": "no" });
        rules.repairable = true;
        expect(makeOrder(rules).isAllowed()).toBe(false);
    });

    test("allows a building that is explicitly engineer-repairable", () => {
        const rules = buildingRules({ "EngineerRepairable": "yes" });
        rules.repairable = false;
        expect(makeOrder(rules).isAllowed()).toBe(true);
    });
});

describe("Antares DockUnloadCell and DockUnloadFacing", () => {
    function makeDock(rules: TechnoRules) {
        const building = {
            name: "REFINERY",
            rules,
            tile: { rx: 10, ry: 20 },
            position: { getMapPosition: () => ({ x: 0, y: 0 }) },
        };
        const tiles = {
            getByMapCoords: (x: number, y: number) => ({ rx: x, ry: y }),
        };
        const trait = new DockTrait(building as any, tiles as any, 1, [{ x: 0, z: 0 }]);
        return { trait, building };
    }

    test("has no authored unload cell without the key", () => {
        const { trait } = makeDock(buildingRules({}));
        expect(trait.getDockUnloadCell()).toBeUndefined();
        expect(trait.getDockUnloadTile()).toBeUndefined();
    });

    test("resolves the authored unload cell against the building anchor", () => {
        const { trait } = makeDock(buildingRules({ "DockUnloadCell": "2,3" }));
        expect(trait.getDockUnloadCell()).toEqual({ x: 2, y: 3 });
        expect(trait.getDockUnloadTile()).toEqual({ rx: 12, ry: 23 });
    });

    test("uses the Antares default facing without the key", () => {
        const { trait } = makeDock(buildingRules({}));
        expect(trait.getDockUnloadFacing()).toBe(270);
    });

    test("uses the authored unload facing", () => {
        const { trait } = makeDock(buildingRules({ "DockUnloadFacing": "0" }));
        expect(trait.getDockUnloadFacing()).toBe(0);
    });
});

describe("Antares Fake", () => {
    test("removes the decoy once an enemy house discovers it", () => {
        const rules = buildingRules({ "Fake": "yes" });
        const unspawned: any[] = [];
        const building = {
            rules,
            owner: { isNeutral: false },
            isDestroyed: false,
            isDisposed: false,
            isSpawned: true,
            isBuilding: () => true,
            dispose: () => undefined,
        };
        const world = {
            events: {
                subscribe: () => () => undefined,
            },
            unspawnObject: (object: any) => unspawned.push(object),
        };
        const trait = new AresFakeBuildingTrait(building as any, world as any);
        // The trait reacts to the discovery event through the event bus.
        const handler = (trait as any).handleDiscovery.bind(trait);
        handler({
            type: EventType.ObjectDiscovered,
            target: building,
            player: { isNeutral: false },
        });
        expect(unspawned).toEqual([building]);
    });

    test("keeps the decoy when its own house looks at it", () => {
        const rules = buildingRules({ "Fake": "yes" });
        const unspawned: any[] = [];
        const owner = { isNeutral: false };
        const building = {
            rules,
            owner,
            isDestroyed: false,
            isDisposed: false,
            isSpawned: true,
            isBuilding: () => true,
            dispose: () => undefined,
        };
        const world = {
            events: { subscribe: () => () => undefined },
            unspawnObject: (object: any) => unspawned.push(object),
            areFriendly: () => true,
        };
        const trait = new AresFakeBuildingTrait(building as any, world as any);
        (trait as any).handleDiscovery({
            type: EventType.ObjectDiscovered,
            target: building,
            player: owner,
        });
        expect(unspawned).toEqual([]);
    });
});

describe("Antares ProduceCashDisplay", () => {
    test("publishes the payout for a building that asks for the display", () => {
        const dispatched: any[] = [];
        const world = {
            events: { dispatch: (event: any) => dispatched.push(event) },
        };
        const rules = buildingRules({ "ProduceCashDisplay": "yes" });
        const building = {
            rules,
            owner: { credits: 0 },
            isDestroyed: false,
        };
        const oilDerrick = new OilDerrickTrait() as any;
        oilDerrick.displayCash(building, world, 250);
        expect(dispatched.length).toBe(1);
        expect(dispatched[0]).toBeInstanceOf(AresProduceCashEvent);
        expect(dispatched[0].amount).toBe(250);
    });

    test("publishes nothing for a building without the display flag", () => {
        const dispatched: any[] = [];
        const world = {
            events: { dispatch: (event: any) => dispatched.push(event) },
        };
        const rules = buildingRules({});
        const building = {
            rules,
            owner: { credits: 0 },
            isDestroyed: false,
        };
        const oilDerrick = new OilDerrickTrait() as any;
        oilDerrick.displayCash(building, world, 250);
        expect(dispatched).toEqual([]);
    });
});
