import {expect,test} from "bun:test";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {startBranchingCampaign as start} from "@/test/helpers/BranchingCampaign";
import {exhaustionMap} from "@/test/helpers/CampaignExhaustion";
import type {Run} from "@/test/helpers/CampaignCoincidentInfantry";
import {EventType} from "@/game/event/EventType";

function read(r:Run){
    const g=r.game,lead=g.getPlayerByHouseName("Lead"),result=g.campaignResult;
    return {tick:g.currentTick,hash:g.getHash(),triggerHash:g.triggers.getHash(),ended:r.status().ended,
        authored:g.hasScriptedCampaignOutcome(),result:result?{outcome:result.outcome,victory:result.victory,scripted:result.scripted,next:result.nextScenario}:null,
        humans:[lead.defeated,lead.isObserver,lead.resigned,lead.getOwnedObjects(true).length],
        survivors:[g.getPlayerByHouseName("Guard"),g.getPlayerByHouseName("Support")].map(p=>[p.houseName,p.defeated,p.getOwnedObjects(true).length]),
        enemies:g.alliances.getHostilePlayers().map(p=>[p.first.houseName,p.second.houseName])};
}
const launch=(resume?:Replay,viewer=false,solo=true,target:"Lead"|"Guard"|"Support"|"None"="Lead")=>
    start(resume,undefined,1,s=>exhaustionMap(s,target),undefined,solo,viewer,"Guard");
test("authored DestroyAll of the human in a no-outcome mission loses identically in live, strict resume and no-local-player replay",()=>{
    const live=launch();let cold:Run|undefined,viewer:Run|undefined,p:ReplayTurnManager|undefined;
    try{
        expect(read(live).authored).toBe(false);
        const destroyed:number[][]=[],defeated:number[][]=[];
        live.game.events.subscribe(EventType.ObjectDestroy,(e:any)=>destroyed.push([live.game.currentTick,e.target.id]));
        live.game.events.subscribe(EventType.PlayerDefeated,(e:any)=>defeated.push([live.game.currentTick,e.target.playerListIndex]));
        live.step(3);live.select("primary");live.step(20);
        const save=new Replay();save.unserialize(live.checkpoint(true));
        cold=launch(save);cold.step(save.finishedTick);
        const trajectory=[read(live)];expect(read(cold)).toEqual(trajectory[0]);
        for(let i=0;i<130&&!live.status().ended;i++){live.step();cold.step();expect(read(cold)).toEqual(read(live));trajectory.push(read(live));}
        const terminal=read(live);
        expect(terminal).toMatchObject({ended:true,authored:false,result:{outcome:"force-end",victory:false,scripted:false},humans:[true,false,false,0]});
        expect(terminal.survivors).toEqual([["Guard",false,1],["Support",false,1]]);
        expect(terminal.enemies).toEqual([["Guard","Support"]]);
        expect(destroyed).toHaveLength(2);expect(defeated).toEqual([[terminal.tick-1,0]]);
        for(const recordOnly of [true,false]){
            viewer=launch(undefined,true);expect(viewer.game.localPlayer).toBeUndefined();
            const terminalSave=new Replay();terminalSave.unserialize(live.checkpoint(true));
            // A record-only viewer cannot rely on an end-status copied from
            // a world snapshot; a strict snapshot viewer must agree too.
            if(recordOnly) terminalSave.worldState=terminalSave.extensionState=undefined;
            const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.game,undefined);
            p=new ReplayTurnManager(viewer.game,terminalSave,f);p.init();
            const rows=[];
            for(let i=0;i<=terminalSave.finishedTick&&!p.isFinished();i++){
                p.doGameTurn(0);
                if(viewer.game.currentTick>=save.finishedTick&&!p.isFinished())rows.push(read(viewer));
            }
            expect(p.isFinished()).toBe(true);
            expect(viewer.game.localPlayer).toBeUndefined();expect(read(viewer)).toEqual(terminal);
            expect(rows).toEqual(trajectory);
            p.dispose();viewer.dispose();p=undefined;viewer=undefined;
        }
    }finally{p?.dispose();viewer?.dispose();cold?.dispose();live.dispose();}
});

for(const target of ["Guard","Support","None"] as const)test("no-outcome solo mission preserves nonterminal sandbox behavior: "+target,()=>{
    const r=launch(undefined,false,true,target);try{
        r.step(3);r.select("primary");r.step(130);
        expect(read(r)).toMatchObject({ended:false,authored:false,result:null,humans:[false,false,false,2]});
        if(target==="Guard")expect(read(r).survivors).toEqual([["Guard",true,0],["Support",false,1]]);
        if(target==="Support")expect(read(r).survivors).toEqual([["Guard",false,1],["Support",true,0]]);
        if(target==="None")expect(read(r).survivors).toEqual([["Guard",false,1],["Support",false,1]]);
    }finally{r.dispose();}
});
test("non-solo campaign retains prior local-only mission check and no canonical local viewer",()=>{
    const live=launch(undefined,false,false);try{
        expect(live.game.soloCampaignSelection).toBe(false);
        expect(live.game.getSoloCampaignHuman()).toBeUndefined();
        live.step(3);live.select("primary");live.step(130);
        expect(read(live)).toMatchObject({ended:true,authored:false,result:{victory:false,scripted:false}});
    }finally{live.dispose();}
});

test("non-solo no-local replay retains prior nonterminal result when the same authored destruction occurs",()=>{
    const map=(s:string)=>exhaustionMap(s).replace("VICTORY=1,36,0,8","VICTORY=1,13,0,4");
    const live=start(undefined,undefined,1,map,undefined,false,false,"Guard"),
        viewer=start(undefined,undefined,1,map,undefined,false,true,"Guard");
    let playback:ReplayTurnManager|undefined;
    try{
        live.step(130);
        expect(read(live)).toMatchObject({ended:true,result:{victory:false,scripted:false}});
        const history=new Replay();history.unserialize(live.checkpoint(true));history.worldState=history.extensionState=undefined;
        const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.game,undefined);
        playback=new ReplayTurnManager(viewer.game,history,f);playback.init();
        while(!playback.isFinished())playback.doGameTurn(0);
        expect(viewer.game.getSoloCampaignHuman()).toBeUndefined();expect(viewer.game.localPlayer).toBeUndefined();
        expect(read(viewer)).toEqual({...read(live),ended:false,result:null});
    }finally{playback?.dispose();viewer.dispose();live.dispose();}
});

test("explicit authored ForceEnd remains scripted, not an automatic defeat",()=>{
    const r=start(undefined,undefined,1,s=>s.replace("VICTORY=1,1,0,Lead,0,0,0,0,0","VICTORY=1,69,0,0,0,0,0,0,0"),undefined,true,false,"Guard");
    try{
        r.step(3);r.select("primary");r.step(130);
        expect(r.status()).toMatchObject({ended:true,victory:true});
        expect(r.game.campaignResult).toMatchObject({outcome:"force-end",scripted:true,victory:true});
        expect(r.game.getSoloCampaignHuman().defeated).toBe(false);
    }finally{r.dispose();}
});
