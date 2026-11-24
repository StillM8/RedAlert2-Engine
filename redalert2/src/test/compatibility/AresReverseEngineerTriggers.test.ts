import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { TriggerReader } from "@/data/map/trigger/TriggerReader";
import { TagRepeatType } from "@/data/map/tag/TagRepeatType";
import { ObjectType } from "@/engine/type/ObjectType";
import { AresReverseEngineeringEvent } from "@/game/event/AresReverseEngineeringEvent";
import { EventType } from "@/game/event/EventType";
import { Rules } from "@/game/rules/Rules";
import { TriggerConditionFactory } from "@/game/trigger/TriggerConditionFactory";
import { TriggerManager } from "@/game/trigger/TriggerManager";
import { isPersistentTriggerEvent, isTemporalTriggerEvent } from "@/game/trigger/TriggerCondition";

function section(name: string, entries: Record<string, string> = {}): IniSection {
    const result = new IniSection(name);
    for (const [key, value] of Object.entries(entries)) result.set(key, value);
    return result;
}

function managerWith(instances: any[], events: any[] = []): any {
    const manager = Object.create(TriggerManager.prototype) as any;
    manager.pendingGameEvents = events;
    manager.triggerInstances = new Map(instances.map((instance) => [instance.trigger.id, instance]));
    manager.targetsByTag = new Map();
    manager.tagRuntimes = new Map();
    manager.pendingTagDestructions = new Set();
    manager.pendingSemiDetachments = new Map();
    manager.springingTags = new Set();
    manager.allowWinHolds = new Map();
    manager.executorFactory = { create: () => ({ execute: () => undefined }) };
    return manager;
}

function instance(trigger: any, conditions: any[]): any {
    return {
        trigger,
        conditions,
        targets: [],
        remainingTargets: new Set(),
        disabled: false,
        finished: false,
        eventMarks: new Set(),
        markedForDestruction: false,
    };
}

describe("Ares reverse-engineering trigger events", () => {
    test("Ares techno type IDs use the global list across category-local index collisions", () => {
        const rules = Object.create(Rules.prototype) as any;
        rules.buildingTypes = new Map([[0, "B0"], [1, "B1"]]);
        rules.infantryTypes = new Map([[0, "I0"], [1, "I1"]]);
        rules.vehicleTypes = new Map([[0, "V0"], [1, "V1"]]);
        rules.aircraftTypes = new Map([[0, "A0"]]);
        rules.getObject = (name: string, type: ObjectType) => ({ name, type });

        expect(rules.getTechnoByIndex(0)).toEqual({ name: "B0", type: ObjectType.Building });
        expect(rules.getTechnoByIndex(2)).toEqual({ name: "I0", type: ObjectType.Infantry });
        expect(rules.getTechnoByIndex(4)).toEqual({ name: "V0", type: ObjectType.Vehicle });
        expect(rules.getTechnoByIndex(6)).toEqual({ name: "A0", type: ObjectType.Aircraft });
        expect(() => rules.getTechnoByIndex(7)).toThrow(/not found/);
    });

    test("TriggerReader recognizes event IDs 78, 79, and 80 with their parameters", () => {
        const result = new TriggerReader().read(
            section("Triggers", { T: "Allied,,Test,0,1,1,1,0" }),
            section("Events", { T: "3,78,2,0,9,79,0,0,80,2,0,7" }),
            section("Actions"),
            [{ id: "tag", triggerId: "T", repeatType: 0, name: "Test" }],
        );

        expect(result.unknownEventTypes.size).toBe(0);
        expect(result.triggers[0].events.map((event) => event.type)).toEqual([78, 79, 80]);
        expect(result.triggers[0].events[0].params).toEqual([2, "0", "9"]);
        expect(result.triggers[0].events[2].params).toEqual([2, "0", "7"]);
    });

    test("event 78 follows the trigger house's output plan and is situational", () => {
        const output = { name: "ARCH", index: 9 };
        const plans = new Set(["ARCH"]);
        const player = {
            name: "Player",
            country: { id: "Alpha", name: "Alpha" },
            production: { hasReverseEngineeredPlan: (type: any) => plans.has(type.name) },
        };
        const context = {
            getAllPlayers: () => [player],
            rules: {
                getTechnoByIndex: (index: number) => {
                    if (index === 9) return output;
                    throw new Error("unknown type ID");
                },
            },
        };
        const event = { type: TriggerEventType.ReverseEngineered, eventIndex: 0, params: [2, "0", "9"] };
        const condition = new TriggerConditionFactory().create(event, { houseName: "Alpha" });
        condition.init(context);

        expect(isTemporalTriggerEvent(event)).toBe(false);
        expect(isPersistentTriggerEvent(event)).toBe(false);
        expect(condition.check(context, [])).toBe(true);
        plans.clear();
        expect(condition.check(context, [])).toBe(false);

        const buildingOutput = { name: "ARCH_BUILDING", index: 15 };
        plans.add(buildingOutput.name);
        const buildingContext = {
            getAllPlayers: () => [player],
            rules: {
                getTechnoByIndex: (index: number) => {
                    if (index === 15) return buildingOutput;
                    throw new Error("unknown type ID");
                },
            },
        };
        const buildingEvent = { type: TriggerEventType.ReverseEngineered, eventIndex: 0, params: [2, "0", "15"] };
        const buildingCondition = new TriggerConditionFactory().create(buildingEvent, { houseName: "Alpha" });
        buildingCondition.init(buildingContext);
        expect(buildingCondition.check(buildingContext, [])).toBe(true);
    });

    test("events 79 and 80 match the reversing building, house, and original source type", () => {
        const facility = {};
        const victimType = { name: "VEHICLE", type: ObjectType.Vehicle, index: 1 };
        const victim = { rules: victimType };
        const owner = { name: "Player", country: { id: "Alpha" } };
        const context = {
            getAllPlayers: () => [owner],
            rules: {
                getMultiplayerCountries: () => [{ id: "Alpha" }],
                getTechnoByIndex: (index: number) => {
                    if (index === 7) return victimType;
                    throw new Error("unknown type ID");
                },
            },
        };
        const trigger = { houseName: "Alpha" };
        const factory = new TriggerConditionFactory();
        const anythingEvent = { type: TriggerEventType.ReverseEngineersAnything, eventIndex: 1, params: [0, "0"] };
        const typeEvent = { type: TriggerEventType.ReverseEngineersType, eventIndex: 0, params: [2, "0", "7"] };
        const anything = factory.create(anythingEvent, trigger);
        const byType = factory.create(typeEvent, trigger);
        anything.init(context);
        byType.init(context);
        anything.setTargets([facility]);
        byType.setTargets([facility]);
        const facilityOwner = { name: "FacilityOwner" };
        const sourceEvent = new AresReverseEngineeringEvent("type", facilityOwner, facility, victim);
        const generalEvent = new AresReverseEngineeringEvent("anything", facilityOwner, facility, victim);

        // Events 79/80 are attached-building events with no house parameter;
        // the map trigger's house need not be the facility owner.
        expect(anything.check(context, [generalEvent])).toBe(true);
        expect(byType.check(context, [sourceEvent])).toBe(true);
        expect(byType.check(context, [new AresReverseEngineeringEvent(
            "type", owner, facility, { rules: { name: "INFANTRY", type: ObjectType.Infantry, index: 1 } },
        )])).toBe(false);
        expect(byType.check(context, [new AresReverseEngineeringEvent(
            "type", owner, {}, victim,
        )])).toBe(false);
        expect(isPersistentTriggerEvent(anythingEvent)).toBe(true);
        expect(isPersistentTriggerEvent(typeEvent)).toBe(true);
    });

    test("event 80 runs before event 79 and can consume a volatile tag first", () => {
        const tag = { id: "shared", lifetime: TagRepeatType.Volatile };
        const order: string[] = [];
        const genericEvent = { type: TriggerEventType.ReverseEngineersAnything, eventIndex: 0 };
        const specificEvent = { type: TriggerEventType.ReverseEngineersType, eventIndex: 0 };
        const genericTrigger = { id: "generic", tag, events: [genericEvent], actions: [] };
        const specificTrigger = { id: "specific", tag, events: [specificEvent], actions: [] };
        const generic = instance(genericTrigger, [{ event: genericEvent, check: () => { order.push("79"); return true; } }]);
        const specific = instance(specificTrigger, [{ event: specificEvent, check: () => { order.push("80"); return true; } }]);
        const manager = managerWith(
            [generic, specific],
            [
                new AresReverseEngineeringEvent("type", {}, {}, {}),
                new AresReverseEngineeringEvent("anything", {}, {}, {}),
            ],
        );

        manager.update({ difficulty: "normal" });

        expect(order).toEqual(["80"]);
    });

    test("event 85 runs before event 7 and can consume a volatile tag first", () => {
        const tag = { id: "destroy-order", lifetime: TagRepeatType.Volatile };
        const order: string[] = [];
        const genericEvent = { type: TriggerEventType.DestroyedByAny, eventIndex: 0 };
        const specificEvent = { type: TriggerEventType.DestroyedByHouse, eventIndex: 0 };
        const genericTrigger = { id: "generic-destroy", tag, events: [genericEvent], actions: [] };
        const specificTrigger = { id: "specific-destroy", tag, events: [specificEvent], actions: [] };
        const generic = instance(genericTrigger, [{ event: genericEvent, check: () => { order.push("7"); return true; } }]);
        const specific = instance(specificTrigger, [{ event: specificEvent, check: () => { order.push("85"); return true; } }]);
        const manager = managerWith(
            [generic, specific],
            [{ type: EventType.ObjectDestroy, target: { isTechno: () => true }, attackerInfo: { player: {} } }],
        );

        manager.update({ difficulty: "normal" });

        expect(order).toEqual(["85"]);
    });

    test("persistent 79/80 event marks survive volatile trigger updates", () => {
        const event = { type: TriggerEventType.ReverseEngineersType, eventIndex: 0, params: [2, "0", "7"] };
        const condition = {
            event,
            check: (_context: any, events: any[]) => events.some((entry) => entry.kind === "type"),
        };
        const gate = {
            event: { type: TriggerEventType.NoEvent, eventIndex: 1 },
            check: (context: any) => context.open,
        };
        const trigger = { id: "remember", events: [event, gate.event], actions: [] };
        const instanceState = instance(trigger, [condition, gate]);
        const manager = managerWith([instanceState], [new AresReverseEngineeringEvent("type", {}, {}, {})]);

        manager.update({ difficulty: "normal", open: false });
        expect(instanceState.finished).toBe(false);
        expect([...instanceState.eventMarks]).toEqual([0]);

        manager.update({ difficulty: "normal", open: true });
        expect(instanceState.finished).toBe(true);
    });

    test("one trigger can accumulate event 80 before event 79 while another condition waits", () => {
        const tag = { id: "combined", lifetime: TagRepeatType.Volatile };
        const facility = {};
        const owner = { name: "FacilityOwner" };
        const sourceRules = { name: "SOURCE", type: ObjectType.Vehicle, index: 7 };
        const source = { rules: sourceRules };
        const specificEvent = { type: TriggerEventType.ReverseEngineersType, eventIndex: 0, params: [2, "0", "7"] };
        const genericEvent = { type: TriggerEventType.ReverseEngineersAnything, eventIndex: 1, params: [0, "0"] };
        const gateEvent = { type: TriggerEventType.NoEvent, eventIndex: 2 };
        const trigger = { id: "combined", houseName: "TriggerHouse", tag, events: [genericEvent, specificEvent, gateEvent], actions: [] };
        const factory = new TriggerConditionFactory();
        const specific = factory.create(specificEvent, trigger);
        const generic = factory.create(genericEvent, trigger);
        specific.setTargets([facility]);
        generic.setTargets([facility]);
        const gate = { event: gateEvent, check: (context: any) => context.open };
        const state = instance(trigger, [generic, specific, gate]);
        state.targets = [facility];
        const manager = managerWith([state], [new AresReverseEngineeringEvent("type", owner, facility, source)]);
        const context = {
            difficulty: "normal",
            open: false,
            rules: { getTechnoByIndex: (index: number) => index === 7 ? sourceRules : undefined },
        };

        manager.update(context);
        expect(state.finished).toBe(false);
        expect([...state.eventMarks].sort()).toEqual([0]);

        manager.pendingGameEvents = [new AresReverseEngineeringEvent("anything", owner, facility, source)];
        context.open = true;
        manager.update(context);
        expect(state.finished).toBe(true);
        expect([...state.eventMarks].sort()).toEqual([0, 1]);
    });
});
