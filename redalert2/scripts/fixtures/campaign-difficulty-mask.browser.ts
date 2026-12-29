import { deferredMount, deferredCommon, step, closeLive } from "./campaign-replay-admission.browser";
import { mapText } from "../../src/test/helpers/BranchingCampaign";
import { difficultyMaskMap,difficultyFlags } from "../../src/test/helpers/CampaignDifficultyMasks";
import { mountIniFiles } from "../../src/test/helpers/PhobosIncludeScenario";
import { ResourceLayer } from "../../src/data/vfs/ResourceLayer";
import { CampaignCatalogService } from "../../src/campaign/CampaignService";
import { CampaignSelectionScreen } from "../../src/gui/screen/mainMenu/campaign/CampaignSelectionScreen";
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
const w=window as any,noop=()=>{}, strings={get:(s:string)=>s,has:()=>false};
const menuFields=(title:string)=>`[Battles]
1=BEACON
2=RIDGE
[BEACON]
Scenario=beacon.map
NextScenario=ridge.map
Side=0
Description=${title}
[RIDGE]
Scenario=ridge.map
Side=0
Description=Ridge continuation
`;
const controllerSeam={setMainComponent:noop,toggleMainVideo:noop,showSidebarButtons:noop,hideSidebarButtons:noop};
async function mount(mod:boolean){
    (Engine as any).unloadTheater=noop;
    (MapSupport as any).check=(map:any,t:any,opts:any)=>validateCampaignMapSupport(map,t,opts.campaignSession);
    (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
    (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
    const authored=difficultyMaskMap(mapText());
    const m=await deferredMount(67,authored,{"ridge.map":authored.replace("Credits=10","Credits=17")
        .replace("NextScenario=ridge.map\nAltNextScenario=river.map","EndOfGame=yes")});
    // Actual mounted catalog precedence. The mod lane is an authored
    // data-only override, not a retail or named-mod package.
    mountIniFiles(m.vfs,"base-catalog",{"battlemd.ini":menuFields("Base Relay")},ResourceLayer.BaseGame);
    if(mod)mountIniFiles(m.vfs,"mod-catalog",{"battlemd.ini":menuFields("Mod Relay")},ResourceLayer.ModCore);
    const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("difficulty",{create:true});
    return {m,service:new CampaignCatalogService(m.vfs,"yr",{strings}),manager:new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any))};
}
async function open(env:Awaited<ReturnType<typeof mount>>,params:any,observeEnd=false){
    const screen:any=Object.create(GameScreen.prototype);let scoreRoute:any,end:Promise<void>|undefined;
    Object.assign(screen,deferredCommon(env.m),{localPrefs:{getItem:noop,removeItem:noop},backgroundStorageQueue:Promise.resolve(),
        replayManager:env.manager,toastApi:{push:noop},loadUi:()=>({}),gameAnimationLoop:{stop:noop},
        controller:{goToScreen:(_s:any,p:any)=>scoreRoute=p.route},onGameStart:(_local:any,game:any)=>{
            if(observeEnd){const cb=()=>{end=screen.onGameEnd(game,game.localPlayer,undefined,screen.replay);};
                game.onEnd.subscribe(cb);screen.disposables.add(()=>game.onEnd.unsubscribe(cb));}game.start();
        },handleGameLoadError:(e:any)=>{throw e;},handleMapLoadError:(e:any)=>{throw e;}});
    await screen.onEnter(params);
    if(!screen.game)throw Error("No actual mission game");
    return {screen,async result(){if(!end)throw Error("No scripted outcome");await end;return scoreRoute;}};
}
function read(screen:any){const g=screen.game;return {tick:g.currentTick,hash:g.getHash(),flags:difficultyFlags(g),
    effective:screen.replay.gameOpts.difficulty??null,selected:g.campaignSession?.difficulty,map:screen.replay.gameOpts.mapName,
    credits:g.localPlayer.credits};}
w.openDifficultyMenu=async(mod:boolean)=>{
    const env=await mount(mod),target=document.createElement("main");document.body.replaceChildren(target);
    let route:any;
    const screen=new CampaignSelectionScreen(strings,makeScoreRenderer(target),{goToScreen:(_s:any,p:any)=>route=p},
        undefined,{service:env.service});
    screen.setController({...controllerSeam,setSidebarButtons:noop} as any);
    await screen.onEnter();
    w.playSelectedDifficulty=async()=>{
        if(!route)throw Error("Menu didn't launch");
        const {screen:live}=await open(env,route);step(live,3);
        const game=live.game,actor=game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.tile.ry===22);
        new UnitSelectionHandler(undefined,undefined,game.localPlayer,game.getUnitSelection(),undefined,2).selectSingleUnit(actor);
        step(live,20);await live.saveGame(game);
        const saved=read(live);
        closeLive(live);return saved;
    };
    return {catalog:screen.getCatalog()?.campaigns[0]?.presentation.title,winning:env.m.vfs.explain("battlemd.ini").winner?.archive};
};
w.restoreDifficulty=async(mod:boolean)=>{
    const env=await mount(mod);let route:any;
    const load:any=Object.create(LoadGameScreen.prototype),entry=(await env.manager.loadList())[0];
    Object.assign(load,{strings,selectedSave:entry,replayManager:env.manager,errorHandler:{handle:(e:any)=>{throw e;}},
        messageBoxApi:{show:(s:string)=>{throw Error(s);}},rootController:{goToScreen:(_s:any,p:any)=>route=p}});
    await load.loadSelectedSave();
    const {screen,result}=await open(env,route,true);
    while(screen.gameTurnMgr.isResuming())screen.gameTurnMgr.doGameTurn(0);
    const restored=read(screen);
    while(screen.game.currentTick<180&&screen.game.status!==2)step(screen,1);
    const scoreRoute=await result(),finished=read(screen),victory=screen.game.campaignResult.victory;
    const target=document.createElement("main"),nav=document.createElement("nav");document.body.replaceChildren(target,nav);
    let next:any;
    const score=new ScoreScreen(strings,makeScoreRenderer(target),undefined,undefined,{goToScreen:(_s:any,p:any)=>next=p},
        {catalog:await env.service.loadAsync()});
    score.setController({...controllerSeam,setSidebarButtons:(rows:any[])=>{
        nav.replaceChildren();for(const row of rows){const b=document.createElement("button");b.textContent=row.label;b.onclick=row.onClick;nav.appendChild(b);}
    }} as any);
    await score.onEnter(scoreRoute.params);
    w.continueDifficulty=async()=>{
        closeLive(screen);if(!next)throw Error("Score didn't continue");
        const {screen:following}=await open(env,next);step(following,40);
        const result=read(following);closeLive(following);return result;
    };
    return {restored,finished,victory};
};
