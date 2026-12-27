import {expect,test} from "bun:test";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {startBranchingCampaign as start,routes} from "@/test/helpers/BranchingCampaign";
import {outcomeIdentityMap} from "@/test/helpers/CampaignOutcomeIdentity";
import type {Run} from "@/test/helpers/CampaignCoincidentInfantry";
function status(run:Run){
    const g=run.game,r=g.campaignResult,p=g.pendingCampaignOutcome;
    return {hash:g.getHash(),status:run.status(),target:r?.house?.playerListIndex??null,
        house:r?.houseName??null,hold:g.triggers.getAllowWinHoldCount(g.getSoloCampaignHuman()),
        pending:p?[p.kind,p.house?.playerListIndex]:null,defeated:g.getSoloCampaignHuman().defeated};
}
const cases=[
    {name:"colliding Lead victory",nickname:"Guard",action:1,target:"Lead",victory:true,hold:false,route:"primary"},
    {name:"colliding Lead defeat",nickname:"Guard",action:2,target:"Lead",victory:false,hold:false,route:"alternate"},
    {name:"unique-name Lead victory",nickname:"Commander",action:1,target:"Lead",victory:true,hold:false,route:"alternate"},
    {name:"unique-name Lead defeat",nickname:"Commander",action:2,target:"Lead",victory:false,hold:false,route:"primary"},
    {name:"hostile Guard victory",nickname:"Guard",action:1,target:"Guard",victory:false,hold:false,route:"alternate"},
    {name:"hostile Guard defeat",nickname:"Guard",action:2,target:"Guard",victory:true,hold:false,route:"primary"},
    {name:"allied Support victory",nickname:"Guard",action:1,target:"Support",victory:true,hold:false,route:"alternate"},
    {name:"allied Support defeat",nickname:"Guard",action:2,target:"Support",victory:false,hold:false,route:"primary"},
    {name:"deferred Lead victory",nickname:"Guard",action:1,target:"Lead",victory:true,hold:true,route:"alternate"},
    {name:"deferred hostile defeat",nickname:"Guard",action:2,target:"Guard",victory:true,hold:true,route:"primary"},
] as const;
for(const c of cases)test(c.name+" agrees in live, strict solo save/resume and a no-local-player replay viewer",()=>{
    const map=(s:string)=>outcomeIdentityMap(s,c.target,c.hold);
    const launch=(r?:Replay,viewer=false)=>start(r,undefined,c.action,map,undefined,true,viewer,c.nickname);
    const live=launch();let cold:Run|undefined,viewer:Run|undefined,pendingCold:Run|undefined,playback:ReplayTurnManager|undefined;
    try{
        expect(live.game.getSoloCampaignHuman().houseName).toBe("Lead");
        if(c.hold) expect(status(live).hold).toBe(1);
        live.step(3);live.select(c.route);live.step(20);
        const save=new Replay();save.unserialize(live.checkpoint(true));
        cold=launch(save);cold.step(save.finishedTick);expect(status(cold)).toEqual(status(live));
        const trajectory=[status(live)];
        for(let i=0;i<160&&!live.status().ended;i++){
            live.step();cold.step();expect(status(cold)).toEqual(status(live));trajectory.push(status(live));
            if(pendingCold){pendingCold.step();expect(status(pendingCold)).toEqual(status(live));}
            else if(c.hold&&live.game.pendingCampaignOutcome){
                const pendingSave=new Replay();pendingSave.unserialize(live.checkpoint(true));
                pendingCold=launch(pendingSave);pendingCold.step(pendingSave.finishedTick);
                expect(status(pendingCold)).toEqual(status(live));
            }
        }
        const final=status(live);
        expect(final.status).toMatchObject({ended:true,victory:c.victory,next:routes[c.route]});
        expect(final.house).toBe(c.target);expect(final.target).toBe(c.target==="Lead"?0:c.target==="Guard"?1:2);
        expect(final.defeated).toBe(false);
        if(c.hold){
            const pending=trajectory.find(s=>s.pending);
            expect(pending).toBeDefined();expect(pending?.hold).toBe(1);
            expect(pending?.pending).toEqual([c.action===1?"win":"lose",final.target]);
            expect(final.hold).toBe(0);expect(final.status.tick).toBeGreaterThan(pending!.status.tick);
        }
        viewer=launch(undefined,true);
        expect(viewer.game.localPlayer).toBeUndefined();
        const complete=new Replay();complete.unserialize(live.checkpoint(true));
        const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.game,undefined);
        playback=new ReplayTurnManager(viewer.game,complete,f);playback.init();
        const observed=[];
        for(let i=0;i<=complete.finishedTick+1&&!playback.isFinished();i++){
            playback.doGameTurn(0);
            if(viewer.game.currentTick>=save.finishedTick&&!playback.isFinished())observed.push(status(viewer));
            if(playback.getErrorState())break;
        }
        expect(playback.isFinished()).toBe(true);
        expect(observed).toEqual(trajectory);
        expect(status(viewer)).toEqual(final);expect(viewer.game.localPlayer).toBeUndefined();
    }finally{playback?.dispose();viewer?.dispose();pendingCold?.dispose();cold?.dispose();live.dispose();}
});

test("an explicit malformed resolved outcome slot cannot fall back to a colliding display alias",()=>{
    const run=start(undefined,undefined,1,s=>s,undefined,true,false,"Guard");
    try {
        const before=status(run);
        for(const slot of [-1,99,0.5,"0",null]){
            run.game.triggerOutcome={outcome:"won",player:"Guard",playerIndex:slot};
            expect(()=>run.game.end()).toThrow(/Invalid canonical solo campaign outcome player slot/);
            expect(status(run)).toEqual(before);
        }
    }finally{run.dispose();}
});
