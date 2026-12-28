import { describe, expect, test } from "bun:test";
import { observeCellMission, destination, startCellMission, readCellMission, type CellRoute, type CellMission } from "@/test/helpers/StockTeamMoveCell";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { stockTeamCellTile, validTeamProgram } from "@/game/trigger/TeamScriptProgram";

function play(route: CellRoute) {
    const result = observeCellMission(route);
    console.log("STOCK_TEAM_MOVE_CELL_RECEIPT", JSON.stringify(result));
    expect(result.initial.vans).toHaveLength(0);
    expect(result.initial.objective).toBe(false);
    expect(result.initial.ended).toBe(false);
    expect(result.records).toHaveLength(1);
    expect(result.records[0].action).toBe(16); // real authoritative campaign selection
    expect(result.records[0].bytes).toHaveLength(4);
    const delivered = result.rows.find(r => r.vans.length === 1)!;
    expect(delivered).toBeDefined();
    expect(delivered.vans[0].owner).toBe(result.local);
    expect(delivered.vans[0].hp).toBe(route === "foot-cell" ? 50 : 40);
    expect(delivered.vans[0].point).not.toEqual([destination.rx, destination.ry]);
    expect(delivered.objective).toBe(false);
    expect(result.rows.every(r => r.vans.length <= 1)).toBe(true);
    return {result, delivered, final: result.rows.at(-1)!};
}
function movedAndWon(route: "stock-cell" | "foot-cell" | "waypoint") {
    const {result, delivered, final} = play(route);
    expect(result.rows.some(r => r.vans.some(v => v.tasks.includes("MoveTask")))).toBe(true);
    const firstGoal = result.rows.find(r => r.vans.some(v => v.point?.[0] === destination.rx && v.point?.[1] === destination.ry))!;
    expect(firstGoal).toBeDefined();
    expect(firstGoal.tick).toBeGreaterThan(delivered.tick);
    expect(result.rows.filter(r => r.tick < firstGoal.tick).every(r => !r.objective && !r.ended)).toBe(true);
    expect(final.objective).toBe(true);
    expect(final.ended).toBe(true);
    expect(final.result).toMatchObject({victory: true, scripted: true, nextScenario: "ridge.map"});
    expect(final.team.scripts).toBeUndefined();
    expect(final.vans[0].id).toBe(delivered.vans[0].id);
    expect(final.vans[0].point).toEqual([destination.rx, destination.ry]);
}
function held(route: Exclude<CellRoute, "stock-cell" | "foot-cell" | "waypoint">) {
    const {result, delivered, final} = play(route);
    expect(result.rows.every(r => !r.objective && !r.ended && r.vans.every(v => v.tasks.length === 0))).toBe(true);
    expect(final.vans[0].id).toBe(delivered.vans[0].id);
    expect(final.vans[0].point).toEqual(delivered.vans[0].point);
    expect(final.result).toBeNull();
}
describe("ordinary authored campaign ScriptType 4", () => {
    test("stock legacy cell argument must move actual reinforcement and reach scripted victory", () => movedAndWon("stock-cell"));
    test("stock ordinary infantry reinforcement also reaches the exact absolute destination", () => movedAndWon("foot-cell"));
    test("same physical goal via existing waypoint ScriptType 3 remains a real victory", () => movedAndWon("waypoint"));
    test("unknown mixed program remains fail-closed even before the unknown command", () => held("unsupported-tail"));
    test("1000-packed destination is invalid under the stock legacy coordinate interpretation", () => held("stock-invalid-cell"));
    test("invalid absolute destination prevents even the otherwise valid preceding waypoint step", () => held("stock-invalid-after-waypoint"));
    test("explicit Phobos alternate coordinate convention remains held", () => held("phobos-held"));
    test("explicit Phobos profile does not accidentally admit a stock-encoded destination", () => held("phobos-stock-cell-held"));
    test("explicit NPatch profile remains held", () => held("npatch-held"));
});

type Phase = "before" | "mid" | "arrival";
function selectAndReachPhase(world: CellMission, phase: Phase) {
    world.select("primary");
    world.step();
    const entrance = readCellMission(world).vans[0].point;
    if (phase === "before") {
        // The delivery's actual spawn events are still pending at tick 1.
        // Preserve that preexisting held trigger frontier; tick 2 drains it
        // and queues the real movement task before physical position changes.
        expect((world.game.triggers.captureState() as any).pendingEventCount).toBeGreaterThan(0);
        world.step();
        const settled = readCellMission(world);
        expect(settled.tick).toBe(2);
        expect(settled.vans[0].point).toEqual(entrance);
        expect(settled.vans[0].tasks).toContain("MoveTask");
        expect((world.game.triggers.captureState() as any).pendingEventCount).toBe(0);
        expect(settled.objective).toBe(false);
        return;
    }
    for (let i = 0; i < 180; i++) {
        world.step();
        const state = readCellMission(world), member = state.vans[0];
        const arrived = member.point?.[0] === destination.rx && member.point?.[1] === destination.ry;
        if (phase === "mid" && !arrived && member.tasks.includes("MoveTask") &&
            JSON.stringify(member.point) !== JSON.stringify(entrance)) return;
        if (phase === "arrival" && arrived && !state.objective && !state.ended) return;
        if (state.ended) break;
    }
    throw new Error("Missing authored script checkpoint phase " + phase);
}

function checkpoint(run: CellMission) {
    const save = new Replay();
    save.unserialize(run.checkpoint(true));
    return save;
}

test("immediate post-reinforcement trigger frontier remains an explicit unsupported strict restore", () => {
    const live = startCellMission("foot-cell");
    let cold: CellMission | undefined;
    try {
        live.select("primary");
        live.step();
        const boundary = readCellMission(live), pending = live.game.triggers.captureState();
        expect(boundary.tick).toBe(1);
        expect(boundary.team.scripts).toHaveLength(1);
        expect(boundary.vans[0].tasks).toEqual([]);
        expect(pending.pendingEventCount).toBeGreaterThan(0);
        expect(pending.pendingOwnerChanges).toBeUndefined();
        expect(pending.pendingScriptedInfantryDeaths).toBeUndefined();
        const saved = checkpoint(live);
        cold = startCellMission("foot-cell", saved);
        expect(() => cold!.step(1)).toThrow(/in-flight trigger events are not restorable without an exact ordered replay proof/);
        console.log("STOCK_TEAM_CELL_HELD_TRIGGER_FRONTIER", JSON.stringify({boundary, pendingEvents:pending.pendingEventCount}));
    } finally { cold?.dispose(); live.dispose(); }
});

for (const phase of ["before", "mid", "arrival"] as const) {
    test("recorded stock foot-cell program cold-resumes at " + phase + " and reaches identical victory", () => {
        const live = startCellMission("foot-cell");
        let cold: CellMission | undefined, viewer: CellMission | undefined, turns: ReplayTurnManager | undefined;
        try {
            selectAndReachPhase(live, phase);
            const boundary = readCellMission(live);
            const saved = checkpoint(live);
            expect(saved.actionRecords.map(r => [r.tick, r.actionType])).toEqual([[0, 16]]);
            expect(saved.finishedTick).toBe(boundary.tick);
            expect((saved.worldState as any).teamState.scripts).toHaveLength(1);
            cold = startCellMission("foot-cell", saved);
            cold.step(boundary.tick);
            expect(readCellMission(cold)).toEqual(boundary);
            expect(captureWorldState(cold.game)).toEqual(captureWorldState(live.game));
            expect(captureExtensionState(cold.game)).toEqual(captureExtensionState(live.game));
            // The independent real replay viewer also replays the recorded
            // selection and restores the strict same physical frontier.
            viewer = startCellMission("foot-cell", undefined, true);
            const factory = new ActionFactory();
            new ActionFactoryReg().register(factory, viewer.game, undefined);
            turns = new ReplayTurnManager(viewer.game, saved, factory);
            turns.init();
            while (!turns.isFinished()) turns.doGameTurn(0);
            expect(readCellMission(viewer)).toEqual(boundary);
            expect(viewer.game.localPlayer).toBeUndefined();
            const continuation = [];
            for (let i = 0; i < 180 && !readCellMission(live).ended; i++) {
                live.step(); cold.step();
                const row = readCellMission(live);
                expect(readCellMission(cold)).toEqual(row);
                continuation.push(row);
            }
            const final = readCellMission(live);
            expect(final.result).toMatchObject({victory: true, scripted: true, nextScenario: "ridge.map"});
            console.log("STOCK_TEAM_CELL_REPLAY_RECEIPT", JSON.stringify({phase, boundary, continuation, final,
                records: saved.actionRecords.map(r => [r.tick, r.playerId, r.actionType, [...r.data]])}));
        } finally { turns?.dispose(); viewer?.dispose(); cold?.dispose(); live.dispose(); }
    });
}

test("a new stock cell script is admitted only for a true stock solo context and legal exact cells", () => {
    const world = startCellMission("stock-cell");
    try {
        const game = world.game, argument = 128 * destination.ry + destination.rx;
        const p = [{action: 4, argument}, {action: 39, argument: 8}];
        const actual = stockTeamCellTile(game, argument);
        expect(actual).toBe(game.map.getTileAtWaypoint(2));
        expect(validTeamProgram(p, game)).toBe(true);
        const base = {campaignMode: true, soloCampaignSelection: true, rules: game.rules, map: game.map};
        expect(validTeamProgram(p, {...base, campaignMode: false})).toBe(false);
        expect(validTeamProgram(p, {...base, soloCampaignSelection: false})).toBe(false);
        expect(validTeamProgram(p, {...base, rules: {...game.rules, multiEngineerPolicy: "ares-authored"}})).toBe(false);
        expect(validTeamProgram(p, {...base, rules: {...game.rules, npatchEdition: "extended-169", phobosEdition: "0.4.0.2"}})).toBe(false);
        for (const bad of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, 1000 * destination.ry + destination.rx]) {
            expect(stockTeamCellTile(game, bad)).toBeUndefined();
            expect(validTeamProgram([{action: 4, argument: bad}, ...p], game)).toBe(false);
        }
    } finally { world.dispose(); }
});

test("strict restore cannot replace, omit, advance or redirect the actual replay-proven cell script or member task", () => {
    const live = startCellMission("foot-cell");
    try {
        selectAndReachPhase(live, "mid");
        const world = captureWorldState(live.game), ext = captureExtensionState(live.game),
            local = live.local, id = readCellMission(live).vans[0].id;
        const other = world.objects.find(o => o.id !== id && o.name === "MECHANIC")!.id;
        expect(other).not.toBe(id);
        const alterations: [string, (s: any) => void][] = [
            ["omit team envelope", s => delete s.teamState],
            ["omit script", s => delete s.teamState.scripts],
            ["omit active instance", s => s.teamState.scripts = []],
            ["advance program cursor", s => s.teamState.scripts[0].pc = 1],
            ["erase last movement order tick", s => s.teamState.scripts[0].lastOrderTick = null],
            ["replace with earlier valid movement order tick", s => s.teamState.scripts[0].lastOrderTick = 0],
            ["future movement order tick", s => s.teamState.scripts[0].lastOrderTick = s.tick + 1],
            ["change authored goal", s => s.teamState.scripts[0].steps[0].argument++],
            ["replace cell with waypoint command", s => s.teamState.scripts[0].steps[0] = {action:3, argument:2}],
            ["replace member with existing ordinary infantry", s => s.teamState.scripts[0].members = [other]],
            ["add otherwise valid second instance", s => s.teamState.scripts.push({...s.teamState.scripts[0], instance:1, members:[other]})],
            ["remove current member task", s => s.objects.find((o: any) => o.id === id).traits.find((t: any) => t.key === "UnitOrderTrait").state.tasks = []],
            ["redirect actual current member task", s => s.objects.find((o: any) => o.id === id).traits.find((t: any) => t.key === "UnitOrderTrait").state.tasks[0].targetTile.rx++],
        ];
        for (const [name, alter] of alterations) {
            const bad = JSON.parse(JSON.stringify(world));
            alter(bad);
            bad.players.find((p: any) => p.index === local.playerListIndex).credits = 9999;
            expect(() => restoreWorldState(live.game, bad, {strict:true,
                createObject:(type, objectName) => live.game.createObject(type, objectName),
                spawnObject:(obj,tile) => live.game.restoreSpawnedObject(obj,tile),
                unspawnObject:obj => live.game.restoreUnspawnedObject(obj)})).toThrow(/stock team cell|Invalid campaign team|Invalid team runtime state/);
            expect(captureWorldState(live.game)).toEqual(world);
            expect(captureExtensionState(live.game)).toEqual(ext);
            console.log("STOCK_TEAM_CELL_RESTORE_REJECTION", name);
        }
    } finally { live.dispose(); }
});

test("strict restore rejects a valid-looking cell program when independent gameplay never recruited a team", () => {
    const played = startCellMission("foot-cell"), unselected = startCellMission("foot-cell");
    try {
        selectAndReachPhase(played, "mid");
        unselected.step(played.game.currentTick);
        const before = captureWorldState(unselected.game), ext = captureExtensionState(unselected.game);
        expect(before.tick).toBe(played.game.currentTick);
        expect(unselected.game.teamRuntime.captureState().scripts).toBeUndefined();
        expect(unselected.members()).toHaveLength(0);
        const tampered = JSON.parse(JSON.stringify(before));
        const actual = played.game.teamRuntime.captureState().scripts![0];
        // Everything about the offered program is parseable and authored;
        // only its absence from independently executed gameplay proves it false.
        const other = before.objects.find(o => o.name === "MECHANIC")!.id;
        tampered.teamState.scripts = [{...actual, members:[other]}];
        tampered.players.find((p: any) => p.index === unselected.local.playerListIndex).credits = 9999;
        expect(() => restoreWorldState(unselected.game, tampered, {strict:true,
            createObject:(type, name) => unselected.game.createObject(type, name),
            spawnObject:(obj,tile) => unselected.game.restoreSpawnedObject(obj,tile),
            unspawnObject:obj => unselected.game.restoreUnspawnedObject(obj)})).toThrow(/Invalid stock team cell script replay state/);
        expect(captureWorldState(unselected.game)).toEqual(before);
        expect(captureExtensionState(unselected.game)).toEqual(ext);
        console.log("STOCK_TEAM_CELL_RESTORE_REJECTION", "offered program with no independently recruited live team");
    } finally { unselected.dispose(); played.dispose(); }
});
