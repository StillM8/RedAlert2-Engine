// Authored relay couriers recruit a reinforcement whose arrival and ordered
// variable signals alone enable normal mission victory.
import { startBranchingCampaign, campaignCatalog } from "./BranchingCampaign";
import { mission, stockCell, point } from "./StockTeamMoveCell";
import { campaignLaunchToGameScreenParams } from "@/campaign/CampaignLaunch";
import { createCampaignLaunch } from "@/campaign/CampaignSession";
import type { Replay } from "@/network/gamestate/Replay";
import { GameStatus } from "@/game/Game";

export type ObjectiveProgram = "cell" | "waypoint" | "alternate" | "invalid-global" | "invalid-clear-global" | "invalid-local" | "unsupported-tail";
export type ObjectiveScope = "stock" | "legacy" | "phobos" | "npatch";

export function objectiveMission(program: ObjectiveProgram, source: string) {
    const movement = program === "waypoint" ? "3,2" : `4,${stockCell}`;
    const lines = [movement, `12,${program === "alternate" ? 1 : program === "invalid-global" ? 50 : 7}`,
        `38,${program === "invalid-clear-global" ? 50 : 8}`, `40,${program === "invalid-local" ? 100 : 33}`,
        ...(program === "unsupported-tail" ? ["999,0"] : []), "39,8"];
    return mission("foot-cell", source)
        .replace(/^PRIMARY=4,(.+)$/m, (_, tail) => "PRIMARY=6," + tail + ",28,0,8,0,0,0,0,0,56,0,33,0,0,0,0,0")
        .replace("Name=Move to authored cell then win\n0=4," + stockCell + "\n1=39,8",
            "Name=Move then objective signals\n" + lines.map((line, index) => index + "=" + line).join("\n"))
        // Victory requires the final local signal and all three earlier flag
        // conditions. Avoid crediting a script that skipped a middle step.
        .replace("VICTORY=1,36,0,8", `VICTORY=4,36,0,8,27,0,${program === "alternate" ? 1 : 7},28,0,8,37,0,33`);
}

export function startTeamObjectiveMission(program: ObjectiveProgram, scope: ObjectiveScope = "stock", resume?: Replay, viewer = false) {
    const opts = resume?.gameOpts ?? campaignLaunchToGameScreenParams(
        createCampaignLaunch(campaignCatalog.campaigns[0], {difficulty:"hard"})!).gameOpts;
    if (scope === "legacy") delete opts.stockTeamObjectiveScripts;
    const run = startBranchingCampaign(resume, opts, 1, s => objectiveMission(program, s),
        scope === "phobos" ? {edition:"0.4.0.2"} :
        scope === "npatch" ? {edition:"none", npatchEdition:"extended-169"} : undefined,
        true, viewer, true);
    const initial = new Set(run.game.world.getAllObjects().map(o => o.id));
    return {...run, members: () => run.game.world.getAllObjects().filter(o => o.name === "MECHANIC" && !initial.has(o.id))};
}
export type ObjectiveMission = ReturnType<typeof startTeamObjectiveMission>;

export function readTeamObjectives(run: ObjectiveMission) {
    const {game} = run;
    const result=game.campaignResult;
    return {tick:game.currentTick, hash:game.getHash(), member:run.members().map((o:any) => ({
        id:o.id, point:point(o), tasks:o.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)})),
        scripts:game.teamRuntime.captureState().scripts ?? [], flags:{
            global1:game.triggers.getGlobalVariable(1), global7:game.triggers.getGlobalVariable(7),
            global8:game.triggers.getGlobalVariable(8), local33:game.triggers.getLocalVariable(33),
            local8:game.triggers.getLocalVariable(8)},
        ended:game.status === GameStatus.Ended, result:result?{outcome:result.outcome,victory:result.victory,scripted:result.scripted,
            houseName:result.houseName,nextScenario:result.nextScenario,altNextScenario:result.altNextScenario}:null};
}
