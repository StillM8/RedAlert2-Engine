import { describe, expect, test } from "bun:test";
import { observeCellMission, destination, type CellRoute } from "@/test/helpers/StockTeamMoveCell";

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
    expect(delivered.vans[0].hp).toBe(40);
    expect(delivered.vans[0].point).not.toEqual([destination.rx, destination.ry]);
    expect(delivered.objective).toBe(false);
    expect(result.rows.every(r => r.vans.length <= 1)).toBe(true);
    return {result, delivered, final: result.rows.at(-1)!};
}
function movedAndWon(route: "stock-cell" | "waypoint") {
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
function held(route: Exclude<CellRoute, "stock-cell" | "waypoint">) {
    const {result, delivered, final} = play(route);
    expect(result.rows.every(r => !r.objective && !r.ended && r.vans.every(v => v.tasks.length === 0))).toBe(true);
    expect(final.vans[0].id).toBe(delivered.vans[0].id);
    expect(final.vans[0].point).toEqual(delivered.vans[0].point);
    expect(final.result).toBeNull();
}
describe("ordinary authored campaign ScriptType 4", () => {
    test("stock legacy cell argument must move actual reinforcement and reach scripted victory", () => movedAndWon("stock-cell"));
    test("same physical goal via existing waypoint ScriptType 3 remains a real victory", () => movedAndWon("waypoint"));
    test("unknown mixed program remains fail-closed even before the unknown command", () => held("unsupported-tail"));
    test("1000-packed destination is invalid under the stock legacy coordinate interpretation", () => held("stock-invalid-cell"));
    test("explicit Phobos alternate coordinate convention remains held", () => held("phobos-held"));
    test("explicit NPatch profile remains held", () => held("npatch-held"));
});
