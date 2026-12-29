import { describe, expect, test } from "bun:test";
import { ReverseEngineerMission } from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/missions/reverseEngineerMission";

/**
 * The Ares reverse-engineering behaviour in the built-in AI.
 *
 * A grinder reads an enemy unit and grants its technology. The runtime
 * supports it, but the AI had no behaviour for it, so a mod that uses the
 * feature lost the technology.
 */
function unitData(id: number, rules: Record<string, unknown>): any {
    return {
        id,
        name: String(rules.name ?? "UNIT"),
        type: String(rules.vehicle ? "Vehicle" : "Infantry"),
        rules,
        tile: { rx: 10, ry: 10 },
    };
}

function missionContext(options: {
    visible?: any[];
    owned?: any[];
    tick?: number;
}): any {
    const orders: any[] = [];
    const context: any = {
        game: {
            getCurrentTick: () => options.tick ?? 1000,
            // The real API returns object ids, not object data.
            getVisibleUnits: (_player: string, _kind: string) => (options.visible ?? []).map((entry) => entry.id),
            // The real API returns object ids, not object data.
            getAllUnits: (filter: (rules: any) => boolean) =>
                (options.owned ?? []).filter((entry) => filter(entry.rules)).map((entry) => entry.id),
            getGameObjectData: (id: number) =>
                [...(options.visible ?? []), ...(options.owned ?? [])].find((entry) => entry.id === id),
        },
        player: {
            name: "AI",
            actions: {
                orderUnits: (unitIds: any[], orderType: any, targetId: any) => {
                    orders.push({ unitIds, orderType, targetId });
                },
            },
        },
    };
    context.orders = orders;
    return context;
}

describe("Ares reverse engineering AI", () => {
    test("creates no mission when the content has no grinder", () => {
        const context = missionContext({
            visible: [unitData(1, { name: "E1", canBeReversed: true, techLevel: 1 })],
        });
        const added: any[] = [];
        const missionController: any = { addMission: (m: any) => added.push(m), getMissions: () => [] };

        ReverseEngineerMission.maybeCreateMissions(context, missionController, () => undefined);

        expect(added).toHaveLength(0);
    });

    test("creates no mission when no enemy unit can be read", () => {
        const grinder = unitData(10, {
            name: "YAGRND",
            reverseEngineersVictims: true,
            grinding: true,
        });
        const context = missionContext({
            visible: [unitData(1, { name: "E1" })],
            owned: [grinder],
        });
        const added: any[] = [];
        const missionController: any = { addMission: (m: any) => added.push(m), getMissions: () => [] };

        ReverseEngineerMission.maybeCreateMissions(context, missionController, () => undefined);

        expect(added).toHaveLength(0);
    });

    test("creates a mission when a grinder and a readable enemy unit exist", () => {
        const grinder = unitData(10, {
            name: "YAGRND",
            reverseEngineersVictims: true,
            grinding: true,
        });
        const context = missionContext({
            visible: [unitData(1, { name: "HTNK", canBeReversed: true, techLevel: 5, vehicle: true })],
            owned: [grinder],
            // The mission waits before it starts, so the clock must be past it.
            tick: 4000,
        });
        const added: any[] = [];
        const missionController: any = { addMission: (m: any) => added.push(m), getMissions: () => [] };

        ReverseEngineerMission.maybeCreateMissions(context, missionController, () => undefined);

        expect(added).toHaveLength(1);
        expect(added[0]).toBeInstanceOf(ReverseEngineerMission);
    });

    test("sends the unit into the grinder through the occupy order", () => {
        const grinder = unitData(10, {
            name: "YAGRND",
            reverseEngineersVictims: true,
            grinding: true,
        });
        const context = missionContext({
            visible: [unitData(1, { name: "HTNK", canBeReversed: true, techLevel: 5, vehicle: true })],
            owned: [grinder],
        });
        const mission = new ReverseEngineerMission("reverse-engineer", () => undefined);
        // The mission needs a unit to send; stand one in.
        mission.addUnit(1);
        mission._onAiUpdate(context);

        expect(context.orders).toHaveLength(1);
        expect(context.orders[0].targetId).toBe(10);
        expect(context.orders[0].unitIds).toEqual([1]);
    });

    test("asks for a replacement unit instead of spinning", () => {
        // The unit the grinder was supposed to read was consumed. The mission
        // has to ask for another one rather than sit idle forever: a bot that
        // silently stops working is the failure mode this project has hit
        // before.
        const grinder = unitData(10, {
            name: "YAGRND",
            reverseEngineersVictims: true,
            grinding: true,
        });
        const context = missionContext({
            visible: [unitData(1, { name: "HTNK", canBeReversed: true, techLevel: 5, vehicle: true })],
            owned: [grinder],
            tick: 4000,
        });
        const mission = new ReverseEngineerMission("reverse-engineer", () => undefined);

        const action: any = mission._onAiUpdate(context);

        expect(action.type).toBe("request");
        expect(action.unitNameToPriority).toBeDefined();
    });

    test("gives up rather than asking forever", () => {
        const grinder = unitData(10, {
            name: "YAGRND",
            reverseEngineersVictims: true,
            grinding: true,
        });
        const context = missionContext({
            visible: [unitData(1, { name: "HTNK", canBeReversed: true, techLevel: 5, vehicle: true })],
            owned: [grinder],
            tick: 4000 + 6000,
        });
        const mission = new ReverseEngineerMission("reverse-engineer", () => undefined);

        // The first update starts the mission; the second one is past the
        // deadline for asking for a replacement.
        mission._onAiUpdate(missionContext({
            visible: [unitData(1, { name: "HTNK", canBeReversed: true, techLevel: 5, vehicle: true })],
            owned: [grinder],
            tick: 4000,
        }));
        const action: any = mission._onAiUpdate(context);

        expect(action.type).toBe("disband");
    });

    test("disbands when there is no readable enemy unit", () => {
        const context = missionContext({ visible: [], owned: [] });
        const mission = new ReverseEngineerMission("reverse-engineer", () => undefined);

        const action: any = mission._onAiUpdate(context);

        expect(action.type).toBe("disband");
    });
});
