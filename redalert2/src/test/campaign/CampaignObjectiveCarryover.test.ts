import { expect, test } from "bun:test";
import { campaignCatalog, startBranchingCampaign } from "../helpers/BranchingCampaign";
import { createCampaignLaunch } from "@/campaign/CampaignSession";
import { campaignLaunchToGameScreenParams, resolveNextCampaignLaunch } from "@/campaign/CampaignLaunch";
import { earnCampaignObjectives,consumeCampaignObjectives,objectiveState } from "../helpers/CampaignObjectiveCarryover";
import { Replay } from "@/network/gamestate/Replay";
import { IniFile } from "@/data/IniFile";

for(const route of ["primary","alternate"] as const) {
    test(`actual victorious ${route} transfers only ordinary boolean globals, including clears, from the resumed mission`,()=>{
        const launch=createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!;
        launch.globalVariables={"008":true,"0":false,"1":false,"60":true};
        const opts=campaignLaunchToGameScreenParams(launch).gameOpts;
        const live=startBranchingCampaign(undefined,opts,1,earnCampaignObjectives,undefined,true,false,true);
        try{
            expect(live.game.getCampaignState().stockObjectiveGlobals).toBeUndefined();
            live.step(3);live.select(route);live.step(20);
            expect(objectiveState(live.game).globals).toEqual([true,false,true,true]);
            expect(objectiveState(live.game).locals).toEqual([false,false,false,true]);
            const save=new Replay();save.unserialize(live.checkpoint(true));
            const cold=startBranchingCampaign(save,save.gameOpts,1,earnCampaignObjectives,undefined,true,false,true);
            try {
                cold.step(save.finishedTick);
                let atEnd:any;
                cold.game.onEnd.subscribe(()=>atEnd=cold.game.getCampaignState().stockObjectiveGlobals);
                expect(objectiveState(cold.game)).toEqual(objectiveState(live.game));
                expect(cold.game.getCampaignState().stockObjectiveGlobals).toBeUndefined();
                live.step(100);cold.step(100);
                expect(cold.game.campaignResult?.victory).toBe(true);
                expect(objectiveState(cold.game)).toEqual(objectiveState(live.game));
                const state=cold.game.getCampaignState();
                expect(atEnd).toEqual({"7":true,"8":false,"49":true});
                expect(state.stockObjectiveGlobals).toEqual({"7":true,"8":false,"9":true,"49":true});
                const next=resolveNextCampaignLaunch(launch,campaignCatalog,{result:cold.game.campaignResult,campaignState:state})!;
                expect(next.mapFile).toBe(route==="primary"?"ridge.map":"river.map");
                // Prior seed/alias is not mutated (Retry must start with these).
                expect(launch.globalVariables).toEqual({"008":true,"0":false,"1":false,"60":true});
                expect(next.globalVariables).toEqual({"7":true,"8":false,"9":true,"49":true,"0":false,"1":false,"60":true});
                const following=startBranchingCampaign(undefined,campaignLaunchToGameScreenParams(next).gameOpts,1,consumeCampaignObjectives,undefined,true,false,true);
                try {
                    following.step(20);
                    expect(objectiveState(following.game).globals).toEqual([true,false,true,false]);
                    expect(objectiveState(following.game).locals).toEqual([true,true,true,false]);
                    expect(following.game.triggers.getGlobalVariable(60)).toBe(true);
                    expect(following.game.triggers.getGlobalVariable(9)).toBe(true);
                    expect(following.game.triggers.getGlobalVariable(1)).toBe(route==="alternate");
                } finally {following.dispose();}
                const retry=startBranchingCampaign(undefined,opts,1,earnCampaignObjectives,undefined,true,false,true);
                try{expect(objectiveState(retry.game).globals).toEqual([false,true,false,false]);}
                finally{retry.dispose();}
            }finally{cold.dispose();}
        }finally{live.dispose();}
        expect(live.game.getCampaignState().stockObjectiveGlobals).toBeUndefined();
    });
}
test("no carry descriptor for actual scripted defeat, nonlocal playback, or Phobos integer runtime",()=>{
    const launch=createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!;
    const opts=campaignLaunchToGameScreenParams(launch).gameOpts;
    const loss=startBranchingCampaign(undefined,opts,2,earnCampaignObjectives,undefined,true,false,true);
    try{
        loss.step(3);loss.select("primary");loss.step(100);
        expect(loss.game.campaignResult?.victory).toBe(false);
        expect(loss.game.getCampaignState().stockObjectiveGlobals).toBeUndefined();
    }finally{loss.dispose();}
    const phobos=startBranchingCampaign(undefined,opts,1,source=>earnCampaignObjectives(source)
        .replace("[VariableNames]","[VariableNames]\n8=Finish,0\n33=LocalOnly,0"),
        {edition:"0.4.0.2",rulesOverlay:new IniFile("[VariableNames]\n7=Seven,0\n8=Eight,19\n12=Integer,513\n49=Flag49,0\n50=Flag50,0")},true,false,true);
    try {
        phobos.step(3);phobos.select("primary");phobos.step(100);
        expect(phobos.game.campaignResult?.victory).toBe(true);
        expect(phobos.game.triggers.phobosVariables).toBeDefined();
        expect(phobos.game.triggers.phobosVariables?.read(true,12)).toBe(513);
        expect(phobos.game.triggers.phobosVariables?.read(true,7)).toBe(1);
        expect(phobos.game.triggers.phobosVariables?.read(true,8)).toBe(0);
        expect(phobos.game.getCampaignState().stockObjectiveGlobals).toBeUndefined();
    }finally{phobos.dispose();}
    const viewer=startBranchingCampaign(undefined,opts,1,source=>source.replace("VICTORY=1,36,0,8","VICTORY=1,13,0,1"),
        undefined,true,true,true);
    try{
        viewer.step(20);
        expect(viewer.game.campaignResult?.victory).toBe(true);
        expect(viewer.game.localPlayer).toBeUndefined();
        expect(viewer.game.getCampaignState().stockObjectiveGlobals).toBeUndefined();
    }finally{viewer.dispose();}
});
test("missing or malformed ordinary transfer descriptor keeps old launch seeds",()=>{
    const launch=createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!;
    launch.globalVariables={"8":true,"0":false};
    for (const dto of [undefined,[],new Date(),{"7":1},{"0":true},{"50":true},{"007":false},{"foo":true}]) {
        const next=resolveNextCampaignLaunch(launch,campaignCatalog,{result:{victory:true,nextScenario:"ridge.map"},
            campaignState:{stockObjectiveGlobals:dto}})!;
        expect(next.globalVariables).toEqual(launch.globalVariables);
    }
    const next=resolveNextCampaignLaunch(launch,campaignCatalog,{result:{victory:false,nextScenario:"ridge.map"},
        campaignState:{stockObjectiveGlobals:{"7":true}}})!;
    expect(next.globalVariables).toEqual(launch.globalVariables);
});
