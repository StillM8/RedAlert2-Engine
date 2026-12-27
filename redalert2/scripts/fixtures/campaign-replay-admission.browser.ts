import "../../src/setupThreeGlobal";
import { Engine, EngineType } from "../../src/engine/Engine";
import { MapDigest } from "../../src/engine/MapDigest";
import { MapSupport, validateCampaignMapSupport } from "../../src/engine/MapSupport";
import { IniSourceLoader } from "../../src/engine/IniSourceLoader";
import { VirtualFileSystem } from "../../src/data/vfs/VirtualFileSystem";
import { asFile, mountIniFiles } from "../../src/test/helpers/PhobosIncludeScenario";
import { mapText, campaignCatalog } from "../../src/test/helpers/BranchingCampaign";
import { authoredCollisionMap } from "../../src/test/helpers/CampaignCoincidentInfantry";
import { rules, art } from "../../src/test/helpers/AuthoredRelayContent";
import { createCampaignLaunch } from "../../src/campaign/CampaignSession";
import { campaignLaunchToGameScreenParams } from "../../src/campaign/CampaignLaunch";
import { GameFactory } from "../../src/game/GameFactory";
import { TerrainType } from "../../src/engine/type/TerrainType";
import { IniFile } from "../../src/data/IniFile";
import { BoxedVar } from "../../src/util/BoxedVar";
import { GameScreen } from "../../src/gui/screen/game/GameScreen";
import { ReplayScreen } from "../../src/gui/screen/replay/ReplayScreen";
import { ReplaySelScreen } from "../../src/gui/screen/replay/ReplaySelScreen";
import { ScreenType } from "../../src/gui/screen/ScreenType";
import { MapFileLoader } from "../../src/gui/screen/game/MapFileLoader";
import { HudFactory } from "../../src/gui/screen/game/HudFactory";
import { WorldView } from "../../src/gui/screen/game/WorldView";
import { CompositeDisposable } from "../../src/util/disposable/CompositeDisposable";
import { ReplayManager } from "../../src/gui/ReplayManager";
import { ReplayStorageFileSystem } from "../../src/gui/replay/ReplayStorageFileSystem";
import { RealFileSystemDir } from "../../src/data/vfs/RealFileSystemDir";
import { Replay } from "../../src/network/gamestate/Replay";
import { UnitSelectionHandler } from "../../src/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { EventType } from "../../src/game/event/EventType";
const w=window as any, noop=()=>{}, strings={get:(key:string)=>key};
const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
const errors:any[]=[], admissions:any[]=[], toasts:string[]=[];
let source:string, includeSource:string, name:string, manager:ReplayManager, gameScreen:any, replayScreen:any, stored:Replay;
let actualCrc:string, effectiveCrc:string|undefined;
function makeMap(include:boolean,changed=false,changedInclude=false){
    const vfs=new VirtualFileSystem(undefined,{info:noop,warn:noop,error:noop});
    const content=source+(changed?"\n; altered raw bytes\n":"");
    mountIniFiles(vfs,"independent fixture",{[name]:content,"scenario.ini":includeSource+(changedInclude?"\n[General]\nMaxIQLevels=6\n":"")});
    (Engine as any).vfs=vfs;
    (Engine as any).iniSourceLoader=new IniSourceLoader(vfs,()=>Engine.getPhobosInheritance(),()=>Engine.getPhobosInclude());
    return new MapFileLoader(undefined,vfs);
}
function common(mapFileLoader:MapFileLoader){
    return {engineVersion:"fixture-version",engineModHash:"fixture-profile",config:{devMode:false},
        strings,disposables:new CompositeDisposable(),runtimeVars:{cheatsEnabled:new BoxedVar(false)},
        pointer:{lock:noop,unlock:noop,setVisible:noop}, viewport:{value:{}}, uiScene:{remove:noop},
        loadingScreenApiFactory:{create:()=>({dispose:noop})},
        sound:{audioSystem:{}}, errorHandler:{handle:(error:any,message:string)=>errors.push([String(error),message])},
        messageBoxApi:{show:(message:string)=>errors.push([message])}, mapFileLoader,
        gameLoader:{clearStaticCaches:noop,load:async(gameId:string,timestamp:number,opts:any,map:any,playerName:any,solo:boolean)=>{
            const game=GameFactory.create(map,terrain as any,rules.clone(),art,new IniFile(),new IniFile(),[],gameId,timestamp,opts,
                {getById(){throw Error("Unexpected noncampaign game");}} as any,solo,{},undefined,new BoxedVar(false),
                new BoxedVar(-1),undefined,"legacy","none",Engine.getPhobosEdition());
            game.init(playerName===undefined?undefined:game.resolveLocalPlayerForSession(playerName));
            admissions.push({playerName:playerName??null,solo,raw:opts.mapDigest,effective:opts.phobosEffectiveMapDigest??null,slot:game.localPlayer?.playerListIndex??null});
            return {game,theater:{type:map.theaterType},hudSide:0,cameoFilenames:[]};
        }},
    };
}
function step(screen:any,n:number){
    for(let i=0;i<n;i++)screen.gameTurnMgr.doGameTurn(screen.game.currentTick*screen.gameTurnMgr.getTurnMillis());
}
function state(game:any){
    return {tick:game.currentTick,hash:game.getHash(),triggerHash:game.triggers.getHash(),local:game.localPlayer?.playerListIndex??null,
        players:game.getAllPlayers().map((p:any)=>[p.playerListIndex,p.houseName??null,p.name,p.getOwnedObjects().map((o:any)=>o.id).sort((a:number,b:number)=>a-b)]),
        units:game.world.getAllObjects().filter((o:any)=>o.name==="MECHANIC").sort((a:any,b:any)=>a.id-b.id).map((o:any)=>[o.id,o.position.subCell,o.owner.playerListIndex]),flags:[30,31,32].map(i=>game.triggers.getLocalVariable(i))};
}
function closeLive(screen:any){
    screen.gameTurnMgr?.dispose();screen.disposables.dispose();
}
async function launch(include:boolean,opts?:any,resumeReplay?:Replay,rawChanged=false,includeChanged=false){
    const screen:any=Object.create(GameScreen.prototype);
    Object.assign(screen,common(makeMap(include,rawChanged,includeChanged)),{replayManager:manager,toastApi:{push:(s:string)=>toasts.push(s)},
        loadUi:()=>({}),onGameStart:(_local:any,game:any)=>game.start()});
    const params=campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!,
        {playerName:"Guard",timestamp:42000,gameOptions:{...opts,gameSpeed:5}});
    if(resumeReplay)Object.assign(params,{resumeReplay,gameOpts:resumeReplay.gameOpts});
    await screen.onEnter(params);
    return screen;
}
async function openViewer(replay:Replay,include:boolean,rawChanged=false,includeChanged=false){
    const screen:any=Object.create(ReplayScreen.prototype);
    Object.assign(screen,common(makeMap(include,rawChanged,includeChanged)),{
        onGameStart:(game:any)=>game.start(),leaveAction:noop});
    await screen.onEnter({replay});
    return screen;
}
w.runAdmission=async(include:boolean)=>{
    // Only licensed art/audio loading and asset-backed view construction are replaced.
    // The real map loader/parser, materializer, support policy, GameScreen.onEnter,
    // replay state/OPFS, ReplaySel admission, ReplayScreen.onEnter and turn managers run.
    Engine.setActiveEngine(EngineType.YurisRevenge);
    Engine.setActiveMod(include?"fixture":undefined,include?["phobos-0.4.0.2","phobos-include"]:[]);
    (Engine as any).prepareMatchContent=async()=>{};
    (Engine as any).unloadTheater=noop;
    (MapSupport as any).check=(map:any,t:any,opts:any)=>validateCampaignMapSupport(map,t,opts.campaignSession);
    (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
    (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
    const launchDef=createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!;
    name=launchDef.mapFile;source=authoredCollisionMap(mapText())+(include?"\n[$Include]\n1=scenario.ini\n":"");
    includeSource="[General]\nMaxIQLevels=5\n";
    makeMap(include);const file=asFile(name,source);actualCrc=MapDigest.compute(file);
    effectiveCrc=Engine.prepareProfileMapInput(file,true).effectiveDigest;
    const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle(include?"include":"stock",{create:true});
    manager=new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
    errors.length=admissions.length=toasts.length=0;
    gameScreen=await launch(include);
    if(!gameScreen.game)throw Error(JSON.stringify(errors));
    const live=gameScreen.game;
    step(gameScreen,3);
    const clicked=live.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.position.subCell===2);
    new UnitSelectionHandler(undefined,undefined,live.localPlayer,live.getUnitSelection(),undefined,2).selectSingleUnit(clicked);
    live.getUnitSelection().addToSelection(live.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.position.subCell===3));
    const rows=[state(live)];
    for(let i=0;i<5;i++){step(gameScreen,1);rows.push(state(live));}
    await gameScreen.saveGame(live);
    const entry=(await manager.loadList())[0];
    stored=await manager.loadReplay(entry);
    const header=await new Replay().parseHeader(await manager.loadSerializedReplay(entry));
    const result:any={include,actualCrc,effectiveCrc:effectiveCrc??null,recordedRaw:stored.gameOpts.mapDigest,
        recordedEffective:stored.gameOpts.phobosEffectiveMapDigest??null,headerOpts:JSON.parse(header.gameOptsSerialized).mapDigest,
        records:stored.actionRecords.map(r=>[r.tick,r.playerId,r.actionType,[...r.data]]),rows,toasts:[...toasts]};
    closeLive(gameScreen);
    // Entry is first admitted by the actual ReplaySelScreen loading method,
    // using the real serialized header from storage, then routed unchanged.
    const selector:any=Object.create(ReplaySelScreen.prototype);
    let routed:any;
    Object.assign(selector,{engineVersion:"fixture-version",engineModHash:"fixture-profile",replayManager:manager,
        selectedReplay:entry,strings,errorHandler:{handle:(e:any,m:string)=>errors.push([String(e),m])},
        messageBoxApi:{show:(s:string)=>errors.push([s])},rootController:{goToScreen:(s:any,p:any)=>{if(s!==ScreenType.Replay)throw Error("Unexpected route");routed=p.replay;}}});
    await selector.loadSelectedReplay();
    if(!routed)throw Error(JSON.stringify(errors));
    replayScreen=await openViewer(routed,include);
    result.admissions=[...admissions];result.errors=[...errors];
    if(!replayScreen.game){
        await replayScreen.onLeave();return result;
    }
    const viewer=replayScreen.game,events:number[][]=[];
    viewer.events.subscribe(EventType.ObjectSelected,(event:any)=>events.push([viewer.currentTick,event.target.id,event.player.playerListIndex]));
    step(replayScreen,3);const viewerRows=[state(viewer)];
    // A viewer can inspect/select a unit without emitting simulation input.
    viewer.getUnitSelection().addToSelection(viewer.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.position.subCell===1));
    for(let i=0;i<5;i++){step(replayScreen,1);viewerRows.push(state(viewer));}
    step(replayScreen,1);
    result.viewer={rows:viewerRows,final:state(viewer),finished:replayScreen.gameTurnMgr.isFinished(),events};
    await replayScreen.onLeave();
    const rejects:any={};
    for(const [label,rawChanged,includeChanged] of [["alteredRaw",true,false],...(include?[["alteredInclude",false,true]]:[])] as [string,boolean,boolean][]){
        errors.length=0;const before=admissions.length;
        const wrong=await openViewer(stored,include,rawChanged,includeChanged);rejects[label]={errors:[...errors],admitted:admissions.length-before};await wrong.onLeave();
    }
    errors.length=0; const missing=new Replay();missing.unserialize(stored.serialize());missing.gameOpts.mapDigest="";
    const before=admissions.length;const old=await openViewer(missing,include);
    rejects.emptyViewer={errors:[...errors],admitted:admissions.length-before};await old.onLeave();
    errors.length=0;const mismatch=await launch(include,{mapDigest:"bad"},undefined);
    rejects.newMismatch={errors:[...errors],admitted:!!mismatch.game};closeLive(mismatch);
    errors.length=0; const badResume=await launch(include,undefined,stored,true);
    rejects.resumeMismatch={errors:[...errors],admitted:!!badResume.game};closeLive(badResume);
    if(include){
        errors.length=0;const dependency=await launch(true,undefined,stored,false,true);
        rejects.resumeIncludeMismatch={errors:[...errors],admitted:!!dependency.game};closeLive(dependency);
    }
    if(!include){
        for(const missingDigest of ["",undefined]){
            missing.gameOpts.mapDigest=missingDigest;
            errors.length=0;const legacy=await launch(false,undefined,missing);step(legacy,stored.finishedTick);
            rejects[missingDigest===""?"legacyResume":"legacyAbsentResume"]={errors:[...errors],admitted:!!legacy.game,raw:legacy.replay.gameOpts.mapDigest,world:state(legacy.game)};closeLive(legacy);
        }
    }
    errors.length=0;const matching=await launch(include,undefined,stored);step(matching,stored.finishedTick);
    result.matchingResume={errors:[...errors],admitted:!!matching.game,raw:matching.replay.gameOpts.mapDigest,world:state(matching.game)};
    closeLive(matching);
    result.rejects=rejects;
    // Stop at the actual GameLoader boundary for modes outside this fix.
    // In particular, never initiate a live network match from the marked options.
    if(!include){
        const probe=async(networkMarked:boolean)=>{
            const savedSource=source;
            if(!networkMarked) source=source.replace("[Basic]","[Basic]\nMultiplayerOnly=yes");
            const opts=campaignLaunchToGameScreenParams(launchDef,{playerName:"Guard",timestamp:42000});
            if(networkMarked){
                opts.gameOpts.cncNetSession={gameId:7,isHost:true,port:4711,protocol:2};
            }else{
                delete opts.gameOpts.isCampaign;delete opts.gameOpts.campaign;
                delete (opts as any).campaignLaunch;delete (opts as any).kind;
            }
            const screen:any=Object.create(GameScreen.prototype);
            let observed:any;
            Object.assign(screen,common(makeMap(false)),{gameLoader:{clearStaticCaches:noop,load:async(_id:string,_ts:number,o:any,map:any,_name:string,solo:boolean)=>{
                observed={raw:o.mapDigest,networkMarked:!!o.cncNetSession,authoredCampaign:map.isCampaign,singlePlayer:solo};
                return new Promise((_resolve,reject)=>reject(new Error("Probe stops at asset loading")));
            }}});
            errors.length=0;await screen.onEnter(opts);closeLive(screen);source=savedSource;
            return observed;
        };
        result.outsideScope={networkMarked:await probe(true),skirmish:await probe(false)};
    }
    return result;
};
