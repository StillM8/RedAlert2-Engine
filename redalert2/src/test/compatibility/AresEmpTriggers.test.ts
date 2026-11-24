import { describe, expect, test } from "bun:test";
import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { AresEmpStateChangeEvent } from "@/game/event/AresEmpStateChangeEvent";
import { AresSpotlightDiscoveryEvent } from "@/game/event/AresSpotlightDiscoveryEvent";
import { AresDriverKilledEvent } from "@/game/event/AresDriverKilledEvent";
import { AresAbductionEvent } from "@/game/event/AresAbductionEvent";
import { AresSuperWeaponDeactivateEvent } from "@/game/event/AresSuperWeaponDeactivateEvent";
import { EnterObjectEvent } from "@/game/event/EnterObjectEvent";
import { EventType } from "@/game/event/EventType";
import { SuperWeaponActivateEvent } from "@/game/event/SuperWeaponActivateEvent";
import { TriggerConditionFactory } from "@/game/trigger/TriggerConditionFactory";
import { isPersistentTriggerEvent, isTemporalTriggerEvent, canRememberTriggerEvent } from "@/game/trigger/TriggerCondition";
import { TriggerManager } from "@/game/trigger/TriggerManager";

function managerWith(instances: any[], events: any[]): any {
    const manager = Object.create(TriggerManager.prototype) as any;
    manager.pendingGameEvents = events;
    manager.triggerInstances = new Map(instances.map(instance => [instance.trigger.id, instance]));
    manager.targetsByTag = new Map();
    manager.tagRuntimes = new Map();
    manager.pendingTagDestructions = new Set();
    manager.pendingSemiDetachments = new Map();
    manager.springingTags = new Set();
    manager.allowWinHolds = new Map();
    manager.executorFactory = { create: () => ({ execute: () => undefined }) };
    return manager;
}

function triggerInstance(event: any, condition: any): any {
    const trigger = { id: `trigger-${event.type}`, events: [event], actions: [], tag: { id: "shared", lifetime: 0 } };
    return {
        trigger,
        conditions: [condition],
        targets: condition.targets,
        remainingTargets: new Set(),
        disabled: false,
        finished: false,
        eventMarks: new Set(),
        markedForDestruction: false,
    };
}

describe("Ares EMP trigger events", () => {
    test("events 62–65 are incidental, non-persistent transitions", () => {
        for (const type of [62, 63, 64, 65]) {
            const event = { type, params: [0, "Soviets"] };
            expect(isTemporalTriggerEvent(event)).toBe(true);
            expect(isPersistentTriggerEvent(event)).toBe(false);
            expect(canRememberTriggerEvent(event)).toBe(false);
        }
    });

    test("events 67/68 persist after the driver-killed incident", () => {
        for (const type of [67, 68]) {
            const event = { type, params: [0, "Soviets"] };
            expect(isTemporalTriggerEvent(event)).toBe(true);
            expect(isPersistentTriggerEvent(event)).toBe(true);
            expect(canRememberTriggerEvent(event)).toBe(true);
        }
    });

    test("events 69/70 persist after a driver or VehicleThief takes a vehicle", () => {
        for (const type of [69, 70]) {
            const event = { type, params: [0, "Soviets"] };
            expect(isTemporalTriggerEvent(event)).toBe(true);
            expect(isPersistentTriggerEvent(event)).toBe(true);
            expect(canRememberTriggerEvent(event)).toBe(true);
        }
    });

    test("events 71–74 are incidental and cannot be remembered", () => {
        for (const type of [71, 72, 73, 74]) {
            const event = { type, params: [0, "Allies"] };
            expect(isTemporalTriggerEvent(event)).toBe(true);
            expect(isPersistentTriggerEvent(event)).toBe(false);
            expect(canRememberTriggerEvent(event)).toBe(false);
        }
    });

    test("abduction events 71–74 match the abducted object, abductor, and correct house", () => {
        const allies = { country: { id: "Allies" } };
        const soviets = { country: { id: "Soviets" } };
        const target = { id: "target" };
        const abductor = { id: "abductor" };
        const event = new AresAbductionEvent(target, abductor, soviets, allies);
        const factory = new TriggerConditionFactory();
        const makeCondition = (type: number, params: any[]) => {
            const condition = factory.create({ type, params }, { houseName: "Allies" });
            condition.setTargets([target, abductor]);
            return condition;
        };
        const context = { getAllPlayers: () => [allies, soviets] };

        expect(makeCondition(71, [0, "0"]).check(context, [event])).toEqual([target]);
        expect(makeCondition(72, [0, "Allies"]).check(context, [event])).toEqual([target]);
        expect(makeCondition(72, [0, "Soviets"]).check(context, [event])).toEqual([]);
        expect(makeCondition(73, [0, "0"]).check(context, [event])).toEqual([abductor]);
        expect(makeCondition(74, [0, "Soviets"]).check(context, [event])).toEqual([abductor]);
        expect(makeCondition(74, [0, "Allies"]).check(context, [event])).toEqual([]);
    });

    test("abduction house-specific events run before their generic counterparts", () => {
        const target = {};
        const abductor = {};
        const allies = { country: { id: "Allies" } };
        const soviets = { country: { id: "Soviets" } };
        const event = new AresAbductionEvent(target, abductor, soviets, allies);
        const order: string[] = [];
        const types = [71, 72, 73, 74];
        const instances = types.map(type => {
            const eventDef = { type, eventIndex: 0, params: [type === 73 || type === 74 ? 1 : 0, type === 72 ? "Allies" : "Soviets"] };
            const condition = new TriggerConditionFactory().create(eventDef, { houseName: "Allies" });
            condition.setTargets([target, abductor]);
            const wrapped = {
                ...condition,
                check: (_context: any, _events: any[]) => {
                    order.push(String(type));
                    return false;
                },
            };
            const instance = triggerInstance(eventDef, wrapped);
            instance.trigger.tag = { id: `abduction-${type}`, lifetime: 2 };
            return instance;
        });
        const manager = managerWith(instances, [event]);

        manager.update({ difficulty: "normal", getAllPlayers: () => [allies, soviets] });

        expect(order.indexOf("72")).toBeLessThan(order.indexOf("71"));
        expect(order.indexOf("74")).toBeLessThan(order.indexOf("73"));
    });

    test("events 75–77 persist after superweapon incidents", () => {
        for (const type of [75, 76, 77]) {
            const event = { type, params: [0, "WeatherControl", "3"] };
            expect(isTemporalTriggerEvent(event)).toBe(true);
            expect(isPersistentTriggerEvent(event)).toBe(true);
            expect(canRememberTriggerEvent(event)).toBe(true);
        }
    });

    test("events 75–77 match owner, superweapon name, and waypoint proximity", () => {
        const house = { country: { id: "Allies" } };
        const rules = { name: "WeatherControl" };
        const factory = new TriggerConditionFactory();
        const makeCondition = (type: number, params: any[]) => {
            const condition = factory.create({ type, params }, { houseName: "Allies" });
            condition.init({ getAllPlayers: () => [house], map: { getTileAtWaypoint: () => ({ rx: 8, ry: 4 }) } });
            return condition;
        };
        const activated = new SuperWeaponActivateEvent("PsychicReveal", house, { rx: 9, ry: 4 }, undefined, false, rules);
        const deactivated = new AresSuperWeaponDeactivateEvent("WeatherControl", rules, house);
        const context = { map: { tileOccupation: undefined } };

        expect(makeCondition(75, [0, "weathercontrol"]).check(context, [activated])).toBe(true);
        expect(makeCondition(75, [0, "WeatherControl"]).check(context, [
            new SuperWeaponActivateEvent("PsychicReveal", { country: { id: "Soviets" } }, { rx: 9, ry: 4 }, undefined, false, rules),
        ])).toBe(false);
        expect(makeCondition(76, [0, "WeatherControl"]).check(context, [deactivated])).toBe(true);
        expect(makeCondition(76, [0, "WeatherControl"]).check(context, [activated])).toBe(false);
        expect(makeCondition(77, [2, "3", "WEATHERCONTROL"]).check(context, [activated])).toBe(true);
        expect(makeCondition(77, [2, "3", "WeatherControl"]).check(context, [
            new SuperWeaponActivateEvent("PsychicReveal", house, { rx: 11, ry: 4 }, undefined, false, rules),
        ])).toBe(false);
        expect(EventType.AresSuperWeaponDeactivate).toBe(77);
    });

    test("events 62–65 match transition direction, attached object, and optional house", () => {
        const target = { id: 12 };
        const soviets = { name: "Russia", country: { id: "Soviets" } };
        const event = new AresEmpStateChangeEvent(target, true, soviets);
        const factory = new TriggerConditionFactory();
        const context = { getAllPlayers: () => [soviets] };
        const makeCondition = (type: number, params: any[] = [0, "Soviets"]) => {
            const condition = factory.create({ type, params }, { houseName: "Soviets" });
            condition.setTargets([target]);
            return condition;
        };

        expect(makeCondition(TriggerEventType.UnderEMP).check(context, [event])).toEqual([target]);
        expect(makeCondition(TriggerEventType.UnderEMPByHouse).check(context, [event])).toEqual([target]);
        expect(makeCondition(TriggerEventType.RemovedEMP).check(context, [event])).toEqual([]);
        expect(makeCondition(TriggerEventType.RemovedEMPByHouse).check(context, [event])).toEqual([]);
        expect(makeCondition(TriggerEventType.UnderEMPByHouse, [0, "Allies"]).check(context, [event])).toEqual([]);
        expect(makeCondition(TriggerEventType.UnderEMP).check(context, [event])).toEqual([target]);
        expect(makeCondition(TriggerEventType.UnderEMP).check(context, [
            new AresEmpStateChangeEvent({}, true, soviets),
        ])).toEqual([]);

        const removed = new AresEmpStateChangeEvent(target, false, soviets);
        expect(makeCondition(TriggerEventType.RemovedEMP).check(context, [removed])).toEqual([target]);
        expect(makeCondition(TriggerEventType.RemovedEMPByHouse).check(context, [removed])).toEqual([target]);
        expect(makeCondition(TriggerEventType.RemovedEMPByHouse).check(context, [
            new AresEmpStateChangeEvent(target, false),
        ])).toEqual([]);
        expect(EventType.AresEmpStateChange).toBe(75);
    });

    test("house-specific EMP triggers run before their generic counterpart", () => {
        const target = {};
        const house = { country: { id: "Soviets" } };
        const order: string[] = [];
        const genericEvent = { type: TriggerEventType.UnderEMP, eventIndex: 0, params: [0, "0"] };
        const specificEvent = { type: TriggerEventType.UnderEMPByHouse, eventIndex: 0, params: [0, "Soviets"] };
        const factory = new TriggerConditionFactory();
        const genericCondition = factory.create(genericEvent, { houseName: "Soviets" });
        const specificCondition = factory.create(specificEvent, { houseName: "Soviets" });
        genericCondition.setTargets([target]);
        specificCondition.setTargets([target]);
        const generic = triggerInstance(genericEvent, {
            ...genericCondition,
            check: (context: any, events: any[]) => {
                order.push("62");
                return genericCondition.check(context, events);
            },
        });
        const specific = triggerInstance(specificEvent, {
            ...specificCondition,
            check: (context: any, events: any[]) => {
                order.push("63");
                return specificCondition.check(context, events);
            },
        });
        generic.targets = [target];
        specific.targets = [target];
        generic.trigger.tag = specific.trigger.tag = { id: "shared", lifetime: 0 };
        const manager = managerWith([generic, specific], [new AresEmpStateChangeEvent(target, true, house)]);

        manager.update({ difficulty: "normal", getAllPlayers: () => [house] });

        expect(order).toEqual(["63"]);
    });

    test("driver-killed-by-house event 68 runs before general event 67", () => {
        const target = {};
        const house = { country: { id: "Soviets" } };
        const order: string[] = [];
        const genericEvent = { type: TriggerEventType.DriverKilled, eventIndex: 0, params: [0, "0"] };
        const specificEvent = { type: TriggerEventType.DriverKilledByHouse, eventIndex: 0, params: [0, "Soviets"] };
        const factory = new TriggerConditionFactory();
        const genericCondition = factory.create(genericEvent, { houseName: "Soviets" });
        const specificCondition = factory.create(specificEvent, { houseName: "Soviets" });
        genericCondition.setTargets([target]);
        specificCondition.setTargets([target]);
        const generic = triggerInstance(genericEvent, {
            ...genericCondition,
            check: (context: any, events: any[]) => {
                order.push("67");
                return genericCondition.check(context, events);
            },
        });
        const specific = triggerInstance(specificEvent, {
            ...specificCondition,
            check: (context: any, events: any[]) => {
                order.push("68");
                return specificCondition.check(context, events);
            },
        });
        generic.targets = [target];
        specific.targets = [target];
        generic.trigger.tag = specific.trigger.tag = { id: "driver-shared", lifetime: 0 };
        const manager = managerWith([generic, specific], [new AresDriverKilledEvent(target, house)]);

        manager.update({ difficulty: "normal", getAllPlayers: () => [house] });

        expect(order).toEqual(["68"]);
    });

    test("VehicleTaken events match operator, CanDrive, and VehicleThief entry, then order 70, 69, and EnteredBy", () => {
        const house = { country: { id: "Soviets" } };
        const operator = { name: "Pilot", owner: house, rules: {}, isInfantry: () => true };
        const passenger = { name: "Grunt", owner: house, rules: {}, isInfantry: () => true };
        const canDriver = { name: "Reclaimer", owner: house, rules: { canDrive: true }, isInfantry: () => true };
        const thief = { name: "Hijacker", owner: house, rules: { vehicleThief: true }, isInfantry: () => true };
        const vehicle = {
            isVehicle: () => true,
            rules: { operator: ["Pilot"] },
        };
        const event69 = { type: TriggerEventType.VehicleTaken, eventIndex: 0, params: [0, "0"] };
        const event70 = { type: TriggerEventType.VehicleTakenByHouse, eventIndex: 0, params: [0, "Soviets"] };
        const enteredBy = { type: TriggerEventType.EnteredBy, eventIndex: 0, params: [0, "-1"] };
        const factory = new TriggerConditionFactory();
        const makeCondition = (event: any) => {
            const condition = factory.create(event, { houseName: "Soviets" });
            condition.setTargets([vehicle]);
            return condition;
        };
        const vehicleEvent = new EnterObjectEvent(vehicle, operator);
        expect(makeCondition(event69).check({}, [vehicleEvent])).toEqual([vehicle]);
        expect(makeCondition(event70).check({ getAllPlayers: () => [house] }, [vehicleEvent])).toEqual([vehicle]);
        expect(makeCondition(event70).check({ getAllPlayers: () => [house] }, [
            new EnterObjectEvent(vehicle, { ...operator, owner: undefined }),
        ])).toEqual([]);
        expect(makeCondition(event69).check({}, [new EnterObjectEvent(vehicle, passenger)])).toEqual([]);
        expect(makeCondition(event69).check({}, [new EnterObjectEvent(vehicle, canDriver)])).toEqual([vehicle]);
        expect(makeCondition(event69).check({}, [new EnterObjectEvent(vehicle, thief)])).toEqual([vehicle]);

        const order: string[] = [];
        const conditions = [
            { event: event69, condition: makeCondition(event69), label: "69" },
            { event: event70, condition: makeCondition(event70), label: "70" },
            { event: enteredBy, condition: makeCondition(enteredBy), label: "1" },
        ].map(({ event, condition, label }) => ({
            ...condition,
            check: (context: any, events: any[]) => {
                order.push(label);
                return condition.check(context, events);
            },
        }));
        const instances = conditions.map((condition, index) => {
            const instance = triggerInstance(condition.event, condition);
            instance.trigger.tag = { id: `taken-${index}`, lifetime: 2 };
            return instance;
        });
        const manager = managerWith(instances, [vehicleEvent]);

        manager.update({ difficulty: "normal", getAllPlayers: () => [house] });

        expect(order).toEqual(["70", "69", "1"]);
    });
});

describe("Ares spotlight trigger events", () => {
    test("event 35 remembers discovery, while event 66 is incidental and not remembered", () => {
        for (const type of [TriggerEventType.EnemyInSpotlight, TriggerEventType.EnemyInSpotlightNow]) {
            const event = { type, eventIndex: 0, params: [0, "0"] };
            expect(isTemporalTriggerEvent(event)).toBe(true);
            expect(isPersistentTriggerEvent(event)).toBe(type === TriggerEventType.EnemyInSpotlight);
            expect(canRememberTriggerEvent(event)).toBe(type === TriggerEventType.EnemyInSpotlight);
        }
    });

    test("spotlight trigger conditions match the attached techno", () => {
        const building = { id: "searchlight" };
        const enemy = { id: "enemy" };
        const discovery = new AresSpotlightDiscoveryEvent(building, enemy);
        const factory = new TriggerConditionFactory();
        for (const type of [TriggerEventType.EnemyInSpotlight, TriggerEventType.EnemyInSpotlightNow]) {
            const condition = factory.create({ type, params: [0, "0"] }, { houseName: "Alpha" });
            condition.setTargets([building]);
            expect(condition.check({}, [discovery])).toEqual([building]);
            expect(condition.check({}, [new AresSpotlightDiscoveryEvent({}, enemy)])).toEqual([]);
        }
    });

    test("trigger manager latches event 35 but leaves event 66 unmarked", () => {
        const building = { id: "searchlight" };
        const enemy = { id: "enemy" };
        for (const type of [TriggerEventType.EnemyInSpotlight, TriggerEventType.EnemyInSpotlightNow]) {
            const eventDef = { type, eventIndex: 0, params: [0, "0"] };
            const condition = new TriggerConditionFactory().create(eventDef, { houseName: "Alpha" });
            condition.setTargets([building]);
            const instance = triggerInstance(eventDef, condition);
            const manager = managerWith([instance], [new AresSpotlightDiscoveryEvent(building, enemy)]);

            manager.update({ difficulty: "normal", getAllPlayers: () => [] });

            expect([...instance.eventMarks]).toEqual(
                type === TriggerEventType.EnemyInSpotlight ? [0] : [],
            );
        }
    });
});
