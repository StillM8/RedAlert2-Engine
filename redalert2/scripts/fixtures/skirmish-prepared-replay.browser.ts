import "./campaign-replay-admission.browser";
import { deferredMount,deferredCommon,step,closeLive } from "./campaign-replay-admission.browser";
import { GameScreen } from "@/gui/screen/game/GameScreen";
import { ReplayScreen } from "@/gui/screen/replay/ReplayScreen";
import { ReplaySelScreen } from "@/gui/screen/replay/ReplaySelScreen";
import { LoadGameScreen } from "@/gui/screen/mainMenu/loadGame/LoadGameScreen";
import { Gui } from "@/Gui";
import { HudFactory } from "@/gui/screen/game/HudFactory";
import { WorldView } from "@/gui/screen/game/WorldView";
import { MapSupport } from "@/engine/MapSupport";
import { Engine } from "@/engine/Engine";
import { MapDigest } from "@/engine/MapDigest";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { ResourceLayer } from "@/data/vfs/ResourceLayer";
import { mountIniFiles } from "@/test/helpers/PhobosIncludeScenario";
import { RealFileSystemDir } from "@/data/vfs/RealFileSystemDir";
import { ReplayStorageFileSystem } from "@/gui/replay/ReplayStorageFileSystem";
import { ReplayManager } from "@/gui/ReplayManager";
import { Replay } from "@/network/gamestate/Replay";
import { solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { GameFactory } from "@/game/GameFactory";
import { IniFile } from "@/data/IniFile";
import { GameModes } from "@/game/ini/GameModes";
import { Rules } from "@/game/rules/Rules";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { TerrainType } from "@/engine/type/TerrainType";
import { ActionsApi } from "@/game/api/ActionsApi";
import { OrderType } from "@/game/order/OrderType";
import { BoxedVar } from "@/util/BoxedVar";
import { version } from "@/version";
import { StorageKey } from "@/LocalPrefs";
import { MainMenuScreenType } from "@/gui/screen/ScreenType";

const noop=()=>{},strings={get:(s:string)=>s},w=window as any;
const errors:string[][]=[],admissions:string[]=[];let lateDisposed=0;
const prefs={getItem:(k:string)=>localStorage.getItem(k)??undefined,setItem:(k:string,v:string)=>{localStorage.setItem(k,v);return true;},removeItem:(k:string)=>localStorage.removeItem(k)};
const source=`[Basic]
Name=Authored deferred skirmish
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
[Infantry]
0=Spawn1,MECHANIC,256,22,21,1,Guard,0,None,0,0,0,0,0
[Tags]
KILLTAG=0,Finish authored match,KILL
[Triggers]
KILL=Spawn1,<none>,Finish authored match,0,1,1,1,0
[Events]
KILL=1,13,0,21
[Actions]
KILL=1,119,0,Spawn2,0,0,0,0,0`;
async function mount(strength=67,changedMap=false){
    (Engine as any).unloadTheater=noop;
    // The synthetic assets exercise the real map parser/engine after the
    // surrounding retail asset checks; no commercial archive is used.
    (MapSupport as any).check=noop;
    (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
    (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
    errors.length=0;admissions.length=0;lateDisposed=0;
    return deferredMount(strength,source+(changedMap?"\n; different raw map bytes\n":""),{},"[Battle]\n1=Battle,Authored,fixture.ini,standard,yes\n9=TeamGame,Authored,fixture.ini,teamgame,no\n[FreeForAll]\n2=FreeForAll,Authored,fixture.ini,standard,yes\n");
}
async function manager(){
    const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("skirmish-prepared", {create:true});
    return new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
}
const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
const errorHandler={handle:(error:any,message:string)=>errors.push([String(error),message])},
    messageBoxApi={show:(message:string)=>errors.push([message])};
const config=(m:Awaited<ReturnType<typeof mount>>,lateContent=false)=>({...deferredCommon(m),errorHandler,messageBoxApi,
    gameLoader:{clearStaticCaches:noop,load:async(gameId:string,timestamp:number,opts:any,map:any,name:any,solo:boolean)=>{
        await Engine.prepareMatchContent();
        const cfg=Engine.getRules(),modes=Engine.getMpModes();
        const game=GameFactory.create(map,terrain as any,cfg,Engine.getArt(),Engine.getAi(),new IniFile(),[],gameId,timestamp,opts,modes,solo,{},undefined,
            new BoxedVar(false),new BoxedVar(-1),undefined,"legacy","none",Engine.getPhobosEdition(),undefined,Engine.getYrAreaArmorProfile());
        game.init(name===undefined?undefined:game.resolveLocalPlayerForSession(name));
        admissions.push(Engine.getContentIdentity());
        if(lateContent){
            const dispose=game.dispose.bind(game);game.dispose=()=>{lateDisposed++;dispose();};
            mountIniFiles(Engine.vfs,"late-authored-naval-policy-rules",{[Engine.customRulesFileName]:"[MECHANIC]\nStrength=93\n"},ResourceLayer.MapOverride);
        }
        return {game,theater:{type:map.theaterType},hudSide:0,cameoFilenames:[]};
    }}});
const state=(g:any)=>({tick:g.currentTick,hash:g.getHash(),rng:g.prng.getHash(),
    mechanic:g.world.getAllObjects().filter((o:any)=>o.name==="MECHANIC").map((o:any)=>[o.id,o.healthTrait.getHitPoints(),o.tile.rx,o.tile.ry]),
    players:g.getCombatants().map((p:any)=>[p.name,p.defeated]),ended:g.status===2});
function freshLive(m:Awaited<ReturnType<typeof mount>>,storage:ReplayManager,lateContent=false){
    const live:any=Object.create(GameScreen.prototype);
    Object.assign(live,config(m,lateContent),{replayManager:storage,toastApi:{push:noop},loadUi:()=>({}),localPrefs:prefs,
        gameAnimationLoop:{stop:noop},controller:{goToScreen:noop},backgroundStorageQueue:Promise.resolve(),backgroundCheckpointGeneration:1,
        onGameStart:(_local:any,g:any,_ui:any,queue:any,factory:any)=>{live.actions=new ActionsApi(g,factory,queue,g.localPlayer);g.start();}});
    return live;
}
function freshOptions(m:Awaited<ReturnType<typeof mount>>,mode:number){
    const name=m.launchDef.mapFile,raw=VirtualFile.fromBytes(new TextEncoder().encode(source),name);
    return {gameSpeed:5,gameMode:mode,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
        mapName:name,mapTitle:"Deferred skirmish",mapDigest:MapDigest.compute(raw),mapSizeBytes:raw.getSize(),mapOfficial:false,
        humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}],
        aiPlayers:[{difficulty:AiDifficulty.Medium,countryId:1,colorId:1,startPos:1,teamId:1}]};
}
w.probeFreshNavalPolicy=async(mode:number)=>{
    const m=await mount(),storage=await manager(),live=freshLive(m,storage),opts=freshOptions(m,mode);
    await live.onEnter({create:true,gameId:"0",timestamp:42000,playerName:"Blue",gameOpts:opts,singlePlayer:true,tournament:false,mapTransfer:false,
        createPrivateGame:false,gservUrl:"",returnTo:{screenType:MainMenuScreenType.Skirmish}});
    if(!live.game)throw Error(JSON.stringify(errors));
    const result={mode:live.game.gameOpts.gameMode,type:live.game.gameModeType,policy:live.game.gameOpts.ordinaryNavalAi??null,
        replayPolicy:live.replay.gameOpts.ordinaryNavalAi??null,raw:Engine.getContentIdentity(),recorded:live.replay.modHash,errors:[...errors]};
    closeLive(live);return result;
};
// A genuine fresh alternate-mode prepared record is the bare control. Never
// manufacture that positive control by deleting the marker from a saved match.
w.recordSkirmish=async(mode=1,genuineOnly=false)=>{
    const m=await mount(),storage=await manager(),live=freshLive(m,storage),opts=freshOptions(m,mode);
    await live.onEnter({create:true,gameId:"0",timestamp:42000,playerName:"Blue",gameOpts:opts,singlePlayer:true,tournament:false,mapTransfer:false,
        createPrivateGame:false,gservUrl:"",returnTo:{screenType:MainMenuScreenType.Skirmish}});
    if(!live.game)throw Error(JSON.stringify(errors));
    step(live,4);
    const actor=live.game.localPlayer.getOwnedObjects().find((o:any)=>o.name==="MECHANIC");
    live.actions.orderUnits([actor.id],OrderType.Move,23,22);
    step(live,50);
    const savedState=state(live.game),actual=Engine.getContentIdentity();
    await live.saveGame(live.game);
    const entry=(await storage.loadList(true)).find(e=>e.name.startsWith("[SAVE] "))!;
    if(!entry)throw Error("No saved record "+JSON.stringify(errors));
    const save=await storage.loadReplay(entry);
    await live.saveBackgroundGameState(live.game,1);
    const marker=JSON.parse(prefs.getItem(StorageKey.BackgroundResume)!);
    const rows=[];while(live.game.status!==2&&live.game.currentTick<360){step(live,1);rows.push(state(live.game));}
    const outcome=state(live.game);
    // Terminal record uses actual action recorder and true simulation outcome;
    // write through ReplayManager once the ordinary game reached its end.
    live.replay.finish(live.game.currentTick);
    const terminalId=await storage.saveReplay(live.replay,true);
    const terminalEntry=(await storage.loadList(true)).find(e=>e.id===terminalId)!;
    const terminalRecord=await storage.loadReplay(terminalEntry);
    const terminalPolicy=terminalRecord.gameOpts.ordinaryNavalAi??null;
    closeLive(live);
    const receipt={shell:m.shell,actual,recorded:save.modHash,marker:save.gameOpts.offlineSkirmishContentIdentity??null,
        mode:save.gameOpts.gameMode,engineVersion:save.engineVersion,savedState,savedTick:save.finishedTick,
        saveId:entry.id,background:marker,terminalId:terminalEntry.id,terminalIdentity:terminalRecord.modHash,
        terminalMode:terminalRecord.gameOpts.gameMode,terminalEngineVersion:terminalRecord.engineVersion,
        navalPolicy:save.gameOpts.ordinaryNavalAi??null,terminalPolicy,
        mapDigest:save.gameOpts.mapDigest,rows,outcome,errors:[...errors],archive:m.vfs.hasArchive("authored.yro")};
    if(genuineOnly)return receipt;
    const legacy=new Replay();legacy.unserialize(save.serialize());delete legacy.gameOpts.offlineSkirmishContentIdentity;delete legacy.gameOpts.ordinaryNavalAi;
    legacy.modHash=m.shell;legacy.name="Legacy shell replay";
    const legacyId=await storage.saveReplay(legacy,true);
    const preparedLegacy=new Replay();preparedLegacy.unserialize(save.serialize());delete preparedLegacy.gameOpts.ordinaryNavalAi;
    // An unmarked prepared save uses the original bare prepared graph.
    preparedLegacy.modHash=actual;preparedLegacy.name="[SAVE] Legacy prepared skirmish save";
    const preparedLegacyId=await storage.saveReplay(preparedLegacy,true);
    const unknown=new Replay();unknown.unserialize(save.serialize());unknown.gameOpts.ordinaryNavalAi="future-unknown";
    unknown.name="[SAVE] Unknown naval policy replay";const unknownId=await storage.saveReplay(unknown,true);
    const markedBare=new Replay();markedBare.unserialize(save.serialize());markedBare.modHash=actual;markedBare.name="[SAVE] Marked replay with bare identity";
    const markedBareId=await storage.saveReplay(markedBare,true);
    const unmarkedSuffix=new Replay();unmarkedSuffix.unserialize(save.serialize());delete unmarkedSuffix.gameOpts.ordinaryNavalAi;
    unmarkedSuffix.name="[SAVE] Unmarked replay with policy identity";const unmarkedSuffixId=await storage.saveReplay(unmarkedSuffix,true);
    const mixed=new Replay();mixed.unserialize(save.serialize());mixed.gameOpts.lanCanonicalOrderHash="ordered-v1";mixed.gameOpts.lanSeedMillis=42000;
    mixed.name="[SAVE] Mixed LAN and solo navy policy";const mixedId=await storage.saveReplay(mixed,true);
    const v2WithV1Identity=new Replay();v2WithV1Identity.unserialize(save.serialize());
    v2WithV1Identity.gameOpts.ordinaryNavalAi="coastal-v2";v2WithV1Identity.modHash=actual+"|ordinary-naval-ai-coastal-v1";
    v2WithV1Identity.name="[SAVE] V2 with V1 identity";const v2WithV1IdentityId=await storage.saveReplay(v2WithV1Identity,true);
    const v1WithV2Identity=new Replay();v1WithV2Identity.unserialize(save.serialize());
    v1WithV2Identity.gameOpts.ordinaryNavalAi="coastal-v1";v1WithV2Identity.modHash=actual+"|ordinary-naval-ai-coastal-v2";
    v1WithV2Identity.name="[SAVE] V1 with V2 identity";const v1WithV2IdentityId=await storage.saveReplay(v1WithV2Identity,true);
    const bgEntry=(await storage.loadList(true)).find(e=>e.id===marker.replayId)!;
    const bgRecord=await storage.loadReplay(bgEntry);
    const markedBareBg=new Replay();markedBareBg.unserialize(bgRecord.serialize());markedBareBg.modHash=actual;
    markedBareBg.name="[AUTO] Marked background with bare identity";const markedBareBgId=await storage.saveReplay(markedBareBg,true);
    const unmarkedSuffixBg=new Replay();unmarkedSuffixBg.unserialize(bgRecord.serialize());delete unmarkedSuffixBg.gameOpts.ordinaryNavalAi;
    unmarkedSuffixBg.name="[AUTO] Unmarked background with policy identity";const unmarkedSuffixBgId=await storage.saveReplay(unmarkedSuffixBg,true);
    return {...receipt,legacyId,preparedLegacyId,unknownId,markedBareId,unmarkedSuffixId,mixedId,markedBareBgId,unmarkedSuffixBgId,v2WithV1IdentityId,v1WithV2IdentityId};
};
// Proof the exact same persistent replay bytes are read by each runtime;
// the physical storage content is not reserialized or rewritten by this probe.
w.readSkirmishRecordProof=async(ids:string[])=>{
    const storage=await manager(),entries=await storage.loadList();
    return Promise.all(ids.map(async(id)=>{
        const entry=entries.find(e=>e.id===id);
        if(!entry)throw Error("Missing persistent fixture record "+id);
        const raw=await storage.loadSerializedReplay(entry);
        const bytes=typeof raw==="string"?await new Blob([raw]).arrayBuffer():await raw.arrayBuffer();
        const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
        const record=await storage.loadReplay(entry);
        return {id,name:entry.name,bytes:bytes.byteLength,sha256,engineVersion:record.engineVersion,
            contentIdentity:record.modHash,finishedTick:record.finishedTick,gameId:record.gameId,gameTimestamp:record.gameTimestamp,
            mode:record.gameOpts.gameMode,mapDigest:record.gameOpts.mapDigest,
            prepared:record.gameOpts.offlineSkirmishContentIdentity??null,policy:record.gameOpts.ordinaryNavalAi??null};
    }));
};
w.writeBackgroundMarker=(marker:any)=>prefs.setItem(StorageKey.BackgroundResume,JSON.stringify(marker));
w.hasSkirmishBackgroundMarker=()=>prefs.getItem(StorageKey.BackgroundResume)!==undefined;
w.openSkirmishRecord=async(c:{kind:"load"|"direct-load"|"background"|"viewer"|"direct-viewer"|"selector-only";id:string;strength?:number;changedMap?:boolean;lateContent?:boolean})=>{
    const m=await mount(c.strength??67,c.changedMap??false),storage=await manager();
    const entry=(await storage.loadList(true)).find(e=>e.id===c.id)!;
    const record=await storage.loadReplay(entry);
    let routed:any,restored:any,rows:any[]=[],finished=false,navalPolicy:any=null;
    if(c.kind==="load"){
        const s:any=Object.create(LoadGameScreen.prototype);
        Object.assign(s,{selectedSave:entry,replayManager:storage,strings,errorHandler,messageBoxApi,
            rootController:{goToScreen:(_s:any,p:any)=>routed=p}});
        await s.loadSelectedSave();
    }else if(c.kind==="direct-load"){
        routed={create:true,singlePlayer:true,gameId:record.gameId,timestamp:record.gameTimestamp*1000,
            playerName:record.gameOpts.humanPlayers[0].name,gameOpts:record.gameOpts,resumeReplay:record,mapTransfer:false,
            returnTo:{screenType:MainMenuScreenType.Skirmish}};
    }else if(c.kind==="background"){
        const gui:any=Object.create(Gui.prototype);Object.assign(gui,{appVersion:version,localPrefs:prefs});
        routed=await gui.loadBackgroundResumeParams(storage);
    }else if(c.kind==="direct-viewer"){
        routed=record;
    }else{
        const s:any=Object.create(ReplaySelScreen.prototype);
        Object.assign(s,{engineVersion:version,engineModHash:m.shell,selectedReplay:entry,replayManager:storage,strings,errorHandler,messageBoxApi,
            rules:new Rules(Engine.getRules()),rootController:{goToScreen:(_s:any,p:any)=>routed=p.replay}});
        await s.loadSelectedReplay();
    }
    if(routed&&(c.kind==="load"||c.kind==="direct-load"||c.kind==="background")){
        const g=freshLive(m,storage,c.lateContent);await g.onEnter(routed);
        if(g.game){
            navalPolicy=g.game.gameOpts.ordinaryNavalAi??null;
            step(g,record.finishedTick);restored=state(g.game);
            while(g.game.status!==2&&g.game.currentTick<360){step(g,1);rows.push(state(g.game));}
            finished=g.game.status===2;
        }
        closeLive(g);
    }else if(routed&&c.kind!=="selector-only"){
        const viewer:any=Object.create(ReplayScreen.prototype);Object.assign(viewer,config(m,c.lateContent),{onGameStart:(g:any)=>g.start(),leaveAction:noop});
        await viewer.onEnter({replay:routed});
        if(viewer.game){
            navalPolicy=viewer.game.gameOpts.ordinaryNavalAi??null;
            restored=state(viewer.game);
            for(let i=0;i<routed.finishedTick;i++){step(viewer,1);rows.push(state(viewer.game));}
            step(viewer,1);finished=viewer.gameTurnMgr.isFinished();
        }
        await viewer.onLeave();
    }
    return {routed:!!routed,restored:restored??null,rows,finished,navalPolicy,errors:[...errors],admissions:[...admissions],shell:m.shell,current:Engine.getContentIdentity(),lateDisposed};
};
