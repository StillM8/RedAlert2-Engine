import {deferredMount,deferredCommon,closeLive} from "./campaign-replay-admission.browser";
import {navyClearedArt,navyClearedTile,readNavyCleared,observeNavyEvents} from "@/test/helpers/YrStockNavyClearedScenario";
import {landClearedMap,landClearedRules,actLandCleared,type LandVariant} from "@/test/helpers/YrStockLandClearedScenario";
import {Replay} from "@/network/gamestate/Replay";
import {Engine} from "@/engine/Engine";
import {EngineType} from "@/engine/EngineType";
import {TheaterType} from "@/engine/TheaterType";
import {TileSets} from "@/game/theater/TileSets";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameLoader} from "@/gui/screen/game/GameLoader";
import {GameScreen} from "@/gui/screen/game/GameScreen";
import {ReplayScreen} from "@/gui/screen/replay/ReplayScreen";
import {ReplaySelScreen} from "@/gui/screen/replay/ReplaySelScreen";
import {LoadGameScreen} from "@/gui/screen/mainMenu/loadGame/LoadGameScreen";
import {ReplayManager} from "@/gui/ReplayManager";
import {ReplayStorageFileSystem} from "@/gui/replay/ReplayStorageFileSystem";
import {RealFileSystemDir} from "@/data/vfs/RealFileSystemDir";
import {mountIniFiles} from "@/test/helpers/PhobosIncludeScenario";
import {ResourceLayer} from "@/data/vfs/ResourceLayer";
import {BoxedVar} from "@/util/BoxedVar";
import {campaignLaunchToGameScreenParams} from "@/campaign/CampaignLaunch";
import {ActionsApi} from "@/game/api/ActionsApi";
import {GameStatus} from "@/game/Game";
import {HudFactory} from "@/gui/screen/game/HudFactory";
import {WorldView} from "@/gui/screen/game/WorldView";
import {StorageKey} from "@/LocalPrefs";
import {Gui} from "@/Gui";
import {MainMenuScreenType} from "@/gui/screen/ScreenType";
import React from "react";
import {createRoot} from "react-dom/client";
import {ScoreTable} from "@/gui/screen/mainMenu/score/ScoreTable";
const w=window as any,noop=()=>{},strings={get:(s:string,...args:any[])=>args.length?s+" "+args.join(" "):s},pause=(ms=5)=>new Promise(r=>setTimeout(r,ms));
const prefs={getItem:(k:string)=>localStorage.getItem(k)??undefined,setItem:(k:string,v:string)=>{localStorage.setItem(k,v);return true;},removeItem:(k:string)=>localStorage.removeItem(k)};
const probe=(new URLSearchParams(location.search).get("case")??"ground-delayed") as LandVariant["landCase"];
if(!["transport-survivor","delayed-transport","initial-zero","initial-warship","ground-death","infantry-death","ground-delayed","infantry-delayed","ground-recreated","infantry-recreated","late-special","loaded-foot","loaded-vehicle","transfer-ferry"].includes(probe!))throw Error("Unknown Land Cleared browser case");
const v:LandVariant={landCase:probe};
const settleTick=probe==="loaded-foot"?500:probe==="loaded-vehicle"?520:300,
    saveLater=["delayed-transport","ground-delayed","infantry-delayed","ground-recreated","infantry-recreated","late-special","loaded-foot","loaded-vehicle"].includes(probe!);
async function mount(){
 const authored=landClearedMap(v);
 const overlay={rulesOverlay:landClearedRules(v),artOverlay:navyClearedArt()};
 const m=await deferredMount(50,authored,{},"[Battle]\n1=Battle,Authored,fixture.ini,standard,yes");
 mountIniFiles(m.vfs,"authored-land-cleared-scenario",{[Engine.customRulesFileName]:overlay.rulesOverlay.toString(),[Engine.customArtFileName]:overlay.artOverlay.toString(),[Engine.getTheaterSettings(Engine.getActiveEngine(),TheaterType.Snow).theaterIni]:"[General]\n[TileSet0000]\nTilesInSet=1\nFileName=fixturetile\nSetName=Authored\n[TileSet0001]\nTilesInSet=1\nFileName=fixturewater\nSetName=Authored water"},ResourceLayer.MapOverride);
 await Engine.prepareMatchContent();
 const media:any[]=[],audioPattern=/\.(wav|mp3|ogg|flac|aac|m4a|aud|bik|webm|mp4|aif|aiff|voc|wma|midi|mid|opus)(?:$|[?#])/i;
 for(const method of ["openFile","openFileWithRfs","fileExists","resolveFile","getFile"]){const old=(m.vfs as any)[method];if(typeof old==="function")(m.vfs as any)[method]=function(n:any,...args:any[]){if(typeof n==="string"&&audioPattern.test(n)){media.push([method,n]);throw Error("Media access forbidden");}return old.call(this,n,...args);};}
 for(const method of ["getThemes","getSounds"]){(Engine as any)[method]=()=>{media.push([method]);throw Error("Media collection forbidden");};}
 (Engine as any).unloadTheater=noop;(Engine as any).loadTheater=async(type:any)=>({type,settings:Engine.getTheaterSettings(Engine.getActiveEngine(),type)});
 (TileSets.prototype as any).loadTileData=noop;(TileSets.prototype as any).getGeneralValue=()=>0;(TileSets.prototype as any).getTileImage=navyClearedTile;
 (TileSets.prototype as any).isCliffTile=()=>false;(TileSets.prototype as any).isHighBridgeBoundaryTile=()=>false;
 (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
 (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
 const real:any=Object.assign(Object.create(GameLoader.prototype),{gameModes:Engine.getMpModes(),speedCheat:new BoxedVar(false),debugBotIndex:new BoxedVar(-1)});
 const witness:any[]=[];
 const gameLoader={clearStaticCaches:noop,load:async(id:string,timestamp:number,opts:any,map:any,name:any,solo:boolean,progress:any)=>{
  if(map.maxTileNum!==1||map.tiles.filter((t:any)=>t?.tileNum===1).length!==60)throw Error("Actual parsed authored water map not retained");
  const {game:g,theater}=await real.createGame(id,timestamp,opts,map,solo,{});
  const ai=g.getPlayerByHouseName("Guard");
  const preInit={bank:ai.credits,raw:ai.mapHouse.credits};
  g.init(name===undefined?undefined:g.resolveLocalPlayerForSession(name));
  witness.push({name:name??null,profile:Engine.getYrAreaArmorProfile(),content:Engine.getContentIdentity(),preInit,postInit:{bank:ai.credits,raw:ai.mapHouse.credits},map:opts.mapDigest,waterTiles:map.tiles.filter((t:any)=>t?.tileNum===1).length,solo,});
  progress?.onLoadProgress?.(100);return {game:g,theater,hudSide:0,cameoFilenames:[]};
 }};
 const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("campaign-land-cleared-proof",{create:true});
 const storage=new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
 return {m,storage,gameLoader,witness,media};
}
const read=readNavyCleared;
function act(s:any){actLandCleared(s.game,s.actions,v);}
function advance(screen:any){const g=screen.game,t=g.currentTick;act(screen);screen.gameTurnMgr.doGameTurn(t*screen.gameTurnMgr.getTurnMillis());if(g.currentTick!==t+1)throw Error("Turn stalled "+t);return read(g);}
function actualScreen(x:Awaited<ReturnType<typeof mount>>,errors:any[],notices:any[],routes:any[],events:any[]){
 const s:any=Object.assign(Object.create(GameScreen.prototype),deferredCommon(x.m),{gameLoader:x.gameLoader,replayManager:x.storage,localPrefs:prefs,backgroundStorageQueue:Promise.resolve(),backgroundCheckpointGeneration:1,toastApi:{push:(s:string)=>notices.push(s)},loadUi:()=>({}),controller:{goToScreen:(_:any,p:any)=>routes.push(p)},gameAnimationLoop:{stop:noop,destroy:noop},uiAnimationLoop:{start:noop},
  errorHandler:{handle:(e:any,s:string)=>errors.push([String(e),s])},messageBoxApi:{show:(s:string)=>errors.push([s])},handleMapLoadError:(e:any)=>errors.push([String(e)]),handleGameLoadError:(e:any)=>errors.push([String(e)]),handleError:(e:any,s:string)=>errors.push([String(e),s]),
  onGameStart:(local:any,g:any,_ui:any,queue:any,factory:any,replay:any)=>{s.actions=new ActionsApi(g,factory,queue,local);const off=observeNavyEvents(g,events);s.disposables.add(off);const end=()=>s.onGameEnd(g,local,undefined,replay);g.onEnd.subscribe(end);s.disposables.add(()=>g.onEnd.unsubscribe(end));g.start();}});
 return s;
}
async function terminalEntry(x:any,screen:any,routes:any[]){
 if(screen.game.status===GameStatus.Ended){
  const until=Date.now()+12000;while(!routes.length&&Date.now()<until)await pause();const route=routes.at(-1)?.route;if(route?.screenType!==MainMenuScreenType.Score)throw Error("No normal score route");
  const box=document.createElement("div");document.body.append(box);const root=createRoot(box);root.render(React.createElement(ScoreTable,{...route.params,strings}));const untilScore=Date.now()+3000;while(!box.querySelector(".game-result")&&Date.now()<untilScore)await pause();
  const score=box.querySelector(".game-result")?.textContent;
  let entries:any[]=[];for(let i=0;i<200;i++){entries=await x.storage.loadList(true);if(entries.some(e=>!/^\[(SAVE|AUTO)\]/.test(e.name)))break;await pause();}
  const entry=entries.find(e=>!/^\[(SAVE|AUTO)\]/.test(e.name));if(!entry)throw Error("No actual terminal replay");return {id:entry.id,score};
 }
 // Old implementation remains uncompleted; save its honest bounded tape.
 screen.replay.finish(screen.game.currentTick);return {id:await x.storage.saveReplay(screen.replay,true),score:null};
}
const receipt=(r:any)=>({identity:r.modHash,finishedTick:r.finishedTick,records:r.actionRecords.map((a:any)=>[a.tick,a.playerId,a.actionType,[...a.data]]),checkpoints:r.hashCheckpoints,worldBanks:r.worldState?.players?.map((p:any)=>[p.name,p.credits])??null,watch:r.extensionState?.triggerState?.instances?.find((i:any)=>i.id==="CLEARWATCH")??null,engineVersion:r.engineVersion});
w.createLandClearedMission=async()=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],routes:any[]=[],events:any[]=[],s=actualScreen(x,errors,notices,routes,events);
 const params=campaignLaunchToGameScreenParams(x.m.launchDef,{playerName:"Commander",timestamp:42000,gameOptions:{gameSpeed:5}});
 await s.onEnter(params);if(!s.game)throw Error(JSON.stringify(errors));const init=read(s.game);
 await s.saveGame(s.game);const initialEntry=(await x.storage.loadList(true)).find(e=>e.name.startsWith("[SAVE] "))!;
 const initialSave=await x.storage.loadReplay(initialEntry),rows:any[]=[];
 let saved:any,forged:any[]=[];
 while(s.game.status!==GameStatus.Ended&&s.game.currentTick<600){
  rows.push(advance(s));
  if(s.game.currentTick===settleTick&&saveLater){
   await s.saveGame(s.game);const list=await x.storage.loadListExact(),e=list.find(t=>t.id!==initialEntry.id&&t.name.startsWith("[SAVE] "))!,rec=await x.storage.loadReplay(e);
   saved={id:e.id,row:read(s.game),record:receipt(rec)};
   if(probe==="ground-recreated"&&(rec.extensionState as any)?.triggerState){
    for(const mode of ["latch","mark"]){
      const bad=new Replay();bad.unserialize(rec.serialize());const ext=bad.extensionState as any;
      const row=ext.triggerState.instances.find((i:any)=>i.id==="CLEARWATCH");
      if(mode==="latch")row.conditionProgress.find((c:any)=>c.eventType===56).state.allDestroyed=true;
      else row.eventMarks=[0];
      bad.name="[SAVE] forged Land Cleared "+mode;forged.push({mode,id:await x.storage.saveReplay(bad,true)});
    }
   }
  }
 }
 const final=read(s.game),terminal=await terminalEntry(x,s,routes),entry=(await x.storage.loadList(true)).find(e=>e.id===terminal.id)!;
 const complete=await x.storage.loadReplay(entry);
 await s.onLeave();
 return {init,rows,final,events,score:terminal.score,initialId:initialEntry.id,terminalId:terminal.id,initialSave:receipt(initialSave),complete:receipt(complete),saved,forged,identity:Engine.getContentIdentity(),witness:x.witness,errors,notices,media:x.media,playback:w.authoredPlaybackCalls};
};
w.createLandClearedBackground=async()=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],routes:any[]=[],events:any[]=[],s=actualScreen(x,errors,notices,routes,events);
 const params=campaignLaunchToGameScreenParams(x.m.launchDef,{playerName:"Commander",timestamp:42000,gameOptions:{gameSpeed:5}});
 await s.onEnter(params);if(!s.game)throw Error(JSON.stringify(errors));
 while(saveLater&&s.game.currentTick<settleTick)advance(s);
 const row=read(s.game);await s.saveBackgroundGameState(s.game,1);const marker=JSON.parse(prefs.getItem(StorageKey.BackgroundResume)!);
 const entry=(await x.storage.loadListExact()).find(e=>e.id===marker.replayId)!;
 return {row,id:entry.id,marker,record:receipt(await x.storage.loadReplay(entry)),errors,notices,media:x.media,playback:w.authoredPlaybackCalls};
};
w.openLandClearedMission=async({kind,id,marker}:{kind:string,id:string,marker?:any})=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],routes:any[]=[],events:any[]=[],entry=(await x.storage.loadListExact()).find(e=>e.id===id);
 if(!entry)throw Error("Missing actual OPFS entry "+id);const record=await x.storage.loadReplay(entry);
 const handlers={strings,errorHandler:{handle:(e:any,s:string)=>errors.push([String(e),s])},messageBoxApi:{show:(s:string)=>errors.push([s])}};
 let route:any;
 if(kind==="load"){
  const loader:any=Object.assign(Object.create(LoadGameScreen.prototype),handlers,{selectedSave:entry,replayManager:x.storage,rootController:{goToScreen:(_:any,p:any)=>route=p}});
  await loader.loadSelectedSave();
 }else if(kind==="background"){
  prefs.setItem(StorageKey.BackgroundResume,JSON.stringify(marker));const gui:any=Object.assign(Object.create(Gui.prototype),{appVersion:record.engineVersion,localPrefs:prefs});
  route=await gui.loadBackgroundResumeParams(x.storage);
 }else if(kind==="direct-load"){
  route={create:true,gameId:record.gameId,timestamp:record.gameTimestamp*1000,playerName:record.gameOpts.humanPlayers[0].name,gameOpts:record.gameOpts,singlePlayer:true,createPrivateGame:false,mapTransfer:false,tournament:false,gservUrl:"",resumeReplay:record};
 }else if(kind==="viewer"){
  const selector:any=Object.assign(Object.create(ReplaySelScreen.prototype),handlers,{engineVersion:record.engineVersion,engineModHash:x.m.shell,selectedReplay:entry,replayManager:x.storage,rootController:{goToScreen:(_:any,p:any)=>route=p.replay}});await selector.loadSelectedReplay();
 }else if(kind==="direct-viewer")route=record;
 else throw Error("unknown kind "+kind);
 let admitted=false,rows:any[]=[],restored:any=null,finished=false,final:any=null;
 const backgroundRetained=kind==="background"?!!prefs.getItem(StorageKey.BackgroundResume):undefined;
 if(route&&kind.includes("viewer")){
  const viewer:any=Object.assign(Object.create(ReplayScreen.prototype),deferredCommon(x.m),handlers,{gameLoader:x.gameLoader,onGameStart:(g:any)=>g.start(),leaveAction:noop});
  try{await viewer.onEnter({replay:route});if(viewer.game){admitted=true;const g=viewer.game;restored=read(g);
   for(let i=0;i<record.finishedTick;i++){viewer.gameTurnMgr.doGameTurn(0);rows.push(read(g));}viewer.gameTurnMgr.doGameTurn(0);final=read(g);finished=viewer.gameTurnMgr.isFinished();}
  }catch(e){errors.push([String(e)]);if(viewer.game)final=read(viewer.game);}finally{await viewer.onLeave();}
 }else if(route){
  const s=actualScreen(x,errors,notices,routes,events);
  try{await s.onEnter(route);if(s.game){admitted=true;while(s.gameTurnMgr.isResuming()&&!s.gameTurnMgr.getErrorState())s.gameTurnMgr.doGameTurn(0);
   restored=read(s.game);

   while(s.game.status!==GameStatus.Ended&&s.game.currentTick<600){
    rows.push(advance(s));
   }
   finished=true;final=read(s.game);
   // No asynchronous navigation is allowed to leak past closure; the result
   // route is exercised by the separate genuine creator.
  }}catch(e){errors.push([String(e)]);if(s.game)final=read(s.game);}finally{await s.onLeave();}
 }
 const bytes=atob(record.serialize());const hash=await crypto.subtle.digest("SHA-256",Uint8Array.from(bytes,c=>c.charCodeAt(0)));
 return {kind,routed:!!route,admitted,restored,rows,final,finished,identity:Engine.getContentIdentity(),witness:x.witness,errors,notices,events,media:x.media,playback:w.authoredPlaybackCalls,backgroundRetained,record:receipt(record),sha256:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("")};
};
