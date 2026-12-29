// Shipping GameScreen selection / save and LoadGameScreen cold admission; real
// scenario engine and score route; authored visual/audio-independent fixtures.
import { deferredMount, deferredCommon, step, closeLive } from "./campaign-replay-admission.browser";
import { mapText, campaignCatalog } from "../../src/test/helpers/BranchingCampaign";
import { objectiveMission, type ObjectiveProgram } from "../../src/test/helpers/StockTeamObjectiveScripts";
import { campaignLaunchToGameScreenParams } from "../../src/campaign/CampaignLaunch";
import { MapSupport, validateCampaignMapSupport } from "../../src/engine/MapSupport";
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
async function mount(program:ObjectiveProgram){
    (Engine as any).unloadTheater=noop;
    (MapSupport as any).check=(map:any,t:any,opts:any)=>validateCampaignMapSupport(map,t,opts.campaignSession);
    (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
    (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
    const m=await deferredMount(67,objectiveMission(program,mapText()));
    const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("stock-team-objectives",{create:true});
    return {m,manager:new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any))};
}
async function open(env:Awaited<ReturnType<typeof mount>>,params:any,observeEnd=false){
    const screen:any=Object.create(GameScreen.prototype);let scoreRoute:any,end:Promise<void>|undefined;
    Object.assign(screen,deferredCommon(env.m),{localPrefs:{getItem:noop,removeItem:noop},backgroundStorageQueue:Promise.resolve(),
        replayManager:env.manager,toastApi:{push:noop},loadUi:()=>({}),gameAnimationLoop:{stop:noop},
        controller:{goToScreen:(_s:any,p:any)=>scoreRoute=p.route},
        onGameStart:(_local:any,game:any)=>{if(observeEnd){
            const cb=()=>{end=screen.onGameEnd(game,game.localPlayer,undefined,screen.replay);};
            game.onEnd.subscribe(cb);screen.disposables.add(()=>game.onEnd.unsubscribe(cb));}game.start();
        },handleGameLoadError:(e:any)=>{throw e;},handleMapLoadError:(e:any)=>{throw e;}});
    await screen.onEnter(params);if(!screen.game)throw Error("Mission did not enter");
    return {screen,async scoreRoute(){if(!end)return null;await end;return scoreRoute;}};
}
function read(screen:any){
    const g=screen.game,result=g.campaignResult;
    return {tick:g.currentTick,hash:g.getHash(),scripts:g.teamRuntime.captureState().scripts??[],
        units:g.world.getAllObjects().filter((o:any)=>o.name==="MECHANIC").sort((a:any,b:any)=>a.id-b.id).map((o:any)=>
            ({id:o.id,point:[o.tile.rx,o.tile.ry],tasks:o.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)})),
        flags:[g.triggers.getGlobalVariable(1),g.triggers.getGlobalVariable(7),g.triggers.getGlobalVariable(8),
            g.triggers.getLocalVariable(33),g.triggers.getLocalVariable(8)],
        result:result?{victory:result.victory,scripted:result.scripted,next:result.nextScenario}:null};
}
function finish(screen:any){
    const rows=[];while(screen.game.currentTick<160&&screen.game.status!==2){step(screen,1);rows.push(read(screen));}
    return rows;
}
w.saveTeamObjectives=async(program:ObjectiveProgram)=>{
    const env=await mount(program);
    const run=await open(env,campaignLaunchToGameScreenParams(env.m.launchDef,{playerName:"Guard",timestamp:42000,gameOptions:{gameSpeed:5}}));
    const g=run.screen.game,actor=g.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.tile.ry===22);
    new UnitSelectionHandler(undefined,undefined,g.localPlayer,g.getUnitSelection(),undefined,2).selectSingleUnit(actor);
    step(run.screen,40);const boundary=read(run.screen);await run.screen.saveGame(g);
    const entry=(await env.manager.loadList()).find(e=>e.name.includes(" - 0min"));
    if(!entry)throw Error("Manual team objective save missing");
    const replay=await env.manager.loadReplay(entry);
    const receipt={id:entry.id,marker:replay.gameOpts.stockTeamObjectiveScripts??null,records:replay.actionRecords.map(r=>[r.tick,r.actionType]),
        boundary,trace:finish(run.screen)};
    closeLive(run.screen);return receipt;
};
w.resumeTeamObjectives=async(program:ObjectiveProgram,id:string)=>{
    const env=await mount(program),entry=(await env.manager.loadList()).find(e=>e.id===id);
    let route:any;const loader:any=Object.create(LoadGameScreen.prototype);
    Object.assign(loader,{strings,selectedSave:entry,replayManager:env.manager,errorHandler:{handle:(e:any)=>{throw e;}},
        messageBoxApi:{show:(s:string)=>{throw Error(s);}},rootController:{goToScreen:(_s:any,p:any)=>route=p}});
    await loader.loadSelectedSave();if(!route?.resumeReplay)throw Error("Missing manual resume route");
    const run=await open(env,route,true);
    while(run.screen.gameTurnMgr.isResuming())run.screen.gameTurnMgr.doGameTurn(0);
    const boundary=read(run.screen),trace=finish(run.screen),scoreRoute=await run.scoreRoute();
    closeLive(run.screen);
    if(!scoreRoute)return {boundary,trace,score:null};
    const view=document.createElement("main"),nav=document.createElement("nav");document.body.replaceChildren(view,nav);
    let next:any;
    const score=new ScoreScreen(strings,makeScoreRenderer(view),undefined,undefined,
        {goToScreen:(_s:any,p:any)=>next=p},{catalog:campaignCatalog});
    score.setController({setMainComponent:noop,toggleMainVideo:noop,showSidebarButtons:noop,hideSidebarButtons:noop,
        setSidebarButtons:(rows:any[])=>{nav.replaceChildren();for(const row of rows){const el=document.createElement("button");el.textContent=row.label;el.onclick=row.onClick;nav.appendChild(el);}}});
    await score.onEnter(scoreRoute.params);
    w.nextTeamObjective=()=>({map:next?.gameOpts?.mapName,marker:next?.gameOpts?.stockTeamObjectiveScripts??null,
        globals:next?.campaignLaunch?.globalVariables??null});
    return {boundary,trace,score:{buttons:Array.from(nav.querySelectorAll("button"),b=>b.textContent),
        globals:scoreRoute.params.campaignState?.stockObjectiveGlobals??null}};
};
