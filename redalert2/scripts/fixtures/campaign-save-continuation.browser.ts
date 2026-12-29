import { deferredMount, deferredCommon, step, closeLive } from "./campaign-replay-admission.browser";
import { campaignCatalog, mapText } from "../../src/test/helpers/BranchingCampaign";
import { campaignLaunchToGameScreenParams } from "../../src/campaign/CampaignLaunch";
import { MapSupport, validateCampaignMapSupport } from "../../src/engine/MapSupport";
import { Engine } from "../../src/engine/Engine";
import { MapDigest } from "../../src/engine/MapDigest";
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
import { Gui } from "../../src/Gui";
import { version } from "../../src/version";

const noop = () => {}, strings = { get:(key:string) => key };
const serializedDigest=async(payload:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(payload))),
    x=>x.toString(16).padStart(2,"0")).join("");
type Scenario = { result:1|2; auto:boolean; alternate:boolean; failStartSave?:boolean };
const prefs = {getItem:(k:string)=>localStorage.getItem(k),removeItem:(k:string)=>localStorage.removeItem(k),
    setItem:(k:string,v:string)=>{localStorage.setItem(k,v);return true;}};
async function mount(c:Scenario) {
    // The shell supplies no proprietary HUD or terrain. Actual map loading,
    // game creation, orders, simulation, replay and score routing run.
    (Engine as any).unloadTheater=noop;
    (MapSupport as any).check=(map:any,t:any,opts:any)=>validateCampaignMapSupport(map,t,opts.campaignSession);
    (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
    (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
    const next=(credits:number)=>mapText().replace("Credits=10","Credits="+credits)
        .replace("NextScenario=ridge.map\nAltNextScenario=river.map","EndOfGame=yes");
    const m=await deferredMount(67,mapText(c.result),{"ridge.map":next(17),"river.map":next(19)});
    const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("continuation",{create:true});
    return {m,manager:new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any))};
}
async function open(env:Awaited<ReturnType<typeof mount>>,params:any,observeEnd=false,toasts?:string[]) {
    const screen:any=Object.create(GameScreen.prototype);
    let scoreRoute:any,end:Promise<void>|undefined;
    Object.assign(screen,deferredCommon(env.m),{localPrefs:prefs,backgroundStorageQueue:Promise.resolve(),backgroundCheckpointGeneration:1,
        replayManager:env.manager,toastApi:{push:(s:string)=>toasts?.push(s)},loadUi:()=>({}),gameAnimationLoop:{stop:noop},controller:{goToScreen:(_s:any,p:any)=>scoreRoute=p.route},
        onGameStart:(_local:any,game:any)=>{
            if(observeEnd){const cb=()=>{end=screen.onGameEnd(game,game.localPlayer,undefined,screen.replay);};
                game.onEnd.subscribe(cb);screen.disposables.add(()=>game.onEnd.unsubscribe(cb));}
            game.start();
        },handleGameLoadError:(e:any)=>{throw e;},handleMapLoadError:(e:any)=>{throw e;}});
    await screen.onEnter(params);
    if(!screen.game)throw Error("Campaign did not enter the selected map");
    return {screen,async result(){if(!end)throw Error("Mission never ended");await end;return scoreRoute;}};
}
function select(screen:any,y:number) {
    const g=screen.game,unit=g.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.tile.ry===y);
    new UnitSelectionHandler(undefined,undefined,g.localPlayer,g.getUnitSelection(),undefined,2).selectSingleUnit(unit);
}
const w=window as any;
w.saveForContinuation=async(c:Scenario)=>{
    const env=await mount(c),p=campaignLaunchToGameScreenParams(env.m.launchDef,{playerName:"Guard",timestamp:42000,gameOptions:{gameSpeed:5}});
    const {screen}=await open(env,p);step(screen,3);select(screen,c.alternate?21:22);step(screen,6);
    if(c.auto)await screen.saveBackgroundGameState(screen.game,1);else await screen.saveGame(screen.game);
    const entry=(await env.manager.loadList(true))[0],data=await env.manager.loadReplay(entry);
    const result={tick:data.finishedTick,hash:screen.game.getHash(),title:entry.name,bytes:data.serialize().length,digest:await serializedDigest(data.serialize()),world:!!data.worldState,extension:!!data.extensionState};
    closeLive(screen);return result;
};
w.resumeAndFinish=async(c:Scenario)=>{
    const env=await mount(c);let params:any;
    if(c.auto){const gui:any=Object.create(Gui.prototype);Object.assign(gui,{appVersion:version,localPrefs:prefs});
        params=await gui.loadBackgroundResumeParams(env.manager);}
    else{const entry=(await env.manager.loadList(true))[0],load:any=Object.create(LoadGameScreen.prototype);
        Object.assign(load,{strings,selectedSave:entry,replayManager:env.manager,errorHandler:{handle:(e:any)=>{throw e;}},
            messageBoxApi:{show:(s:string)=>{throw Error(s);}},rootController:{goToScreen:(_s:any,p:any)=>params=p}});
        await load.loadSelectedSave();}
    if(!params?.resumeReplay || params.campaignLaunch)throw Error("Expected real saved-game route, not a fresh campaign launch");
    const {screen,result}=await open(env,params,true);
    while(screen.gameTurnMgr.isResuming())screen.gameTurnMgr.doGameTurn(0);
    const restoredHash=screen.game.getHash(),restoredTick=screen.game.currentTick;
    while(screen.game.currentTick<180&&screen.game.status!==2)step(screen,1);
    const route=await result(),finishedTick=screen.game.currentTick;
    const view=document.createElement("section"),aside=document.createElement("nav");document.body.replaceChildren(view,aside);
    let next:any,menuFallback=false;
    const score=new ScoreScreen(strings,makeScoreRenderer(view),undefined,undefined,
        {goToScreen:(_s:any,p:any)=>next=p},{catalog:campaignCatalog});
    score.setController({setMainComponent:noop,toggleMainVideo:noop,showSidebarButtons:noop,hideSidebarButtons:noop,
        goToScreen:()=>{menuFallback=true;},setSidebarButtons:(buttons:any[])=>{aside.replaceChildren();for(const b of buttons){
            const el=document.createElement("button");el.textContent=b.label;el.onclick=b.onClick;aside.appendChild(el);}}});
    await score.onEnter(route.params);
    w.openContinuation=async()=>{
        const outcome=screen.game.campaignResult?.victory;closeLive(screen);
        if(!next)return {menuFallback,outcome,entered:false};
        const nextMap=next.campaignLaunch.mapFile, file=await env.m.loader.load(nextMap);
        const startToasts:string[]=[];
        const write=env.manager.saveReplay.bind(env.manager);
        if(c.failStartSave)env.manager.saveReplay=async(r,keep)=>{
            if(r.name?.includes(" - mission start"))throw Error("Fixture storage unavailable");
            return write(r,keep);
        };
        const {screen:following}=await open(env,next,false,startToasts);
        env.manager.saveReplay=write;
        const startHash=following.game.getHash();
        const entries=await env.manager.loadList();
        const saveEntry=entries.find(e=>e.name.startsWith("[SAVE] ")&&e.name.includes(" - mission start"));
        const startSave=saveEntry?await env.manager.loadReplay(saveEntry):undefined;
        const previous=entries.find(e=>e.name.startsWith("[SAVE] ")&&e.name.includes(" - 0min"));
        const previousSave=previous?await env.manager.loadReplay(previous):undefined;
        const progress={entries:entries.filter(e=>e.keep).map(e=>({name:e.name,id:e.id})),startHash,
            startSave:startSave?{id:saveEntry!.id,tick:startSave.finishedTick,hashes:startSave.hashCheckpoints,raw:startSave.gameOpts.mapDigest,
                map:startSave.gameOpts.mapName,recordOnly:!startSave.worldState&&!startSave.extensionState,history:startSave.actionRecords.length}:null,
            previous:previousSave?{id:previous!.id,tick:previousSave.finishedTick,map:previousSave.gameOpts.mapName,digest:await serializedDigest(previousSave.serialize())}:null};
        step(following,3);select(following,22);step(following,3);
        const g=following.game;
        const evidence={entered:true,menuFallback,outcome,map:following.replay.gameOpts.mapName,exactMapBytes:following.replay.gameOpts.mapDigest===MapDigest.compute(file),
            tick:g.currentTick,credits:g.localPlayer.credits,armed:g.triggers.getLocalVariable("7"),difficulty:following.getCampaignLaunch().difficulty,
            ended:g.status===2,returnTo:next.returnTo?.screenType,progress,afterHash:g.getHash(),startToasts};
        closeLive(following);return evidence;
    };
    return {restoredHash,restoredTick,finishedTick,buttons:Array.from(aside.querySelectorAll("button"),b=>b.textContent),outcome:route.params.game.campaignResult.victory};
};

// A separate freshly mounted page uses the ordinary Load Game route, not a
// generated continuation route. No launch parameters are inferred here.
w.resumeMissionStart=async(c:Scenario,id:string,tamper=false)=>{
    const env=await mount(c);
    let entry=(await env.manager.loadList()).find(e=>e.id===id)!;
    if(!entry)throw Error("Mission start checkpoint not found");
    if(tamper){
        const damaged=await env.manager.loadReplay(entry);
        damaged.name="[SAVE] tampered mission start";
        damaged.hashCheckpoints=[{tick:0,hash:(damaged.hashCheckpoints[0].hash^1)>>>0}];
        const badId=await env.manager.saveReplay(damaged,true);
        entry=(await env.manager.loadList()).find(e=>e.id===badId)!;
    }
    let params:any;
    const load:any=Object.create(LoadGameScreen.prototype);
    Object.assign(load,{strings,selectedSave:entry,replayManager:env.manager,errorHandler:{handle:(e:any)=>{throw e;}},
        messageBoxApi:{show:(s:string)=>{throw Error(s);}},rootController:{goToScreen:(_s:any,p:any)=>params=p}});
    await load.loadSelectedSave();
    if(!params?.resumeReplay||params.saveMissionStart)throw Error("Expected ordinary Load Game route");
    const {screen}=await open(env,params);
    let refusal:string|undefined;
    try{while(screen.gameTurnMgr.isResuming())screen.gameTurnMgr.doGameTurn(0);}catch(e){refusal=String(e);}
    const g=screen.game, start={tick:g.currentTick,hash:g.getHash(),error:screen.gameTurnMgr.getErrorState(),refusal,
        map:screen.replay.gameOpts.mapName};
    if(!refusal){step(screen,3);select(screen,22);step(screen,3);}
    const result={start,afterHash:g.getHash(),tick:g.currentTick,armed:g.triggers.getLocalVariable("7"),
        saves:(await env.manager.loadList()).filter(e=>e.name.includes(" - mission start")).length};
    closeLive(screen);return result;
};
