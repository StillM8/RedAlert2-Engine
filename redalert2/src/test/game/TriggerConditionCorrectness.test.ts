import { describe, expect, test } from "bun:test";
import { Variable } from "@/data/map/Variable";
import { TagRepeatType } from "@/data/map/tag/TagRepeatType";
import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { EventType } from "@/game/event/EventType";
import { DestroyedAllUnitsCondition } from "@/game/trigger/condition/DestroyedAllUnitsCondition";
import { HealthBelowAnyCondition } from "@/game/trigger/condition/HealthBelowAnyCondition";
import { SpyEnteringAsHouseCondition } from "@/game/trigger/condition/SpyEnteringAsHouseCondition";
import { SpyEnteringAsInfantryCondition } from "@/game/trigger/condition/SpyEnteringAsInfantryCondition";
import { TriggerConditionFactory } from "@/game/trigger/TriggerConditionFactory";
import { resolveHousePlayer } from "@/game/trigger/HouseReference";
import {
    canRememberTriggerEvent,
    isPersistentTriggerEvent,
    isTemporalTriggerEvent,
} from "@/game/trigger/TriggerCondition";
import { TriggerManager } from "@/game/trigger/TriggerManager";

function houseContext() {
    const player = {
        name: "Player",
        country: { id: "Alpha", name: "Alpha" },
        startLocation: 0,
        isNeutral: false,
    };
    return {
        player,
        context: {
            getAllPlayers: () => [player],
            rules: {
                getMultiplayerCountries: () => [{ id: "Alpha" }],
            },
        },
    };
}

describe("trigger condition API", () => {
    test("DestroyedAllUnits reads event.params and checks context before events", () => {
        const { player, context } = houseContext();
        player.getOwnedObjectsByType = () => [];
        const event = {
            type: EventType.ObjectDestroy,
            params: [1, "Alpha"],
            target: { isUnit: () => true, owner: player },
        };
        const condition = new DestroyedAllUnitsCondition(event, { houseName: "Alpha" });
        expect(condition.check(context, [event])).toBe(true);
    });

    test("HealthBelowAny checks the event list rather than the context", () => {
        const target = { isTechno: () => true };
        const condition = new HealthBelowAnyCondition(
            { params: [1, 0] },
            { houseName: "Alpha" },
            50,
        );
        condition.setTargets([target]);
        const events = [{
            type: EventType.HealthChange,
            target,
            currentHealth: 49,
            prevHealth: 50,
        }];
        expect(condition.check({}, events)).toEqual([target]);
    });

    test("SpyEnteringAsHouse checks context before events and compares houses canonically", () => {
        const { player, context } = houseContext();
        const target = {};
        const condition = new SpyEnteringAsHouseCondition(
            { params: [1, "0"] },
            { houseName: "Alpha" },
        );
        condition.setTargets([target]);
        const events = [{
            type: EventType.BuildingInfiltration,
            target,
            source: {
                disguiseTrait: { getDisguise: () => ({ owner: player }) },
            },
        }];
        expect(condition.check(context, events)).toEqual([target]);
    });

    test("SpyEnteringAsInfantry checks context before events and reads event.params", () => {
        const target = {};
        const condition = new SpyEnteringAsInfantryCondition(
            { params: [1, "7"] },
            { houseName: "Alpha" },
        );
        condition.setTargets([target]);
        const events = [{
            type: EventType.BuildingInfiltration,
            target,
            source: {
                disguiseTrait: { getDisguise: () => ({ rules: { index: 7 } }) },
            },
        }];
        expect(condition.check({}, events)).toEqual([target]);
    });

    test("factory creates all requested YR event conditions", () => {
        const factory = new TriggerConditionFactory();
        const trigger = { houseName: "Alpha" };
        for (const type of [4, 5, 29, 33, 59, 60, 61, 81, 82, 83, 84, 85, 86, 87, 88]) {
            const event = { type, params: [type === 60 || type === 61 ? 2 : 1, "1", "9"] };
            expect(factory.create(event, trigger)).toBeDefined();
        }
    });

    test("event 29 detects attached destruction but not infiltration", () => {
        const { player, context } = houseContext();
        const target = {};
        const condition = new TriggerConditionFactory().create(
            { type: TriggerEventType.ObjectLost, params: [1, "0"] },
            { houseName: "Alpha" },
        );
        condition.setTargets([target]);
        expect(condition.check(context, [{ type: EventType.ObjectDestroy, target }])).toEqual([target]);
        expect(condition.check(context, [{
            type: EventType.BuildingInfiltration,
            target,
            source: { owner: player },
        }])).toEqual([]);
    });

    test("event 59 accepts ground and overflight entry", () => {
        const { player, context } = houseContext();
        const tile = {};
        const condition = new TriggerConditionFactory().create(
            { type: TriggerEventType.EnteredOrOverflownBy, params: [1, "Alpha"] },
            { houseName: "Alpha" },
        );
        condition.setTargets([tile]);
        expect(condition.check(context, [{
            type: EventType.EnterTile,
            target: tile,
            source: { owner: player, zone: 3 },
        }])).toEqual([tile]);
    });

    test("events 60 and 61 resolve the global techno ID across category index collisions", () => {
        const buildingAtLocalIndexOne = { type: "building", index: 1 };
        const infantryAtLocalIndexOne = { type: "infantry", index: 1 };
        const other = { type: "vehicle", index: 0 };
        const absent = { type: "aircraft", index: 0 };
        const target = { rules: infantryAtLocalIndexOne };
        const collision = { rules: buildingAtLocalIndexOne };
        const context = {
            rules: {
                getTechnoByIndex: (id: number) =>
                    id === 3 ? infantryAtLocalIndexOne : id === 4 ? absent : other,
            },
            getWorld: () => ({ getAllObjects: () => [target, collision, { rules: other }] }),
        };
        const factory = new TriggerConditionFactory();
        const exists = factory.create(
            { type: TriggerEventType.TechTypeExists, params: [2, 1, 3] },
            { houseName: "Alpha" },
        );
        const missing = factory.create(
            { type: TriggerEventType.TechTypeDoesNotExist, params: [2, 99, 4] },
            { houseName: "Alpha" },
        );
        expect(exists.check(context, [])).toBe(true);
        expect(missing.check(context, [])).toBe(true);

        const countTwo = factory.create(
            { type: TriggerEventType.TechTypeExists, params: [2, 2, 3] },
            { houseName: "Alpha" },
        );
        expect(countTwo.check(context, [])).toBe(false);
    });

    test("named techno references observe real rules identity, all four categories, scoped ownership and actual absence", () => {
        const { player, context } = houseContext();
        const other = {name: "Other"}, types = [{}, {}, {}, {}];
        const names = ["NorthWing", "Scout", "Carrier", "Drone"];
        Object.assign(context.rules, {
            buildingRules: new Map([[names[0],types[0]]]), infantryRules: new Map([[names[1],types[1]]]),
            vehicleRules: new Map([[names[2],types[2]]]), aircraftRules: new Map([[names[3],types[3]]]),
            terrainRules: new Map([["Tree",{}]]),
            getTechnoByIndex: (n: number) => n === 17 ? types[0] : undefined,
        });
        const world = types.map((rules,i) => ({rules, owner:i === 0 ? other : player}));
        (context as any).getWorld = () => ({getAllObjects: () => world});
        const check = (type: TriggerEventType, ref: string | number, limit = 1) => {
            const cond = new TriggerConditionFactory().create({type, params:[2,limit,ref]}, {houseName:"Alpha"});
            cond.init(context);
            return () => cond.check(context, []);
        };
        const absent = check(TriggerEventType.TechTypeDoesNotExist, "NorthWing", 0);
        const indexed = check(TriggerEventType.TechTypeExists, "17");
        for (const name of names) expect(check(TriggerEventType.TechTypeExists, name.toLowerCase())()).toBe(true);
        expect(absent()).toBe(false);
        expect(indexed()).toBe(true);
        expect(check(TriggerEventType.HouseOwnsTechnoType, "NorthWing")()).toBe(false);
        expect(check(TriggerEventType.HouseOwnsTechnoType, "Scout")()).toBe(true);
        world.shift();
        expect(absent()).toBe(true);
        expect(indexed()).toBe(false);
        for (const invalid of ["Missing", "Tree", "", -1, 999])
            for (const type of [TriggerEventType.TechTypeExists,TriggerEventType.TechTypeDoesNotExist,
                TriggerEventType.HouseOwnsTechnoType,TriggerEventType.HouseDoesNotOwnTechnoType,TriggerEventType.TechnoTypeDoesNotExistMoreThan])
                expect(check(type, invalid, 0)()).toBe(false);
        // Ambiguous identifiers must not count an unrelated category as a valid target.
        (context.rules as any).vehicleRules.set("scout", types[2]);
        expect(check(TriggerEventType.TechTypeDoesNotExist, "scout")()).toBe(false);
        expect(check(TriggerEventType.TechTypeExists, "scout")()).toBe(false);
    });

    test("Ares techno count events scope 81/82 to the trigger house and 86 globally", () => {
        const { player, context } = houseContext();
        const enemy = { name: "Enemy" };
        const expectedType = { type: "infantry", index: 1 };
        const indexCollision = { type: "building", index: 1 };
        const worldObjects = [
            { owner: player, rules: expectedType },
            { owner: enemy, rules: expectedType },
            { owner: player, rules: indexCollision },
        ];
        (context.rules as any).getTechnoByIndex = (id: number) =>
            id === 3 ? expectedType : indexCollision;
        (context as any).getWorld = () => ({ getAllObjects: () => worldObjects });
        const factory = new TriggerConditionFactory();
        const ownsTwo = factory.create(
            { type: TriggerEventType.HouseOwnsTechnoType, params: [2, 2, 3] },
            { houseName: "Alpha" },
        );
        const ownsOne = factory.create(
            { type: TriggerEventType.HouseOwnsTechnoType, params: [2, 1, 3] },
            { houseName: "Alpha" },
        );
        const lacksTwo = factory.create(
            { type: TriggerEventType.HouseDoesNotOwnTechnoType, params: [2, 2, 3] },
            { houseName: "Alpha" },
        );
        const lacksOne = factory.create(
            { type: TriggerEventType.HouseDoesNotOwnTechnoType, params: [2, 1, 3] },
            { houseName: "Alpha" },
        );
        const noMoreThanTwo = factory.create(
            { type: TriggerEventType.TechnoTypeDoesNotExistMoreThan, params: [2, 2, 3] },
            { houseName: "Alpha" },
        );
        const noMoreThanOne = factory.create(
            { type: TriggerEventType.TechnoTypeDoesNotExistMoreThan, params: [2, 1, 3] },
            { houseName: "Alpha" },
        );
        for (const condition of [ownsTwo, ownsOne, lacksTwo, lacksOne, noMoreThanTwo, noMoreThanOne]) {
            condition.init(context);
        }

        expect(ownsTwo.check(context, [])).toBe(false);
        expect(ownsOne.check(context, [])).toBe(true);
        expect(lacksTwo.check(context, [])).toBe(true);
        expect(lacksOne.check(context, [])).toBe(false);
        expect(noMoreThanTwo.check(context, [])).toBe(true);
        expect(noMoreThanOne.check(context, [])).toBe(false);
        expect(isTemporalTriggerEvent(ownsOne.event)).toBe(false);
        expect(isTemporalTriggerEvent(lacksOne.event)).toBe(false);
        expect(isTemporalTriggerEvent(noMoreThanOne.event)).toBe(false);
    });

    test("Ares events 83-85 include fatal hits and match the source house", () => {
        const { player, context } = houseContext();
        const target = { isTechno: () => true };
        const attack = {
            type: EventType.ObjectAttacked,
            target,
            attacker: { player },
        };
        const fatalHit = {
            type: EventType.ObjectDestroy,
            target,
            attackerInfo: { player },
        };
        const otherHouse = {
            type: EventType.ObjectDestroy,
            target,
            attackerInfo: { player: { name: "Enemy" } },
        };
        const factory = new TriggerConditionFactory();
        const anyone = factory.create(
            { type: TriggerEventType.AttackedOrDestroyedByAny, params: [0, "0"] },
            { houseName: "Alpha" },
        );
        const byAlpha = factory.create(
            { type: TriggerEventType.AttackedOrDestroyedByHouse, params: [0, "Alpha"] },
            { houseName: "Alpha" },
        );
        const destroyedByAlpha = factory.create(
            { type: TriggerEventType.DestroyedByHouse, params: [0, "Alpha"] },
            { houseName: "Alpha" },
        );
        for (const condition of [anyone, byAlpha, destroyedByAlpha]) condition.setTargets([target]);

        expect(anyone.check(context, [attack])).toEqual([target]);
        expect(anyone.check(context, [fatalHit])).toEqual([target]);
        expect(byAlpha.check(context, [fatalHit])).toEqual([target]);
        expect(byAlpha.check(context, [otherHouse])).toEqual([]);
        expect(destroyedByAlpha.check(context, [attack])).toEqual([]);
        expect(destroyedByAlpha.check(context, [fatalHit])).toEqual([target]);
        expect(canRememberTriggerEvent(anyone.event)).toBe(false);
        expect(canRememberTriggerEvent(byAlpha.event)).toBe(false);
        expect(isPersistentTriggerEvent(destroyedByAlpha.event)).toBe(true);
    });

    test("Ares events 87/88 latch loss of all KeepAlive units or buildings", () => {
        const { player, context } = houseContext();
        const keepAliveUnit = {
            rules: { keepAlive: true },
            isDestroyed: false,
            isDisposed: false,
            isBuilding: () => false,
        };
        const keepAliveBuilding = {
            rules: { keepAlive: true, type: 2 },
            isDestroyed: false,
            isDisposed: false,
            isBuilding: () => true,
        };
        (player as any).getOwnedObjects = () => [keepAliveUnit, keepAliveBuilding];
        const factory = new TriggerConditionFactory();
        const allKeepAlivesDestroyed = factory.create(
            { type: TriggerEventType.AllKeepAlivesDestroyed, params: [0, "Alpha"] },
            { houseName: "Alpha" },
        );
        const allKeepAliveBuildingsDestroyed = factory.create(
            { type: TriggerEventType.AllKeepAliveBuildingsDestroyed, params: [0, "Alpha"] },
            { houseName: "Alpha" },
        );

        expect(allKeepAlivesDestroyed.check(context, [])).toBe(false);
        expect(allKeepAliveBuildingsDestroyed.check(context, [])).toBe(false);
        keepAliveUnit.isDestroyed = true;
        expect(allKeepAliveBuildingsDestroyed.check(context, [])).toBe(false);
        keepAliveBuilding.isDestroyed = true;
        expect(allKeepAlivesDestroyed.check(context, [])).toBe(true);
        expect(allKeepAliveBuildingsDestroyed.check(context, [])).toBe(true);
        expect(isPersistentTriggerEvent(allKeepAlivesDestroyed.event)).toBe(true);
        expect(isPersistentTriggerEvent(allKeepAliveBuildingsDestroyed.event)).toBe(true);
        expect(isTemporalTriggerEvent(allKeepAlivesDestroyed.event)).toBe(true);
    });

    test("canonical house resolver accepts numeric and string references", () => {
        const { player, context } = houseContext();
        for (const reference of [0, "0", "Alpha", "alpha"]) {
            expect(resolveHousePlayer(context, reference)).toBe(player);
        }
    });
});

describe("TriggerManager trigger gates and variable scope", () => {
    test("honors easy, normal, and hard enable flags", () => {
        const manager = new TriggerManager() as any;
        let checks = 0;
        manager.triggerInstances.set("T", {
            trigger: {
                id: "T",
                name: "T",
                disabled: false,
                difficulties: { easy: true, medium: false, hard: true },
                tag: { id: "tag", repeatType: TagRepeatType.Repeat },
                actions: [{ type: 0, params: [] }],
            },
            conditions: [{
                blocking: false,
                check: () => {
                    checks++;
                    return true;
                },
                reset: () => {},
            }],
            targets: [],
            remainingTargets: new Set(),
            disabled: false,
            finished: false,
        });
        manager.update({ difficulty: "easy" });
        manager.update({ difficulty: "normal" });
        manager.update({ difficulty: "hard" });
        expect(checks).toBe(2);
        expect(manager.triggerInstances.get("T").finished).toBe(false);
    });

    test("strict restore rejects incomplete and ambiguous target state transactionally", () => {
        const manager = new TriggerManager() as any;
        const target = { name: "Target", type: 1, rx: 2, ry: 3 };
        manager.triggerInstances.set("T", {
            trigger: { id: "T", name: "T", tag: { id: "tag" } },
            conditions: [],
            targets: [target],
            remainingTargets: new Set([target]),
            disabled: false,
            finished: false,
        });
        const snapshot = manager.captureState();
        const before = JSON.stringify(snapshot);
        const duplicate = {
            ...snapshot,
            instances: [{
                ...snapshot.instances[0],
                remainingTargets: ["Target|1|2|3", "Target|1|2|3"],
            }],
        };
        expect(() => manager.restoreState(duplicate, { strict: true })).toThrow(/duplicate/i);
        expect(JSON.stringify(manager.captureState())).toBe(before);
        expect(() => manager.restoreState({ ...snapshot, instances: [] }, { strict: true }))
            .toThrow(/incomplete/i);
        expect(JSON.stringify(manager.captureState())).toBe(before);
    });

    test("routes scoped variables without using scope as initial truth", () => {
        const manager = new TriggerManager();
        const variables = new Map<number, Variable>([
            [0, new Variable("campaign", false, true)],
            [1, new Variable("mission", false, false)],
        ]);
        manager.init({
            map: {
                getInitialMapObjects: () => ({ technos: [] }),
                getCellTags: () => [],
                getVariables: () => variables,
                getTriggers: () => [],
            },
            events: { subscribe: () => ({ dispose: () => {} }) },
        } as any);
        manager.toggleGlobalVariable("0", true);
        manager.toggleLocalVariable("1", true);
        expect(manager.getGlobalVariable("0")).toBe(true);
        expect(manager.getLocalVariable("1")).toBe(true);
        expect(manager.captureState().globalVariables).toEqual([["0", true]]);
        expect(manager.captureState().localVariables).toEqual([["1", true]]);
    });
});
