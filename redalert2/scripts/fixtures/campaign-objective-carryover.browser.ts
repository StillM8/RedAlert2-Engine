import { deferredMount, deferredCommon, step, closeLive } from "./campaign-replay-admission.browser";
import { mapText,campaignCatalog } from "../../src/test/helpers/BranchingCampaign";
import { earnCampaignObjectives,consumeCampaignObjectives,objectiveState } from "../../src/test/helpers/CampaignObjectiveCarryover";
import { campaignLaunchToGameScreenParams } from "../../src/campaign/CampaignLaunch";
import { MapSupport,validateCampaignMapSupport } from "../../src/engine/MapSupport";
import { Engine } from "../../src/engine/Engine";
import { HudFactory } from "../../src/gui/screen/game/HudFactory";
import { WorldView } from "../../src/gui/screen/game/WorldView";
import { GameScreen } from "../../src/gui/screen/game/GameScreen";
import { ScoreScreen } from "../../src/gui/screen/mainMenu/score/ScoreScreen";
import { LoadGameScreen } from "../../src/gui/screen/mainMenu/loadGame/LoadGameScreen";
import { ReplayManager } from "../../src/gui/ReplayManager";
import { ReplayStorageFileSystem } from "../../src/gui/replay/ReplayStorageFileSystem";
import { RealFileSystemDir } from "../../src/data/vfs/RealFileSystemDir";
import { UnitSelectionHandler } from "../../src/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { makeScoreRenderer } from "../../src/test/helpers/ScoreOutcomeBrowserView";
const w=window as any,noop=()=>{},strings={get:(s:string)=>s};
type Scenario={result:1|2;alternate:boolean};
const initialSeeds={"008":true,"0":false,"1":false,"60":true};
async function mount(c:Scenario){
    (Engine as any).unloadTheater=noop;
    (MapSupport as any).check=(map:any,t:any,opts:any)=>validateCampaignMapSupport(map,t,opts.campaignSession);
    (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
    (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
    const following=(credits:number)=>consumeCampaignObjectives(mapText()).replace("Credits=10","Credits="+credits)
        .replace("NextScenario=ridge.map\nAltNextScenario=river.map","EndOfGame=yes");
    const m=await deferredMount(67,earnCampaignObjectives(mapText(c.result)),{"ridge.map":following(17),"river.map":following(19)});
    const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("campaign-objectives",{create:true});
    return {m,manager:new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any))};
}
async function open(env:Awaited<ReturnType<typeof mount>>,params:any,observeEnd=false){
    const screen:any=Object.create(GameScreen.prototype);let scoreRoute:any,end:Promise<void>|undefined,early:any;
    Object.assign(screen,deferredCommon(env.m),{localPrefs:{getItem:noop,removeItem:noop},backgroundStorageQueue:Promise.resolve(),
        replayManager:env.manager,toastApi:{push:noop},loadUi:()=>({}),gameAnimationLoop:{stop:noop},
        controller:{goToScreen:(_s:any,p:any)=>scoreRoute=p.route},
        onGameStart:(_local:any,game:any)=>{if(observeEnd){
            const cb=()=>{early=game.getCampaignState()?.stockObjectiveGlobals??null;end=screen.onGameEnd(game,game.localPlayer,undefined,screen.replay);};
            game.onEnd.subscribe(cb);screen.disposables.add(()=>game.onEnd.unsubscribe(cb));}
            game.start();
        },handleGameLoadError:(e:any)=>{throw e;},handleMapLoadError:(e:any)=>{throw e;}});
    await screen.onEnter(params);if(!screen.game)throw Error("Mission did not enter");
    return {screen,early:()=>early,async scoreRoute(){if(!end)throw Error("Mission did not finish");await end;return scoreRoute;}};
}
function read(screen:any){
    const g=screen.game;return {...objectiveState(g),terminal:g.triggers.getGlobalVariable(9),route:g.triggers.getGlobalVariable(1),
        outside:g.triggers.getGlobalVariable(60),credits:g.localPlayer.credits,map:screen.replay.gameOpts.mapName};
}
async function load(env:Awaited<ReturnType<typeof mount>>,entry:any,observeEnd=false){
    let route:any;const screen:any=Object.create(LoadGameScreen.prototype);
    Object.assign(screen,{strings,selectedSave:entry,replayManager:env.manager,errorHandler:{handle:(e:any)=>{throw e;}},
        messageBoxApi:{show:(s:string)=>{throw Error(s);}},rootController:{goToScreen:(_s:any,p:any)=>route=p}});
    await screen.loadSelectedSave();
    if(!route?.resumeReplay)throw Error("No ordinary save route");
    const run=await open(env,route,observeEnd);
    while(run.screen.gameTurnMgr.isResuming())run.screen.gameTurnMgr.doGameTurn(0);
    return run;
}
w.saveObjectiveSource=async(c:Scenario)=>{
    const env=await mount(c),launch={...env.m.launchDef,globalVariables:{...initialSeeds}};
    const {screen}=await open(env,campaignLaunchToGameScreenParams(launch,{timestamp:42000,playerName:"Guard",gameOptions:{gameSpeed:5}}));
    step(screen,3);const g=screen.game,actor=g.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.tile.ry===(c.alternate?21:22));
    new UnitSelectionHandler(undefined,undefined,g.localPlayer,g.getUnitSelection(),undefined,2).selectSingleUnit(actor);
    step(screen,20);await screen.saveGame(g);const result=read(screen);
    closeLive(screen);return result;
};
w.resumeObjectiveSource=async(c:Scenario)=>{
    const env=await mount(c),entry=(await env.manager.loadList())[0],run=await load(env,entry,true);
    const restored=read(run.screen);while(run.screen.game.currentTick<180&&run.screen.game.status!==2)step(run.screen,1);
    const route=await run.scoreRoute(),finished=read(run.screen),victory=run.screen.game.campaignResult.victory;
    const early=run.early(),routeGlobals=route.params.campaignState?.stockObjectiveGlobals??null;
    const committed=run.screen.game.getCampaignState()?.stockObjectiveGlobals??null;
    const finishedGame=run.screen.game;
    // The shipping controller leaves/disposes the GameScreen before the score
    // screen enters; only the real completed game is retained by the route.
    closeLive(run.screen);
    const disposedGlobals=finishedGame.getCampaignState()?.stockObjectiveGlobals??null;
    const view=document.createElement("main"),nav=document.createElement("nav");document.body.replaceChildren(view,nav);
    let next:any;
    const score=new ScoreScreen(strings,makeScoreRenderer(view),undefined,undefined,
        {goToScreen:(_s:any,p:any)=>next=p},{catalog:campaignCatalog});
    score.setController({setMainComponent:noop,toggleMainVideo:noop,showSidebarButtons:noop,hideSidebarButtons:noop,
        setSidebarButtons:(rows:any[])=>{nav.replaceChildren();for(const row of rows){const el=document.createElement("button");el.textContent=row.label;el.onclick=row.onClick;nav.appendChild(el);}}});
    await score.onEnter(route.params);
    w.openObjectiveDestination=async()=>{
        if(!next)throw Error("Score did not initiate a destination");
        const {screen}=await open(env,next),initial=read(screen);
        const start=(await env.manager.loadList()).find(e=>e.name.includes(" - mission start"));
        const recorded=start?await env.manager.loadReplay(start):undefined;
        step(screen,20);
        const result={initial,following:read(screen),launchGlobals:next.campaignLaunch.globalVariables??null,
            start:start?{id:start.id,globals:recorded!.gameOpts.campaign.globalVariables,hashes:recorded!.hashCheckpoints}:null};
        closeLive(screen);return result;
    };
    return {restored,finished,victory,early,committed,routeGlobals,disposedGlobals,buttons:Array.from(nav.querySelectorAll("button"),b=>b.textContent)};
};
w.restoreObjectiveDestination=async(c:Scenario,id:string)=>{
    const env=await mount(c),entry=(await env.manager.loadList()).find(e=>e.id===id);
    const {screen}=await load(env,entry),initial=read(screen);step(screen,20);
    const result={initial,following:read(screen)};closeLive(screen);return result;
};
