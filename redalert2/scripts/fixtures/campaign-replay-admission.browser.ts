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
import { ScreenType, MainMenuScreenType } from "../../src/gui/screen/ScreenType";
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
    (Engine as any).getContentIdentity=()=>"fixture-profile";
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
    // Stop at the actual GameLoader boundary for the separate network and
    // newly marked offline skirmish scope controls.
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
            const probeLoader=makeMap(false);
            const actualRaw=MapDigest.compute(await probeLoader.load(opts.gameOpts.mapName));
            Object.assign(screen,common(probeLoader),{gameLoader:{clearStaticCaches:noop,load:async(_id:string,_ts:number,o:any,map:any,_name:string,solo:boolean)=>{
                observed={raw:o.mapDigest,actualRaw,offlineSkirmishMarker:o.offlineSkirmishContentIdentity??null,
                    networkMarked:!!o.cncNetSession,authoredCampaign:map.isCampaign,singlePlayer:solo};
                return new Promise((_resolve,reject)=>reject(new Error("Probe stops at asset loading")));
            }}});
            errors.length=0;await screen.onEnter(opts);closeLive(screen);source=savedSource;
            return observed;
        };
        result.outsideScope={networkMarked:await probe(true),skirmish:await probe(false)};
    }
    return result;
};

// Deferred map-container identity: actual Engine rules, VFS mounting and
// identity calculation, with only licensed asset-dependent loader/view seams.
import { GAME_PROFILES } from "../../src/engine/GameProfile";
import { MixEntry } from "../../src/data/MixEntry";
import { VirtualFile } from "../../src/data/vfs/VirtualFile";
import { FileNotFoundError } from "../../src/data/vfs/FileNotFoundError";
import { LoadGameScreen } from "../../src/gui/screen/mainMenu/loadGame/LoadGameScreen";
import { version as appVersion } from "../../src/version";
import { Gui } from "../../src/Gui";
import { StorageKey } from "../../src/LocalPrefs";
function rawMix(entries:Record<string,string>){
    const rows=Object.entries(entries).map(([k,v])=>[k,new TextEncoder().encode(v)] as const);
    const start=6+rows.length*MixEntry.size, bytes=new Uint8Array(start+rows.reduce((n,[,b])=>n+b.length,0)), view=new DataView(bytes.buffer);
    view.setUint16(0,rows.length,true);
    let offset=0;
    rows.forEach(([key,data],i)=>{
        const entry=6+i*MixEntry.size;view.setUint32(entry,MixEntry.hashFilename(key),true);
        view.setUint32(entry+4,offset,true);view.setUint32(entry+8,data.length,true);
        bytes.set(data,start+offset);offset+=data.length;
    });
    return bytes;
}
async function deferredMount(strength:number, authoredMap?:string, extraMaps:Record<string,string>={}, stockStandardModes?:string){
    const launchDef=createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!,name=launchDef.mapFile;
    const data=rawMix({...extraMaps,[name]:authoredMap??authoredCollisionMap(mapText()),"rulesmd.ini":rules.toString().replace("Strength=50","Strength="+strength)});
    const rfs:any={async *getEntriesRecursive(){yield "authored.yro";},async openFile(n:string){
        if(n.toLowerCase()!=="authored.yro")throw new FileNotFoundError(n);
        return VirtualFile.fromBytes(data,n);
    },async findDirectory(){return undefined;}};
    Engine.setActiveEngine(EngineType.YurisRevenge);Engine.setActiveMod(undefined);
    const vfs=await Engine.initVfs(rfs,{info:noop,warn:noop,error:noop},GAME_PROFILES.yr);
    const files:Record<string,string>={};
    for(const n of ["rulesmd.ini","artmd.ini","aimd.ini",Engine.customRulesFileName,Engine.customArtFileName,
        Engine.customMpModesFileName,Engine.shroudFileName,...Engine.mixinRulesFileNames.values(),
        ...Engine.theaterSettings.get(EngineType.YurisRevenge)!.map(t=>t.theaterIni)]) files[n]="";
    files["rulesmd.ini"]=rules.toString();files["artmd.ini"]=art.toString();
    if(stockStandardModes!==undefined){files[Engine.customMpModesFileName]=stockStandardModes;files["fixture.ini"]="";}
    mountIniFiles(vfs,"synthetic-shell",files);
    // The GUI calls this before capturing its consumer identities; maps
    // are still deferred until the actual map-file loader runs.
    await Engine.prepareMatchContent();
    if(vfs.hasArchive("authored.yro"))throw Error("Fixture map archive was not deferred");
    const shell=Engine.getContentIdentity();
    return {shell,vfs,loader:new MapFileLoader(undefined,vfs),launchDef};
}
function deferredCommon(mount:Awaited<ReturnType<typeof deferredMount>>,diagnosticActorName="MECHANIC"){
    return {...common(mount.loader),engineVersion:appVersion,engineModHash:mount.shell,
        gameLoader:{clearStaticCaches:noop,load:async(gameId:string,timestamp:number,opts:any,map:any,playerName:any,solo:boolean)=>{
            await Engine.prepareMatchContent();
            const game=GameFactory.create(map,terrain as any,Engine.getRules(),Engine.getArt(),Engine.getAi(),new IniFile(),[],gameId,timestamp,opts,
                {getById(){throw Error("Unexpected noncampaign game");}} as any,solo,{},undefined,new BoxedVar(false),
                new BoxedVar(-1),undefined,"legacy","none",Engine.getPhobosEdition());
            game.init(playerName===undefined?undefined:game.resolveLocalPlayerForSession(playerName));
            admissions.push({playerName:playerName??null,identity:Engine.getContentIdentity(),hp:game.world.getAllObjects().find(o=>o.name===diagnosticActorName).healthTrait.getHitPoints()});
            return {game,theater:{type:map.theaterType},hudSide:0,cameoFilenames:[]};
        }}};
}
w.runDeferredIdentity=async()=>{
    (Engine as any).unloadTheater=noop;
    (MapSupport as any).check=(map:any,t:any,opts:any)=>validateCampaignMapSupport(map,t,opts.campaignSession);
    (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
    (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
    const m=await deferredMount(67);
    const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("deferred-content",{create:true});
    manager=new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
    const live:any=Object.create(GameScreen.prototype),prefs=new Map<string,string>();
    const localPrefs={getItem:(key:string)=>prefs.get(key),setItem:(key:string,value:string)=>{prefs.set(key,value);return true;},removeItem:(key:string)=>prefs.delete(key)};
    Object.assign(live,deferredCommon(m),{replayManager:manager,toastApi:{push:noop},loadUi:()=>({}),onGameStart:(_local:any,g:any)=>g.start(),
        localPrefs,backgroundStorageQueue:Promise.resolve(),backgroundCheckpointGeneration:1});
    const params=campaignLaunchToGameScreenParams(m.launchDef,{playerName:"Guard",timestamp:42000,gameOptions:{gameSpeed:5}});
    await live.onEnter(params);
    if(!live.game)throw Error(JSON.stringify(errors));
    step(live,3);
    const click=live.game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.position.subCell===2);
    new UnitSelectionHandler(undefined,undefined,live.game.localPlayer,live.game.getUnitSelection(),undefined,2).selectSingleUnit(click);
    step(live,3);
    const liveState=state(live.game),actual=Engine.getContentIdentity(),mapMounted=m.vfs.hasArchive("authored.yro"),winning=m.vfs.explain("rulesmd.ini").winner?.archive;
    await live.saveGame(live.game);const entry=(await manager.loadList())[0],saved=await manager.loadReplay(entry);
    await live.saveBackgroundGameState(live.game,1);
    const marker=JSON.parse(prefs.get(StorageKey.BackgroundResume)!);
    const autoEntry=(await manager.loadList()).find(e=>e.id===marker.replayId)!,auto=await manager.loadReplay(autoEntry);
    closeLive(live);
    const result:any={shell:m.shell,actual,recorded:saved.modHash,autoRecorded:auto.modHash,markerIdentity:marker.modHash,raw:saved.gameOpts.mapDigest,liveState,mapMounted,winning,initialAdmissions:[...admissions]};
    const legacy=new Replay();legacy.unserialize(saved.serialize());legacy.modHash=m.shell;legacy.name="legacy-stale";
    const legacyId=await manager.saveReplay(legacy,true),legacyEntry=(await manager.loadList()).find(e=>e.id===legacyId)!;
    // The loading screen actually compares prepared replay content. Assert
    // fresh startup and already mounted paths independently.
    const loadSelected=async(strength:number,preMount=false,selected=entry,resume=false)=>{
        const mount=await deferredMount(strength);if(preMount){await mount.loader.load(params.gameOpts.mapName!);await Engine.prepareMatchContent();}
        errors.length=0;let routed:any;
        const screen:any=Object.create(LoadGameScreen.prototype);
        Object.assign(screen,{selectedSave:selected,replayManager:manager,strings,errorHandler:{handle:(e:any,msg:string)=>errors.push([String(e),msg])},
            messageBoxApi:{show:(s:string)=>errors.push([s])},rootController:{goToScreen:(_s:any,p:any)=>routed=p}});
        await screen.loadSelectedSave();
        let resumed:any;
        if(resume&&routed){
            const cold:any=Object.create(GameScreen.prototype);
            Object.assign(cold,deferredCommon(mount),{replayManager:manager,toastApi:{push:noop},loadUi:()=>({}),onGameStart:(_local:any,g:any)=>g.start()});
            await cold.onEnter(routed);
            if(cold.game){step(cold,saved.finishedTick);resumed={state:state(cold.game),identity:cold.replay.modHash};}
            closeLive(cold);
        }
        return {shell:mount.shell,current:Engine.getContentIdentity(),routed:!!routed,errors:[...errors],resumed};
    };
    result.sameFresh=await loadSelected(67,false,entry,true);
    result.sameMounted=await loadSelected(67,true);
    result.changedFresh=await loadSelected(73);
    result.legacyFresh=await loadSelected(67,false,legacyEntry);
    // Real replay list admission and observer entry from a newly prepared shell;
    // explicitly invoke the viewer with a changed archive too, exercising its
    // independent defense rather than relying solely on the list gate.
    const viewer=async(strength:number,selected=entry,bypass=false)=>{
        const mount=await deferredMount(strength);errors.length=0;let routed:any;
        const selector:any=Object.create(ReplaySelScreen.prototype);
        Object.assign(selector,{engineVersion:appVersion,engineModHash:mount.shell,replayManager:manager,selectedReplay:selected,
            strings,errorHandler:{handle:(e:any,msg:string)=>errors.push([String(e),msg])},
            messageBoxApi:{show:(s:string)=>errors.push([s])},rootController:{goToScreen:(_s:any,p:any)=>routed=p.replay}});
        if(bypass)routed=await manager.loadReplay(selected);else await selector.loadSelectedReplay();
        let viewed:any;
        if(routed){
            const screen:any=Object.create(ReplayScreen.prototype);
            Object.assign(screen,deferredCommon(mount),{onGameStart:(game:any)=>game.start(),leaveAction:noop});
            await screen.onEnter({replay:routed});
            if(screen.game){
                step(screen,saved.finishedTick);step(screen,1);
                viewed={state:state(screen.game),finished:screen.gameTurnMgr.isFinished()};
            }
            await screen.onLeave();
        }
        return {routed:!!routed,viewed,errors:[...errors],current:Engine.getContentIdentity()};
    };
    result.sameViewer=await viewer(67);
    result.changedSelector=await viewer(73);
    result.changedViewer=await viewer(73,entry,true);
    result.legacyViewer=await viewer(67,legacyEntry,true);
    const background=async(strength:number)=>{
        await deferredMount(strength);prefs.set(StorageKey.BackgroundResume,JSON.stringify(marker));
        const gui:any=Object.create(Gui.prototype);Object.assign(gui,{appVersion,localPrefs});
        const routed=await gui.loadBackgroundResumeParams(manager);
        return {routed:!!routed,identity:routed?.resumeReplay?.modHash??null,markerRetained:prefs.has(StorageKey.BackgroundResume),current:Engine.getContentIdentity()};
    };
    result.sameBackground=await background(67);result.changedBackground=await background(73);
    const staleAuto=new Replay();staleAuto.unserialize(auto.serialize());staleAuto.modHash=m.shell;
    staleAuto.name="[AUTO] legacy-stale";const staleId=await manager.saveReplay(staleAuto,true);
    await deferredMount(67);prefs.set(StorageKey.BackgroundResume,JSON.stringify({...marker,replayId:staleId,modHash:m.shell}));
    const staleGui:any=Object.create(Gui.prototype);Object.assign(staleGui,{appVersion,localPrefs});
    result.legacyBackground={routed:!!await staleGui.loadBackgroundResumeParams(manager),markerRetained:prefs.has(StorageKey.BackgroundResume)};
    // A parseable binary header with malformed option JSON must not admit
    // or trigger map preparation. No legacy text parser fallback.
    const malformed=new Replay();malformed.unserialize(saved.serialize());malformed.name="malformed-options";
    const malformedId=await manager.saveReplay(malformed,true),malformedEntry=(await manager.loadList()).find(e=>e.id===malformedId)!;
    const original=atob(malformed.serialize()),edited=original.replace('{"gameMode":','{!gameMode":');
    if(edited===original)throw Error("Expected encoded fixture options");
    await (manager as any).storage.saveReplayData(malformedEntry,btoa(edited));
    result.malformedSelector=await viewer(67,malformedEntry);
    // Bypass selection/load screens and attempt to resume obsolete identity
    // at GameScreen itself. It must not construct or start a simulation.
    const stale=await deferredMount(67);const screen:any=Object.create(GameScreen.prototype);
    Object.assign(screen,deferredCommon(stale),{replayManager:manager,toastApi:{push:noop},loadUi:()=>({}),onGameStart:(_local:any,g:any)=>g.start()});
    errors.length=0;await screen.onEnter({...params,resumeReplay:legacy,gameOpts:legacy.gameOpts});
    result.directLegacy={game:!!screen.game,errors:[...errors]};closeLive(screen);
    return result;
};

// Checkpoint at the actual first playable boundary, before any input or
// simulation update. Uses the same scoped asset adapters as runAdmission.
w.runTickZeroCheckpoint=async()=>{
    (Engine as any).unloadTheater=noop;
    (MapSupport as any).check=(map:any,t:any,opts:any)=>validateCampaignMapSupport(map,t,opts.campaignSession);
    (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
    (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
    const mounted=await deferredMount(67);
    const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("zero-tick",{create:true});
    manager=new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
    const prefs=new Map<string,string>();
    const localPrefs={getItem:(k:string)=>prefs.get(k),setItem:(k:string,v:string)=>{prefs.set(k,v);return true;},removeItem:(k:string)=>prefs.delete(k)};
    const opts=campaignLaunchToGameScreenParams(mounted.launchDef,{playerName:"Guard",timestamp:42000,gameOptions:{gameSpeed:5}});
    const open=async(mount:Awaited<ReturnType<typeof deferredMount>>,params:any)=>{
        const screen:any=Object.create(GameScreen.prototype);
        Object.assign(screen,deferredCommon(mount),{replayManager:manager,toastApi:{push:noop},loadUi:()=>({}),onGameStart:(_local:any,g:any)=>g.start(),localPrefs});
        await screen.onEnter(params);if(!screen.game)throw Error(JSON.stringify(errors));return screen;
    };
    const read=(s:any)=>({...state(s.game),selection:s.game.getUnitSelection().captureState(),
        records:s.replay.actionRecords.map((r:any)=>[r.tick,r.playerId,r.actionType,[...r.data]])});
    const live=await open(mounted,opts);
    const actor=live.game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.position.subCell===1);
    live.game.getUnitSelection().addUnitsToGroup(4,[actor]);
    const zero=read(live);
    await live.saveGame(live.game);
    const entry=(await manager.loadList())[0],saved=await manager.loadReplay(entry);
    const result:any={zero,identity:saved.modHash,actor:actor.id,meta:{tick:saved.finishedTick,records:saved.actionRecords,
        pending:(saved.extensionState as any).pendingSoloCampaignSelections??null,selection:(saved.worldState as any).selection,world:!!saved.worldState,extension:!!saved.extensionState}};
    // Do not keep multiple actual GameScreens alive at once (their screen
    // lifecycle shares cancellation and debug registrations).
    live.game.getUnitSelection().selectGroup(4);
    result.rows=[];
    for(let i=0;i<8;i++){step(live,1);result.rows.push(read(live));}
    closeLive(live);
    const load=async(selected:any)=>{
        const mount=await deferredMount(67);let routed:any;
        const loader:any=Object.create(LoadGameScreen.prototype);
        Object.assign(loader,{selectedSave:selected,replayManager:manager,strings,errorHandler:{handle:(e:any,msg:string)=>errors.push([String(e),msg])},
            messageBoxApi:{show:(s:string)=>errors.push([s])},rootController:{goToScreen:(_s:any,p:any)=>routed=p}});
        errors.length=0;await loader.loadSelectedSave();if(!routed)throw Error(JSON.stringify(errors));
        return open(mount,routed);
    };
    const cold=await load(entry);
    result.before=read(cold);
    // This is the same restore loop used by GameScreen.onGameStart, whose
    // presentation-dependent entry is adapted above.
    const resume=(screen:any)=>{let turns=0;while(screen.gameTurnMgr.isResuming()&&!screen.gameTurnMgr.getErrorState()&&screen.gameTurnMgr.doGameTurn(0))++turns;return turns;};
    result.resumeTurns=resume(cold);result.restored=read(cold);
    await cold.saveGame(cold.game);
    cold.game.getUnitSelection().selectGroup(4);
    result.coldRows=[];
    for(let i=0;i<8;i++){step(cold,1);result.coldRows.push(read(cold));}
    closeLive(cold);
    // Exercise the actual replay selector/playback route at zero, including
    // the prepared content identity on a freshly mounted shell.
    const viewMount=await deferredMount(67);let replay:any;
    const selector:any=Object.create(ReplaySelScreen.prototype);
    Object.assign(selector,{engineVersion:appVersion,engineModHash:viewMount.shell,replayManager:manager,selectedReplay:entry,
        strings,errorHandler:{handle:(e:any,msg:string)=>errors.push([String(e),msg])},
        messageBoxApi:{show:(s:string)=>errors.push([s])},rootController:{goToScreen:(_s:any,p:any)=>replay=p.replay}});
    await selector.loadSelectedReplay();if(!replay)throw Error(JSON.stringify(errors));
    const viewer:any=Object.create(ReplayScreen.prototype);
    Object.assign(viewer,deferredCommon(viewMount),{onGameStart:(g:any)=>g.start(),leaveAction:noop});
    await viewer.onEnter({replay});
    viewer.gameTurnMgr.doGameTurn(0);
    result.viewer={...state(viewer.game),selection:viewer.game.getUnitSelection().captureState(),finished:viewer.gameTurnMgr.isFinished()};
    await viewer.onLeave();
    // Prove strict refusal on parseable, same-identity OPFS saves that previously
    // skipped the restorers. A different group saved above makes mutation visible.
    result.rejected=[];
    for(const field of ["worldState","extensionState"] as const){
        const altered=new Replay();altered.unserialize(saved.serialize());(altered[field] as any).version=987654;
        altered.name="malformed-"+field;const id=await manager.saveReplay(altered,true);
        const item=(await manager.loadList()).find(e=>e.id===id)!;
        const refused=await load(item),before=read(refused);let error:string|undefined;
        try{resume(refused);}catch(e){error=String(e);}
        result.rejected.push({field,error:error??null,errorState:refused.gameTurnMgr.getErrorState(),
            before,after:read(refused),next:refused.gameTurnMgr.doGameTurn(0)});
        closeLive(refused);
    }
    return result;
};

import { outcomeIdentityMap } from "../../src/test/helpers/CampaignOutcomeIdentity";
import { exhaustionMap } from "../../src/test/helpers/CampaignExhaustion";
import { ScoreScreen } from "../../src/gui/screen/mainMenu/score/ScoreScreen";
import { makeScoreRenderer } from "../../src/test/helpers/ScoreOutcomeBrowserView";
w.runOutcomeIdentity=async(c:{action:1|2;target:"Lead"|"Guard"|"Support";hold:boolean;route:"primary"|"alternate";exhaustion?:boolean})=>{
    (Engine as any).unloadTheater=noop;
    (MapSupport as any).check=(map:any,t:any,opts:any)=>validateCampaignMapSupport(map,t,opts.campaignSession);
    (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
    (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
    const authored=c.exhaustion?exhaustionMap(mapText(c.action),c.target):outcomeIdentityMap(mapText(c.action),c.target,c.hold);
    const mount=()=>deferredMount(67,authored),m=await mount();
    const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("outcome-"+c.action+c.target+Number(c.hold)+(c.exhaustion?"-exhaustion":""),{create:true});
    manager=new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
    const prefs=new Map<string,string>();
    const localPrefs={getItem:(k:string)=>prefs.get(k),setItem:(k:string,v:string)=>{prefs.set(k,v);return true;},removeItem:(k:string)=>prefs.delete(k)};
    const params=campaignLaunchToGameScreenParams(m.launchDef,{playerName:"Guard",timestamp:42000,gameOptions:{gameSpeed:5}});
    const open=async(mount:Awaited<ReturnType<typeof deferredMount>>,p:any)=>{
        const screen:any=Object.create(GameScreen.prototype);
        Object.assign(screen,deferredCommon(mount),{replayManager:manager,toastApi:{push:noop},loadUi:()=>({}),onGameStart:(_local:any,g:any)=>g.start(),localPrefs});
        await screen.onEnter(p);if(!screen.game)throw Error(JSON.stringify(errors));return screen;
    };
    const read=(g:any)=>{
        const r=g.campaignResult,p=g.pendingCampaignOutcome,h=g.getSoloCampaignHuman();
        return {tick:g.currentTick,hash:g.getHash(),triggerHash:g.triggers.getHash(),ended:g.status===2,
            result:r?{outcome:r.outcome,victory:r.victory,house:r.houseName,slot:r.house?.playerListIndex,next:r.nextScenario}:null,
            hold:g.triggers.getAllowWinHoldCount(h),pending:p?[p.kind,p.house?.playerListIndex]:null,defeated:h.defeated,
            ...(c.exhaustion?{scripted:r?.scripted??null,observer:h.isObserver,resigned:h.resigned,owned:h.getOwnedObjects(true).length,
                survivors:["Guard","Support"].map(n=>{const p=g.getPlayerByHouseName(n);return [n,p.defeated,p.getOwnedObjects(true).length]}),
                enemies:g.alliances.getHostilePlayers().map((p:any)=>[p.first.houseName,p.second.houseName])}:{})};
    };
    const live=await open(m,params);
    step(live,3);
    const click=live.game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.tile.ry===(c.route==="alternate"?21:22));
    new UnitSelectionHandler(undefined,undefined,live.game.localPlayer,live.game.getUnitSelection(),undefined,2).selectSingleUnit(click);
    step(live,20);
    let extra=0;
    if(c.hold){while(!live.game.pendingCampaignOutcome&&live.game.status!==2&&extra++<150)step(live,1);}
    const checkpoint=read(live.game);
    await live.saveGame(live.game);const entry=(await manager.loadList())[0],saved=await manager.loadReplay(entry);
    const liveRows=[checkpoint];
    for(let i=0;i<160&&live.game.status!==2;i++){step(live,1);liveRows.push(read(live.game));}
    const final=read(live.game);if(!final.ended)throw Error("Authored outcome did not end");
    await live.saveGame(live.game);
    let finalEntry:any,finalReplay:Replay|undefined;
    for(const candidate of await manager.loadList()){const r=await manager.loadReplay(candidate);if(r.finishedTick===final.tick){finalEntry=candidate;finalReplay=r;break;}}
    if(!finalReplay)throw Error("Missing terminal replay");
    // The score screen consumes the actual authored result, not a synthetic
    // boolean or localPlayer.defeated. Check its visible presentation and route.
    const view=document.createElement("section");document.body.replaceChildren(view);
    let routedScore:any;let buttons:any[]=[];
    const labels:Record<string,string>={"gui:gameresultvictory":"Victory!","gui:gameresultdefeat":"Defeat!"};
    const score=new ScoreScreen({get:(k:string)=>labels[k]??k},makeScoreRenderer(view),undefined,undefined,
        {goToScreen:(_s:any,p:any)=>routedScore=p.campaignLaunch?.mapFile},{catalog:campaignCatalog});
    score.setController({toggleMainVideo:noop,setMainComponent:noop,showSidebarButtons:noop,hideSidebarButtons:noop,setSidebarButtons:(b:any[])=>buttons=b});
    await score.onEnter({game:live.game,localPlayer:live.game.localPlayer,singlePlayer:true,tournament:false,returnTo:{screenType:"Home"},
        campaignLaunch:m.launchDef,result:live.game.campaignResult});
    const scoreText=view.querySelector(".game-result")?.textContent,scoreButton=buttons[0]?.label;
    if(buttons[0])await buttons[0].onClick();
    closeLive(live);
    const coldMount=await mount();let routed:any;
    const loader:any=Object.create(LoadGameScreen.prototype);
    errors.length=0;Object.assign(loader,{selectedSave:entry,replayManager:manager,strings,errorHandler:{handle:(e:any,msg:string)=>errors.push([String(e),msg])},
        messageBoxApi:{show:(s:string)=>errors.push([s])},rootController:{goToScreen:(_s:any,p:any)=>routed=p}});
    await loader.loadSelectedSave();if(!routed)throw Error(JSON.stringify(errors));
    const cold=await open(coldMount,routed);while(cold.gameTurnMgr.isResuming())cold.gameTurnMgr.doGameTurn(0);
    const coldRows=[read(cold.game)];for(let i=0;i<160&&cold.game.status!==2;i++){step(cold,1);coldRows.push(read(cold.game));}
    closeLive(cold);
    const viewReplay=async(selected:any)=>{
    const vMount=await mount();let replay:any;
    const selector:any=Object.create(ReplaySelScreen.prototype);
    Object.assign(selector,{engineVersion:appVersion,engineModHash:vMount.shell,replayManager:manager,selectedReplay:selected,
        strings,errorHandler:{handle:(e:any,msg:string)=>errors.push([String(e),msg])},
        messageBoxApi:{show:(s:string)=>errors.push([s])},rootController:{goToScreen:(_s:any,p:any)=>replay=p.replay}});
    await selector.loadSelectedReplay();if(!replay)throw Error(JSON.stringify(errors));
    const viewer:any=Object.create(ReplayScreen.prototype);
    Object.assign(viewer,deferredCommon(vMount),{onGameStart:(g:any)=>g.start(),leaveAction:noop});
    await viewer.onEnter({replay});
    const viewerRows=[];
    for(let i=0;i<=replay.finishedTick+1&&!viewer.gameTurnMgr.isFinished();i++){
        viewer.gameTurnMgr.doGameTurn(0);
        if(viewer.game.currentTick>=saved.finishedTick&&!viewer.gameTurnMgr.isFinished())viewerRows.push(read(viewer.game));
    }
    const observerFinal=read(viewer.game),viewerLocal=viewer.game.localPlayer??null,observerFinished=viewer.gameTurnMgr.isFinished();
    await viewer.onLeave();
    return {viewerRows,observerFinal,viewerLocal,observerFinished};
    };
    const {viewerRows,observerFinal,viewerLocal,observerFinished}=await viewReplay(finalEntry);
    let recordOnly;
    if(c.exhaustion){
        const replay=new Replay();replay.unserialize(finalReplay.serialize());
        replay.worldState=replay.extensionState=undefined;replay.name="record-only exhaustion";
        const id=await manager.saveReplay(replay,true),selected=(await manager.loadList()).find(e=>e.id===id);
        if(!selected)throw Error("Missing record-only terminal replay");
        recordOnly=await viewReplay(selected);
    }
    return {c,checkpoint,final,liveRows,coldRows,viewerRows,observerFinal,viewerLocal,observerFinished,
        record:finalReplay.actionRecords.map(r=>[r.tick,r.playerId,r.actionType,[...r.data]]),scoreText,scoreButton,routedScore,errors:[...errors],recordOnly};
};

import { captureWorldState } from "../../src/game/state/WorldStateSnapshot";
import { captureExtensionState } from "../../src/game/state/ExtensionStateSnapshot";
w.runTerminalRecording=async(c:{action:1|2;exhaustion?:boolean;held?:boolean;route:"primary"|"alternate";terminalInput?:boolean})=>{
    (Engine as any).unloadTheater=noop;
    (MapSupport as any).check=(map:any,t:any,opts:any)=>validateCampaignMapSupport(map,t,opts.campaignSession);
    (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
    (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
    const authored=c.exhaustion?exhaustionMap(mapText(c.action)):outcomeIdentityMap(mapText(c.action),"Lead",!!c.held);
    const mount=()=>deferredMount(67,authored),m=await mount();
    const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("automatic-terminal-"+JSON.stringify(c).replace(/[^a-zA-Z0-9]/g,""),{create:true});
    const storage=new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any);
    const realManager=new ReplayManager(storage);
    let scoreRoute:any,saveTick:number|undefined,saveAsync:Promise<string>|undefined,saveCalls=0,endEventTick:number|undefined,animationStops=0,endTask:Promise<void>|undefined;
    const opts=campaignLaunchToGameScreenParams(m.launchDef,{playerName:"Guard",timestamp:42000,gameOptions:{gameSpeed:5}});
    const prefs=new Map<string,string>();
    const localPrefs={getItem:(k:string)=>prefs.get(k),setItem:(k:string,v:string)=>{prefs.set(k,v);return true;},removeItem:(k:string)=>prefs.delete(k)};
    const live:any=Object.create(GameScreen.prototype);
    Object.assign(live,deferredCommon(m),{localPrefs,backgroundCheckpointGeneration:0,
        replayManager:{saveReplay:(r:Replay)=>{
            // Actual OPFS serialization occurs synchronously at the entry
            // to ReplayManager.saveReplay; keep its exact observed frontier.
            saveCalls++;saveTick=live.game.currentTick;return saveAsync=realManager.saveReplay(r);
        }},toastApi:{push:noop},loadUi:()=>({}),gameAnimationLoop:{stop:()=>animationStops++},
        controller:{goToScreen:(_s:any,p:any)=>scoreRoute=p.route},
        onGameStart:(_local:any,g:any)=>{
            const handle=()=>{endEventTick=g.currentTick;endTask=live.onGameEnd(g,g.localPlayer,undefined,live.replay);};
            g.onEnd.subscribe(handle);live.disposables.add(()=>g.onEnd.unsubscribe(handle));
            g.start();
        }});
    await live.onEnter(opts);
    if(!live.game)throw Error(JSON.stringify(errors));
    const read=(g:any)=>{
        const r=g.campaignResult;
        return {tick:g.currentTick,hash:g.getHash(),triggerHash:g.triggers.getHash(),ended:g.status===2,
            result:r?{outcome:r.outcome,victory:r.victory,house:r.houseName??null,slot:r.house?.playerListIndex??null,next:r.nextScenario,scripted:r.scripted}:null,
            owner:g.getAllPlayers().map((p:any)=>[p.playerListIndex,p.houseName,p.defeated,p.getOwnedObjects(true).map((o:any)=>o.id).sort((a:number,b:number)=>a-b)])};
    };
    step(live,3);
    const clicked=live.game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.tile.ry===(c.route==="alternate"?21:22));
    new UnitSelectionHandler(undefined,undefined,live.game.localPlayer,live.game.getUnitSelection(),undefined,2).selectSingleUnit(clicked);
    const rows=[];
    for(let i=0;i<175&&live.game.status!==2;i++){
        // The authored hold-release timer is known from the existing
        // fixture. The actual final turn also receives a real fresh click.
        if(c.terminalInput&&live.game.currentTick===120){
            const other=live.game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o!==clicked&&o.owner===live.game.localPlayer);
            new UnitSelectionHandler(undefined,undefined,live.game.localPlayer,live.game.getUnitSelection(),undefined,2).selectSingleUnit(other);
        }
        step(live,1);rows.push(read(live.game));
    }
    if(!endTask||!saveAsync)throw Error("Actual GameScreen end handler did not save");
    const final=read(live.game),finalWorld=captureWorldState(live.game),finalExtension=captureExtensionState(live.game);
    const stopped=live.gameTurnMgr.doGameTurn(0);
    const id=await saveAsync,entries=await realManager.loadList(),entry=entries.find(e=>e.id===id)!;
    const recorded=await realManager.loadReplay(entry);
    // Wait for the actual normal score-path delay and use the routed params,
    // not a synthetic result or a manually supplied launch.
    await endTask;
    if(!scoreRoute)throw Error("Actual onGameEnd did not route to score");
    const view=document.createElement("section");document.body.replaceChildren(view);
    let next:any,buttons:any[]=[];
    const labels:Record<string,string>={"gui:gameresultvictory":"Victory!","gui:gameresultdefeat":"Defeat!"};
    const score=new ScoreScreen({get:(k:string)=>labels[k]??k},makeScoreRenderer(view),undefined,undefined,
        {goToScreen:(_s:any,p:any)=>next=p.campaignLaunch?.mapFile},{catalog:campaignCatalog});
    score.setController({toggleMainVideo:noop,setMainComponent:noop,showSidebarButtons:noop,hideSidebarButtons:noop,setSidebarButtons:(b:any[])=>buttons=b});
    await score.onEnter(scoreRoute.params);
    const scoreText=view.querySelector(".game-result")?.textContent,scoreButton=buttons[0]?.label;
    if(buttons[0])await buttons[0].onClick();
    closeLive(live);
    const vMount=await mount();let replay:any;
    const selector:any=Object.create(ReplaySelScreen.prototype);
    Object.assign(selector,{engineVersion:appVersion,engineModHash:vMount.shell,replayManager:realManager,selectedReplay:entry,
        strings,errorHandler:{handle:(e:any,msg:string)=>errors.push([String(e),msg])},
        messageBoxApi:{show:(s:string)=>errors.push([s])},rootController:{goToScreen:(_s:any,p:any)=>replay=p.replay}});
    await selector.loadSelectedReplay();if(!replay)throw Error(JSON.stringify(errors));
    const viewer:any=Object.create(ReplayScreen.prototype);
    Object.assign(viewer,deferredCommon(vMount),{onGameStart:(g:any)=>g.start(),leaveAction:noop});
    await viewer.onEnter({replay});
    const viewedRows=[];
    for(let i=0;i<=replay.finishedTick+1&&!viewer.gameTurnMgr.isFinished();i++){
        viewer.gameTurnMgr.doGameTurn(0);
        if(viewer.game.currentTick>3&&!viewer.gameTurnMgr.isFinished())viewedRows.push(read(viewer.game));
    }
    const viewed=read(viewer.game),viewedWorld=captureWorldState(viewer.game),viewedExtension=captureExtensionState(viewer.game);
    // UI selection is intentionally absent in record-only viewers. Compare
    // simulation and trigger snapshots separately without inventing UI data.
    delete finalWorld.selection;delete viewedWorld.selection;
    const sameWorld=JSON.stringify(finalWorld)===JSON.stringify(viewedWorld),sameExtension=JSON.stringify(finalExtension)===JSON.stringify(viewedExtension);
    const viewerFinished=viewer.gameTurnMgr.isFinished(),viewerLocal=viewer.game.localPlayer??null;
    await viewer.onLeave();
    return {c,endEventTick,saveTick,saveCalls,animationStops,stopped,scoreText,scoreButton,next,final,viewed,rows,viewedRows,sameWorld,sameExtension,viewerFinished,viewerLocal,
        meta:{finishedTick:recorded.finishedTick,keep:entry.keep,world:!!recorded.worldState,extension:!!recorded.extensionState,manifestCount:entries.length,
            history:recorded.actionRecords.map(r=>[r.tick,r.playerId,r.actionType,[...r.data]])},errors:[...errors]};
};

import { terminalSkirmish } from "../../src/test/helpers/TerminalSkirmish";
import { ReplayTurnManager } from "../../src/network/gamestate/ReplayTurnManager";
import { OrderType } from "../../src/game/order/OrderType";
w.runStockTerminalRecording=async()=>{
    const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("automatic-terminal-stock",{create:true});
    const manager=new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
    const live=terminalSkirmish(),screen:any=Object.create(GameScreen.prototype);
    let endEventTick:number|undefined,saveTick:number|undefined,saveCalls=0,animationStops=0,scoreRoute:any,
        saved:Promise<string>|undefined,endTask:Promise<void>|undefined;
    const prefs=new Map<string,string>();
    Object.assign(screen,{isSinglePlayer:true,isLanGame:false,backgroundCheckpointGeneration:0,
        localPrefs:{getItem:(k:string)=>prefs.get(k),removeItem:(k:string)=>prefs.delete(k)},
        gameTurnMgr:live.turns,replay:live.replay,replayManager:{saveReplay:(r:Replay)=>{saveCalls++;saveTick=live.game.currentTick;return saved=manager.saveReplay(r);}},
        gameAnimationLoop:{stop:()=>animationStops++},controller:{goToScreen:(_s:any,p:any)=>scoreRoute=p.route}});
    const onEnd=()=>{endEventTick=live.game.currentTick;endTask=screen.onGameEnd(live.game,live.local,undefined,live.replay);};
    live.game.onEnd.subscribe(onEnd);
    const read=(g:any)=>({tick:g.currentTick,hash:g.getHash(),triggerHash:g.triggers.getHash(),ended:g.status===2,
        players:g.getAllPlayers().map((p:any)=>[p.playerListIndex,p.defeated,p.getOwnedObjects(true).map((o:any)=>o.id).sort((a:number,b:number)=>a-b)])});
    const actor=live.local.getOwnedObjects().find((o:any)=>o.name==="VAN")!;
    live.actions.orderUnits([actor.id],OrderType.Move,20,22);
    const rows=[];
    for(let i=0;i<120&&live.game.status!==2;i++){live.turns.doGameTurn(0);rows.push(read(live.game));}
    if(!saved||!endTask)throw Error("Stock terminal did not save");
    const final=read(live.game),id=await saved;await endTask;
    const item=(await manager.loadList()).find(e=>e.id===id)!,replay=await manager.loadReplay(item);
    if(!scoreRoute)throw Error("Stock terminal did not route");
    const stopped=live.turns.doGameTurn(0);live.game.onEnd.unsubscribe(onEnd);live.dispose();
    const viewer=terminalSkirmish(true),playback=new ReplayTurnManager(viewer.game,replay,viewer.factory);
    playback.init();const observed=[];
    for(let i=0;i<=replay.finishedTick&&!playback.isFinished();i++){
        playback.doGameTurn(0);
        if(!playback.isFinished())observed.push(read(viewer.game));
    }
    const viewed=read(viewer.game),finished=playback.isFinished(),viewerLocal=viewer.game.localPlayer??null;
    playback.dispose();viewer.dispose();
    return {endEventTick,saveTick,saveCalls,animationStops,stopped,final,viewed,rows,observed,finished,viewerLocal,
        campaign:!!scoreRoute.params.game.campaignMode,aborted:scoreRoute.params.aborted??false,
        meta:{tick:replay.finishedTick,records:replay.actionRecords.map(r=>[r.tick,r.playerId,r.actionType,[...r.data]]),world:!!replay.worldState,extension:!!replay.extensionState}};
};

// ReplayRecorder's first real checksum is at the pre-action boundary of tick 300.
w.runCampaignResumeHash=async()=>{
    (Engine as any).unloadTheater=noop;
    (MapSupport as any).check=(map:any,t:any,opts:any)=>validateCampaignMapSupport(map,t,opts.campaignSession);
    (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
    (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
    const authored=outcomeIdentityMap(mapText(),"Lead",true).replace("RELEASE=1,13,0,8","RELEASE=1,13,0,24");
    const mount=()=>deferredMount(67,authored),m=await mount();
    const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("campaign-resume-pre-turn",{create:true});
    const manager=new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
    const opts=campaignLaunchToGameScreenParams(m.launchDef,{playerName:"Guard",timestamp:42000,gameOptions:{gameSpeed:5}});
    const prefs=new Map<string,string>(),localPrefs={getItem:(k:string)=>prefs.get(k),removeItem:(k:string)=>prefs.delete(k)};
    let terminal:Promise<string>|undefined,endTask:Promise<void>|undefined,terminalWrites=0,endRoute:any;
    const open=async(m:Awaited<ReturnType<typeof mount>>,p:any,publish=false)=>{
        const s:any=Object.create(GameScreen.prototype);
        Object.assign(s,deferredCommon(m),{localPrefs,backgroundCheckpointGeneration:0,
            replayManager:{saveReplay:(r:Replay,keep:boolean)=>{const write=manager.saveReplay(r,keep);if(!keep){terminal=write;terminalWrites++;}return write;}},
            onGameStart:(_local:any,g:any)=>{
                if(publish){const end=()=>{endTask=s.onGameEnd(g,g.localPlayer,undefined,s.replay);};
                    g.onEnd.subscribe(end);s.disposables.add(()=>g.onEnd.unsubscribe(end));}
                g.start();
            },loadUi:()=>({}),toastApi:{push:noop},gameAnimationLoop:{stop:noop},controller:{goToScreen:(_s:any,p:any)=>endRoute=p.route}});
        await s.onEnter(p);if(!s.game)throw Error(JSON.stringify(errors));return s;
    };
    const click=(s:any,y:number)=>{
        const actor=s.game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC"&&o.tile.ry===y);
        new UnitSelectionHandler(undefined,undefined,s.game.localPlayer,s.game.getUnitSelection(),undefined,2).selectSingleUnit(actor);
    };
    const read=(g:any)=>[g.currentTick,g.getHash(),g.triggers.getHash(),g.campaignResult?.nextScenario??null,g.status];
    const live=await open(m,opts);step(live,3);click(live,21);step(live,297);
    const hash300=live.game.getHash();
    click(live,22);step(live,10);
    await live.saveGame(live.game);
    const entry=(await manager.loadList())[0],saved=await manager.loadReplay(entry);
    const rows=[read(live.game)];while(live.game.status!==2&&live.game.currentTick<400){step(live,1);rows.push(read(live.game));}
    closeLive(live);
    // Use the other *actual* selection record, not an illegal action/slot/operand.
    const other=await open(await mount(),opts);step(other,3);click(other,22);step(other,297);
    const otherHash=other.game.getHash(),otherRecord=other.replay.actionRecords[0];
    closeLive(other);
    const load=async(entry:any)=>{
        let routed:any;const m=await mount(),loader:any=Object.create(LoadGameScreen.prototype);
        Object.assign(loader,{selectedSave:entry,replayManager:manager,strings,errorHandler:{handle:(e:any,msg:string)=>errors.push([String(e),msg])},
            messageBoxApi:{show:(s:string)=>errors.push([s])},rootController:{goToScreen:(_s:any,p:any)=>routed=p}});
        await loader.loadSelectedSave();if(!routed)throw Error(JSON.stringify(errors));return open(m,routed,true);
    };
    const wrong=new Replay();wrong.unserialize(saved.serialize());wrong.name="[SAVE] mismatched genuine selection history";
    wrong.actionRecords[0]=otherRecord;
    const checkRefusal=async(r:Replay)=>{
        const badId=await manager.saveReplay(r,true),badEntry=(await manager.loadList()).find(e=>e.id===badId)!;
        const bad=await load(badEntry);let refusal:string|null=null;
        try{while(bad.gameTurnMgr.isResuming())bad.gameTurnMgr.doGameTurn(0);}catch(e){refusal=String(e);}
        const result={tick:bad.game.currentTick,hash:bad.game.getHash(),stopped:bad.gameTurnMgr.getErrorState(),
            writes:terminalWrites,refusal};closeLive(bad);return result;
    };
    const rejected=await checkRefusal(wrong);
    // Same mismatch with no snapshot restorers to reject or hide divergence.
    wrong.name="[SAVE] record-only mismatched history";wrong.worldState=wrong.extensionState=undefined;
    const recordOnlyRefusal=await checkRefusal(wrong);
    const cold=await load(entry);while(cold.gameTurnMgr.isResuming())cold.gameTurnMgr.doGameTurn(0);
    const coldRows=[read(cold.game)];while(cold.game.status!==2&&cold.game.currentTick<400){step(cold,1);coldRows.push(read(cold.game));}
    if(!terminal||!endTask)throw Error("No automatic terminal replay");
    const id=await terminal,finalEntry=(await manager.loadList()).find(e=>e.id===id)!,record=await manager.loadReplay(finalEntry);
    await endTask;const scoreRoute=!!endRoute;closeLive(cold);
    const v=await mount();let replay:any;const selector:any=Object.create(ReplaySelScreen.prototype);
    Object.assign(selector,{engineVersion:appVersion,engineModHash:v.shell,replayManager:manager,selectedReplay:finalEntry,strings,
        errorHandler:{handle:(e:any,msg:string)=>errors.push([String(e),msg])},messageBoxApi:{show:(s:string)=>errors.push([s])},
        rootController:{goToScreen:(_s:any,p:any)=>replay=p.replay}});
    await selector.loadSelectedReplay();if(!replay)throw Error(JSON.stringify(errors));
    const viewer:any=Object.create(ReplayScreen.prototype);
    Object.assign(viewer,deferredCommon(v),{onGameStart:(g:any)=>g.start(),leaveAction:noop});
    await viewer.onEnter({replay});const viewedRows=[];
    while(!viewer.gameTurnMgr.isFinished()){viewer.gameTurnMgr.doGameTurn(0);if(viewer.game.currentTick>=310&&!viewer.gameTurnMgr.isFinished())viewedRows.push(read(viewer.game));}
    const noViewerLocal=viewer.game.localPlayer===undefined;await viewer.onLeave();
    const history=(r:Replay)=>r.actionRecords.map(a=>[a.tick,a.playerId,a.actionType,[...a.data]]);
    return {hash300,otherHash,refusal:rejected,recordOnlyRefusal,saved:{tick:saved.finishedTick,hashes:saved.hashCheckpoints,history:history(saved),both:!!saved.extensionState&&!!saved.worldState},
        record:{tick:record.finishedTick,hashes:record.hashCheckpoints,history:history(record),recordsOnly:!record.extensionState&&!record.worldState,keep:finalEntry.keep},
        rows,coldRows,viewedRows,scoreRoute,noViewerLocal,terminalWrites,errors:[...errors]};
};

import { SkirmishScreen } from "../../src/gui/screen/mainMenu/lobby/SkirmishScreen";
import { RootController } from "../../src/gui/screen/RootController";
import { Rules } from "../../src/game/rules/Rules";
import { GameModes } from "../../src/game/ini/GameModes";
import { AiDifficulty } from "../../src/game/gameopts/GameOpts";
import { ActionsApi } from "../../src/game/api/ActionsApi";
import { solidOverlayPack } from "../../src/test/helpers/AuthoredRelayContent";
w.runSkirmishSeedReplay=async(lose=false)=>{
    (Engine as any).unloadTheater=noop;
    // The tile images/art in this authored-only gate cannot support the real
    // renderer's asset validation. The map parser, game admission and replay
    // digest checks still run.
    (MapSupport as any).check=noop;
    (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
    (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
    const authored=`[Basic]
Name=Skirmish seed replay
NewINIFormat=4
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
[Structures]
0=Spawn1,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Spawn2,DEPOT,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0
[Tags]
KILLTAG=0,Eliminate second house,KILL
[Triggers]
KILL=Spawn1,<none>,Eliminate second house,0,1,1,1,0
[Events]
KILL=1,13,0,21
[Actions]
KILL=1,119,0,${lose?"Spawn1":"Spawn2"},0,0,0,0,0`;
    const mount=()=>deferredMount(67,authored),m=await mount();
    const config=(m:Awaited<ReturnType<typeof mount>>)=>({...deferredCommon(m),gameLoader:{
        clearStaticCaches:noop,load:async(gameId:string,timestamp:number,opts:any,map:any,playerName:any,solo:boolean)=>{
            await Engine.prepareMatchContent();
            const cfg=Engine.getRules(),modes=new GameModes(new IniFile("[Battle]\n0=Battle,Seed fixture,fixture.ini,standard,yes"),()=>cfg);
            const game=GameFactory.create(map,terrain as any,cfg,Engine.getArt(),Engine.getAi(),new IniFile(),[],gameId,timestamp,opts,modes,solo,{},undefined,
                new BoxedVar(false),new BoxedVar(-1),undefined,"legacy","none",Engine.getPhobosEdition());
            game.init(playerName===undefined?undefined:game.resolveLocalPlayerForSession(playerName));
            return {game,theater:{type:map.theaterType},hudSide:0,cameoFilenames:[]};
        }}});
    const raw=await m.loader.load(m.launchDef.mapFile);
    const opts={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
        mapName:m.launchDef.mapFile,mapTitle:"Seed fixture",mapDigest:MapDigest.compute(raw),mapSizeBytes:raw.getBytes().length,mapOfficial:false,
        humanPlayers:[{name:"Blue",countryId:-2,colorId:-2,startPos:0,teamId:0}],
        aiPlayers:[{difficulty:AiDifficulty.Medium,countryId:-2,colorId:-2,startPos:1,teamId:1}]};
    let launched:any;const lobby:any=Object.create(SkirmishScreen.prototype);
    const root=new RootController({});root.goToScreen=(_screen,p)=>{launched=p;};
    Object.assign(lobby,{playerName:"Blue",pregameController:{getGameOpts:()=>opts,meetsMinimumTeams:()=>true},rootController:root});
    const originalNow=Date.now;try{Date.now=()=>1798358400123;lobby.handleStartGame();}finally{Date.now=originalNow;}
    if(!launched)throw Error("Actual skirmish launch did not route");
    const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("skirmish-seed",{create:true});
    const manager=new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
    let terminal:Promise<string>|undefined,endTask:Promise<void>|undefined,route:any;
    const live:any=Object.create(GameScreen.prototype);
    Object.assign(live,config(m),{localPrefs:{getItem:noop,removeItem:noop},
        replayManager:{saveReplay:(r:Replay)=>terminal=manager.saveReplay(r)},loadUi:()=>({}),toastApi:{push:noop},gameAnimationLoop:{stop:noop},controller:{goToScreen:(_s:any,p:any)=>route=p.route},
        onGameStart:(_local:any,g:any,_ui:any,queue:any,factory:any)=>{
            live.actions=new ActionsApi(g,factory,queue,g.localPlayer);
            const end=()=>{endTask=live.onGameEnd(g,g.localPlayer,undefined,live.replay);};
            g.onEnd.subscribe(end);live.disposables.add(()=>g.onEnd.unsubscribe(end));g.start();
        }});
    await live.onEnter(launched);if(!live.game)throw Error(JSON.stringify(errors));
    const read=(g:any)=>({tick:g.currentTick,hash:g.getHash(),random:g.prng.getHash(),ended:g.status===2,
        players:g.getCombatants().map((p:any)=>[p.playerListIndex,p.name,p.country.id,p.color.asHexString(),p.defeated])});
    const start=read(live.game);
    const actor=live.game.localPlayer.getOwnedObjects().find((o:any)=>o.name==="VAN");
    live.actions.orderUnits([actor.id],OrderType.Move,20,22);
    const rows=[];while(live.game.status!==2&&live.game.currentTick<360){step(live,1);rows.push(read(live.game));}
    if(!terminal||!endTask)throw Error("No terminal replay "+JSON.stringify(rows.at(-1)));
    const id=await terminal,entry=(await manager.loadList()).find(e=>e.id===id)!,record=await manager.loadReplay(entry);
    await endTask;const done=!!route;
    // Use the actual score route emitted by GameScreen, retaining real ScoreTable
    // JSX and sidebar callbacks; adapt only presentation and final navigation.
    const scoreView=document.createElement("section");document.body.replaceChildren(scoreView);
    let buttons:any[]=[],destination:any,rootDestination:any;
    const labels:Record<string,string>={"gui:gameresultvictory":"Victory!","gui:gameresultdefeat":"Defeat!"};
    const score=new ScoreScreen({get:(k:string)=>labels[k]??k},makeScoreRenderer(scoreView),undefined,undefined,
        {goToScreen:(screen:any,params:any)=>rootDestination={screen,params}},{catalog:campaignCatalog});
    score.setController({toggleMainVideo:noop,setMainComponent:noop,showSidebarButtons:noop,hideSidebarButtons:noop,
        goToScreen:(screen:any,params:any)=>destination={screen,params},setSidebarButtons:(b:any[])=>buttons=b});
    await score.onEnter(route.params);
    const resultText=scoreView.querySelector(".game-result")?.textContent??null;
    if(buttons[0])await buttons[0].onClick();
    const scoreResult={resultText,buttons:buttons.map(b=>b.label),destination:destination??null,rootDestination:rootDestination??null,
        expectedReturn:{screen:launched.returnTo.screenType,params:launched.returnTo.params},
        campaignState:route.params.campaignState??null,campaign:route.params.campaign??null,gameCampaign:live.game.campaignMode,
        skirmish:MainMenuScreenType.Skirmish};
    closeLive(live);
    const view=await mount();let replay:any,details:any;
    const selector:any=Object.create(ReplaySelScreen.prototype);
    Object.assign(selector,{engineVersion:appVersion,engineModHash:view.shell,replayManager:manager,selectedReplay:entry,strings,
        rules:new Rules(Engine.getRules()),form:{applyOptions:(f:any)=>{const options:any={};f(options);details=options.selectedReplayDetails;}},
        errorHandler:{handle:(e:any,msg:string)=>errors.push([String(e),msg])},messageBoxApi:{show:(s:string)=>errors.push([s])},
        rootController:{goToScreen:(_s:any,p:any)=>replay=p.replay}});
    selector.loadReplayDetails(entry);await selector.replayDetailsTask.wait();
    await selector.loadSelectedReplay();if(!replay)throw Error(JSON.stringify(errors));
    const viewer:any=Object.create(ReplayScreen.prototype);Object.assign(viewer,config(view),{onGameStart:(g:any)=>g.start(),leaveAction:noop});
    await viewer.onEnter({replay});const viewerStart=read(viewer.game),observed=[];let desync:string|null=null;
    try{while(!viewer.gameTurnMgr.isFinished()){viewer.gameTurnMgr.doGameTurn(0);if(!viewer.gameTurnMgr.isFinished())observed.push(read(viewer.game));}}
    catch(e){desync=String(e);}
    const viewerTime=viewer.game.startTimestamp,finished=viewer.gameTurnMgr.isFinished(),viewerLocal=viewer.game.localPlayer??null;
    await viewer.onLeave();
    return {launch:{gameId:launched.gameId,timestamp:launched.timestamp},start,viewerStart,viewerTime,desync,done,finished,viewerLocal,rows,observed,details,scoreResult,
        entry:{keep:entry.keep,timestamp:record.gameTimestamp,gameId:record.gameId,tick:record.finishedTick,hashes:record.hashCheckpoints,
            history:record.actionRecords.map(r=>[r.tick,r.playerId,r.actionType]),recordOnly:!record.worldState&&!record.extensionState},errors:[...errors]};
};


// An actual two-human non-solo engine game and the shipping end handler.
// The LAN transport boundary is deliberately not connected in this fixture.
import { GameTurnManager } from "../../src/game/GameTurnManager";
w.runNonSoloScoreRoute=async()=>{
    const source=terminalSkirmish(false,false),game=source.game,local=source.local;
    const turns=new GameTurnManager(game);
    const screen:any=Object.create(GameScreen.prototype);
    let route:any,finish:Promise<void>|undefined,left=0,reports=0;
    const expectedReturn={screenType:MainMenuScreenType.Home,params:{from:"offline-nonsolo-control"}};
    Object.assign(screen,{isSinglePlayer:false,isLanGame:true,isTournament:false,returnTo:expectedReturn,
        gameTurnMgr:turns,gameAnimationLoop:{stop:noop},lanMatchSession:{leaveRoom:()=>left++},
        controller:{goToScreen:(_screen:any,p:any)=>route=p.route}});
    const end=()=>{finish=screen.onGameEnd(game,local,undefined,undefined);};
    game.onEnd.subscribe(end);
    try{
        for(let i=0;i<100&&game.status!==2;i++)turns.doGameTurn(0);
        if(!finish)throw Error("Non-solo game did not finish");await finish;
        const target=document.createElement("section");document.body.replaceChildren(target);
        let buttons:any[]=[],destination:any;
        const score=new ScoreScreen(strings,makeScoreRenderer(target),{getLastGameReport:()=>{reports++;return undefined;}});
        score.setController({toggleMainVideo:noop,setMainComponent:noop,showSidebarButtons:noop,hideSidebarButtons:noop,
            goToScreen:(screenType:any,params:any)=>destination={screenType,params},setSidebarButtons:(b:any[])=>buttons=b});
        await score.onEnter(route.params);if(buttons[0])await buttons[0].onClick();await score.onLeave();
        return {left,reports,expectedReturn,destination:destination??null,buttons:buttons.map(b=>b.label),
            state:route.params.campaignState??null,solo:route.params.singlePlayer,gameCampaign:game.campaignMode,
            status:game.status,defeated:local.defeated,errors:[...errors]};
    }finally{game.onEnd.unsubscribe(end);source.dispose();}
};

// Reuse the same authored map archive and asset-free view seams in the
// end-to-end saved-campaign continuation gate.
export { deferredMount, deferredCommon, step, closeLive };
