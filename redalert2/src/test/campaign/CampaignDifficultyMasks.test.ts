import { expect, test } from "bun:test";
import { campaignCatalog, startBranchingCampaign } from "../helpers/BranchingCampaign";
import { campaignLaunchToGameScreenParams, resolveNextCampaignLaunch } from "@/campaign/CampaignLaunch";
import { createCampaignLaunch } from "@/campaign/CampaignSession";
import { difficultyMaskMap,difficultyFlags } from "../helpers/CampaignDifficultyMasks";
import { Replay } from "@/network/gamestate/Replay";
for(const [difficulty,expected] of [["easy",[true,false,false]],["normal",[false,true,false]],["hard",[false,false,true]]] as const) {
    test(`real ${difficulty} timer gates survive a binary save and continue after mission victory`,()=>{
        const launch=createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty})!;
        const opts=campaignLaunchToGameScreenParams(launch).gameOpts;
        const live=startBranchingCampaign(undefined,opts,1,difficultyMaskMap);
        try {
            live.step(3);live.select("primary");live.step(20);
            expect(difficultyFlags(live.game)).toEqual(expected);
            const save=new Replay();save.unserialize(live.checkpoint(true));
            expect(save.gameOpts.difficulty).toBe(difficulty);
            const cold=startBranchingCampaign(save,save.gameOpts,1,difficultyMaskMap);
            try {
                cold.step(save.finishedTick);
                expect(cold.game.getHash()).toBe(live.game.getHash());
                expect(difficultyFlags(cold.game)).toEqual(expected);
                cold.step(100);live.step(100);
                expect(cold.game.campaignResult?.victory).toBe(true);
                expect(cold.game.getHash()).toBe(live.game.getHash());
                const next=resolveNextCampaignLaunch(launch,campaignCatalog,{result:cold.game.campaignResult})!;
                const following=startBranchingCampaign(undefined,campaignLaunchToGameScreenParams(next).gameOpts,1,difficultyMaskMap);
                try {
                    following.step(40);
                    expect(difficultyFlags(following.game)).toEqual(expected);
                } finally {following.dispose();}
            } finally {cold.dispose();}
        } finally {live.dispose();}
    });
}
test("legacy saved hard descriptor without effective difficulty retains actual Normal gates",()=>{
    const launch=createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!;
    const opts=campaignLaunchToGameScreenParams(launch).gameOpts;
    delete opts.difficulty;
    const live=startBranchingCampaign(undefined,opts,1,difficultyMaskMap);
    try{
        live.step(40);
        expect(live.game.campaignSession?.difficulty).toBe("hard");
        expect(difficultyFlags(live.game)).toEqual([false,true,false]);
        const save=new Replay();save.unserialize(live.checkpoint(true));
        expect("difficulty" in save.gameOpts).toBe(false);
        const cold=startBranchingCampaign(save,save.gameOpts,1,difficultyMaskMap);
        try {cold.step(save.finishedTick);expect(cold.game.getHash()).toBe(live.game.getHash());
            expect(difficultyFlags(cold.game)).toEqual([false,true,false]);}
        finally {cold.dispose();}
    }finally{live.dispose();}
});
