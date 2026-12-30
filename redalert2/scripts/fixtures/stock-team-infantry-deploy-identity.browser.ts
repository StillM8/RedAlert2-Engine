import "./campaign-replay-admission.browser";
import {deferredMount,deferredCommon,step,closeLive} from "./campaign-replay-admission.browser";
import {deployMission,deployRules} from "@/test/helpers/StockTeamDeployScript";
import {ActionsApi} from "@/game/api/ActionsApi";
import {OrderType} from "@/game/order/OrderType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {mapText} from "@/test/helpers/BranchingCampaign";
import {campaignLaunchToGameScreenParams} from "@/campaign/CampaignLaunch";
import {GameScreen} from "@/gui/screen/game/GameScreen";
import {ReplayScreen} from "@/gui/screen/replay/ReplayScreen";
import {ReplaySelScreen} from "@/gui/screen/replay/ReplaySelScreen";
import {LoadGameScreen} from "@/gui/screen/mainMenu/loadGame/LoadGameScreen";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {Gui} from "@/Gui";
import {Engine} from "@/engine/Engine";
import {MapSupport,validateCampaignMapSupport} from "@/engine/MapSupport";
import {HudFactory} from "@/gui/screen/game/HudFactory";
import {WorldView} from "@/gui/screen/game/WorldView";
import {RealFileSystemDir} from "@/data/vfs/RealFileSystemDir";
import {ReplayStorageFileSystem} from "@/gui/replay/ReplayStorageFileSystem";
import {ReplayManager} from "@/gui/ReplayManager";
import {GameStatus} from "@/game/Game";
import {StorageKey} from "@/LocalPrefs";
import {version} from "@/version";

const w=window as any,noop=()=>{},strings={get:(s:string)=>s};
const errors:string[][]=[],admissions:string[]=[];
const prefs={getItem:(key:string)=>localStorage.getItem(key)??undefined,setItem:(key:string,value:string)=>{localStorage.setItem(key,value);return true;},
    removeItem:(key:string)=>localStorage.removeItem(key)};
const errorHandler={handle:(e:any,message:string)=>errors.push([String(e),message])},messageBoxApi={show:(s:string)=>errors.push([s])};
async function mount(){
    (Engine as any).unloadTheater=noop;
    (MapSupport as any).check=(map:any,t:any,opts:any)=>validateCampaignMapSupport(map,t,opts.campaignSession);
    (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
    (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
    errors.length=0;admissions.length=0;
    return deferredMount(67,deployMission("deploy",mapText())+"\n"+deployRules("deploy").toString());
}
async function manager(){
    const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("stock-team-infantry-deploy", {create:true});
    return new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
}
function config(m:Awaited<ReturnType<typeof mount>>){
    const common=deferredCommon(m),load=common.gameLoader.load;
    return {...common,errorHandler,messageBoxApi,gameLoader:{...common.gameLoader,load:async(...args:Parameters<typeof load>)=>{
        const result=await load(...args);admissions.push(Engine.getContentIdentity());return result;
    }}};
}
function freshLive(m:Awaited<ReturnType<typeof mount>>,storage:ReplayManager){
    const live:any=Object.create(GameScreen.prototype);
    Object.assign(live,config(m),{replayManager:storage,toastApi:{push:noop},loadUi:()=>({}),localPrefs:prefs,
        gameAnimationLoop:{stop:noop},controller:{goToScreen:noop},backgroundStorageQueue:Promise.resolve(),backgroundCheckpointGeneration:1,
        onGameStart:(local:any,g:any,_ui:any,queue:any,factory:any)=>{g.start();live.evidenceActions=new ActionsApi(g,factory,queue,local);}});
    return live;
}
const actor=(game:any)=>game.world.getAllObjects().find((o:any)=>o.name==="SENTRY");
const target=(game:any)=>game.getAllPlayers().flatMap((p:any)=>p.getOwnedObjects(true)).find((o:any)=>o.name==="DEPOT");
const state=(game:any)=>({tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),team:game.teamRuntime.captureState(),
    objective:game.triggers.getLocalVariable(8),loss:game.triggers.getLocalVariable(9),ended:game.status===GameStatus.Ended,
    result:game.campaignResult?{victory:game.campaignResult.victory,scripted:game.campaignResult.scripted,next:game.campaignResult.nextScenario}:null,
    actor:actor(game)?{id:actor(game).id,owner:actor(game).owner.playerListIndex,point:[actor(game).tile.rx,actor(game).tile.ry],
        hp:actor(game).healthTrait.getHitPoints(),stance:actor(game).stance,deployed:actor(game).deployerTrait.isDeployed(),
        defaultWeapon:actor(game).attackTrait.selectDefaultWeapon(actor(game)).rules.name,idle:actor(game).unitOrderTrait.isIdle()}:null,
    target:target(game)?{id:target(game).id,hp:target(game).healthTrait.getHitPoints()}:null});
function readyToAttack(game:any){const a=actor(game);return a?.deployerTrait.isDeployed()&&a.stance===StanceType.Deployed&&a.unitOrderTrait.isIdle();}
function attack(live:any){const a=actor(live.game),t=target(live.game);if(!a||!t||a.owner!==live.game.localPlayer||!readyToAttack(live.game))throw Error("No actual ready defensive actor/target");
    live.evidenceActions.orderUnits([a.id],OrderType.Attack,t.id);}
w.writeStockTeamBackground=(marker:any)=>prefs.setItem(StorageKey.BackgroundResume,JSON.stringify(marker));
w.recordStockTeamInfantryDeploy=async(expectDeployment:boolean)=>{
    const m=await mount(),storage=await manager(),live=freshLive(m,storage);
    const params=campaignLaunchToGameScreenParams(m.launchDef,{playerName:"Commander",timestamp:42000,gameOptions:{gameSpeed:5}});
    await live.onEnter(params);if(!live.game)throw Error(JSON.stringify(errors));
    const actor=live.game.localPlayer.getOwnedObjects().find((o:any)=>o.name==="MECHANIC");
    new UnitSelectionHandler(undefined,undefined,live.game.localPlayer,live.game.getUnitSelection(),undefined,2).selectSingleUnit(actor);
    const allRows=[state(live.game)];
    const advance=()=>{step(live,1);allRows.push(state(live.game));};
    while(live.game.currentTick<10)advance();
    if(expectDeployment){
        while(live.game.currentTick<120&&!readyToAttack(live.game))advance();
        if(!readyToAttack(live.game))throw Error("No genuine settled deployment frontier: "+JSON.stringify(state(live.game)));
    }
    const savedState=state(live.game),identity=Engine.getContentIdentity();
    await live.saveGame(live.game);
    const entry=(await storage.loadList(true)).find(e=>e.name.startsWith("[SAVE] "))!;
    const saved=await storage.loadReplay(entry);
    await live.saveBackgroundGameState(live.game,1);
    const background=JSON.parse(prefs.getItem(StorageKey.BackgroundResume)!);
    let attackTick:number|null=null;
    while(live.game.status!==GameStatus.Ended&&live.game.currentTick<260){
        if(attackTick===null&&readyToAttack(live.game)){attackTick=live.game.currentTick;attack(live);}
        advance();
    }
    const outcome=state(live.game);
    // A prior runtime cannot win this script. Its genuine bounded recorded
    // frontier is retained as a partial recording, never labelled victory.
    live.replay.finish(live.game.currentTick);
    const recordingId=await storage.saveReplay(live.replay,true);
    const result={shell:m.shell,identity,recorded:saved.modHash,savedState,outcome,
        allRows,attackTick,rows:allRows.slice(savedState.tick+1),saveId:entry.id,background,recordingId,
        mapDigest:saved.gameOpts.mapDigest,marker:saved.gameOpts.stockTeamObjectiveScripts,engineVersion:saved.engineVersion,
        errors:[...errors],admissions:[...admissions]};
    closeLive(live);return result;
};
w.readStockTeamRecordProof=async(ids:string[])=>{
    const storage=await manager(),entries=await storage.loadList(true);
    return Promise.all(ids.map(async id=>{
        const entry=entries.find(e=>e.id===id);if(!entry)throw Error("Missing actual OPFS record "+id);
        const raw=await storage.loadSerializedReplay(entry),bytes=typeof raw==="string"?await new Blob([raw]).arrayBuffer():await raw.arrayBuffer();
        const record=await storage.loadReplay(entry);
        return {id,bytes:bytes.byteLength,sha256:Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join(""),
            identity:record.modHash,engineVersion:record.engineVersion,mapDigest:record.gameOpts.mapDigest,finishedTick:record.finishedTick,
            marker:record.gameOpts.stockTeamObjectiveScripts,actions:record.actionRecords.map(r=>[r.tick,r.actionType,Array.from(r.data)])};
    }));
};
w.openStockTeamRecord=async({kind,id,frontier}:{kind:string,id:string,frontier:number})=>{
    const m=await mount(),storage=await manager(),entry=(await storage.loadList(true)).find(e=>e.id===id)!;
    const record=await storage.loadReplay(entry);
    let routed:any,restored:any=null,rows:any[]=[],finished=false;
    if(kind==="load"){
        const screen:any=Object.create(LoadGameScreen.prototype);
        Object.assign(screen,{selectedSave:entry,replayManager:storage,strings,errorHandler,messageBoxApi,rootController:{goToScreen:(_s:any,p:any)=>routed=p}});
        await screen.loadSelectedSave();
    }else if(kind==="direct-load"){
        routed={...campaignLaunchToGameScreenParams(m.launchDef,{playerName:record.gameOpts.humanPlayers[0].name,timestamp:record.gameTimestamp*1000,
            gameOptions:record.gameOpts,gameId:record.gameId}),resumeReplay:record,gameOpts:record.gameOpts};
    }else if(kind==="background"){
        const gui:any=Object.create(Gui.prototype);Object.assign(gui,{appVersion:version,localPrefs:prefs});
        routed=await gui.loadBackgroundResumeParams(storage);
    }else if(kind==="direct-viewer")routed=record;
    else{
        const selector:any=Object.create(ReplaySelScreen.prototype);
        Object.assign(selector,{engineVersion:version,engineModHash:m.shell,replayManager:storage,selectedReplay:entry,strings,errorHandler,messageBoxApi,
            rootController:{goToScreen:(_s:any,p:any)=>routed=p.replay}});
        await selector.loadSelectedReplay();
    }
    if(routed&&["load","direct-load","background"].includes(kind)){
        const live=freshLive(m,storage);await live.onEnter(routed);
        if(live.game){
            step(live,record.finishedTick);restored=state(live.game);
            let attacked=false;
            while(live.game.currentTick<frontier&&live.game.status!==GameStatus.Ended){
                if(!attacked&&readyToAttack(live.game)){attack(live);attacked=true;}
                step(live,1);rows.push(state(live.game));
            }
            finished=live.game.currentTick===frontier;
        }
        closeLive(live);
    }else if(routed){
        const viewer:any=Object.create(ReplayScreen.prototype);
        Object.assign(viewer,config(m),{onGameStart:(g:any)=>g.start(),leaveAction:noop});
        await viewer.onEnter({replay:routed});
        if(viewer.game){
            restored=state(viewer.game);
            for(let i=0;i<record.finishedTick;i++){step(viewer,1);rows.push(state(viewer.game));}
            step(viewer,1);finished=viewer.gameTurnMgr.isFinished();
        }
        await viewer.onLeave();
    }
    return {current:Engine.getContentIdentity(),routed:!!routed,restored,rows,finished,errors:[...errors],admissions:[...admissions],
        markerPresent:prefs.getItem(StorageKey.BackgroundResume)!==undefined};
};
