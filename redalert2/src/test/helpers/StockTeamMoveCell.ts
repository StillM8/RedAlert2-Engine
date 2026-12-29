// Independently authored stock solo campaign. The player's normal tagged selection
// requests reinforcement action 7; the team program moves through real unit tasks
// and only its final action 39 can arm the scripted local victory.
import { startBranchingCampaign } from "./BranchingCampaign";
import { GameStatus } from "@/game/Game";
import { Replay } from "@/network/gamestate/Replay";
import { SpeedType } from "@/game/type/SpeedType";

export const destination = { rx: 24, ry: 23 };
export const stockCell = 128 * destination.ry + destination.rx;
export const phobosCell = 1000 * destination.ry + destination.rx;
export type CellRoute = "stock-cell" | "foot-cell" | "waypoint" | "unsupported-tail" | "stock-invalid-cell" | "stock-invalid-after-waypoint" | "phobos-held" | "phobos-stock-cell-held" | "npatch-held";
function program(route: CellRoute) {
    switch (route) {
        case "stock-cell": case "foot-cell": case "npatch-held": case "phobos-stock-cell-held": return [`4,${stockCell}`, "39,8"];
        case "waypoint": return ["3,2", "39,8"];
        case "unsupported-tail": return ["3,2", "999,0", "39,8"];
        case "stock-invalid-after-waypoint": return ["3,2", `4,${phobosCell}`, "39,8"];
        case "stock-invalid-cell": case "phobos-held": return [`4,${phobosCell}`, "39,8"];
    }
}
const ops = (...actions: [number, string | number][]) =>
    [actions.length, ...actions.flatMap(([id, p2]) => [id, 0, p2, 0, 0, 0, 0, 0])].join(",");
export function mission(route: CellRoute, source: string) {
    const expectedOld = /^PRIMARY=5,29,0,1,0,0,0,0,0,56,0,7,0,0,0,0,0,53,0,COUNTDOWN,0,0,0,0,0,54,0,ALTERNATE,0,0,0,0,0,54,0,PRIMARY,0,0,0,0,0$/m;
    // Rewrite only the action record, retaining the actual tagged selected courier.
    if (!expectedOld.test(source)) throw new Error("Authored source shape changed");
    return source.replace(expectedOld, "PRIMARY=" + ops([29, 1], [7, "CELLTEAM"], [54, "ALTERNATE"], [54, "PRIMARY"]))
        .replace("99=19019\n[Houses]", `99=19019\n2=${phobosCell}\n[Houses]`)
        .replace("7=BeaconArmed,0\n[Tags]", "7=BeaconArmed,0\n8=TeamReached,0\n[Tags]")
        + `\n[TeamTypes]\n0=CELLTEAM\n[CELLTEAM]\nName=Cell destination team\nHouse=Lead\nTaskForce=CELLFORCE\nScript=CELLSCRIPT\nWaypoint=0\n[TaskForces]\n0=CELLFORCE\n[CELLFORCE]\nName=One team recruit\n0=1,${route === "foot-cell" ? "MECHANIC" : "VAN"}\n[ScriptTypes]\n0=CELLSCRIPT\n[CELLSCRIPT]\nName=Move to authored cell then win\n${program(route).map((line, index) => index + "=" + line).join("\n")}\n[VAN]\nSpeedType=Wheel\nMovementZone=Normal\nROT=15\n[Clear]\nFoot=100%\nWheel=100%\nTrack=100%\n`;
}
export function startCellMission(route: CellRoute, resume?: Replay, viewer = false) {
    const world = startBranchingCampaign(resume, undefined, 1, source => mission(route, source),
        route === "phobos-held" || route === "phobos-stock-cell-held" ? {edition: "0.4.0.2"} :
            route === "npatch-held" ? {edition: "none", npatchEdition: "extended-169"} : undefined,
        true, viewer, false);
    const initialIds = new Set(world.game.world.getAllObjects().map(o => o.id));
    const memberType = route === "foot-cell" ? "MECHANIC" : "VAN";
    return {...world, members: () => world.game.world.getAllObjects().filter(o => o.name === memberType && !initialIds.has(o.id))};
}
export type CellMission = ReturnType<typeof startCellMission>;
export const point = (object: any) => object ? [object.tile.rx, object.tile.ry] : null;
export function readCellMission(world: CellMission) {
    const {game} = world;
    const result = game.campaignResult;
    return {
        tick: game.currentTick, hash: game.getHash(), team: game.teamRuntime.captureState(),
        vans: world.members().map((o: any) => ({id: o.id, owner: o.owner.name, point: point(o),
            hp: o.healthTrait.getHitPoints(), speed: o.rules.speed, rot: o.rules.rot, facing: o.direction,
            tasks: o.unitOrderTrait.getTasks().map((t: any) => t.constructor.name)})),
        objective: game.triggers.getLocalVariable(8), ended: game.status === GameStatus.Ended,
        result: result ? {outcome: result.outcome, victory: result.victory, scripted: result.scripted, houseName: result.houseName,
            nextScenario: result.nextScenario, altNextScenario: result.altNextScenario, endOfGame: result.endOfGame, skipScore: result.skipScore} : null,
    };
}
export function observeCellMission(route: CellRoute, limit = 200) {
    const world = startCellMission(route);
    try {
        const {game, local, replay} = world;
        const target = game.map.tiles.getByMapCoords(destination.rx, destination.ry);
        if (!target || !game.map.isWithinBounds(target)) throw new Error("Authored destination not playable");
        const viaWaypoint = game.map.getTileAtWaypoint(2);
        if (target !== viaWaypoint) throw new Error("Reference waypoint differs from cell");
        const entrance = game.map.getTileAtWaypoint(0)!;
        const passable = [entrance, target].map(t => game.map.terrain.getPassableSpeed(t, SpeedType.Wheel, false, false, [], true));
        if (passable.some(speed => speed <= 0)) throw new Error("Authored wheel terrain is impassable");
        const row = () => readCellMission(world);
        const initial = row();
        world.select("primary");
        const rows = [row()];
        for (let i = 0; i < limit && game.status !== GameStatus.Ended; i++) {
            world.step();
            rows.push(row());
        }
        const records = replay.actionRecords.map(r => ({tick: r.tick, owner: r.playerId, action: r.actionType, bytes: Array.from(r.data)}));
        return {route, local: local.name, stockCell, phobosCell, passable, goal: point({tile: target}), initial, records, rows};
    } finally { world.dispose(); }
}
