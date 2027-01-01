import {deferredMount,deferredCommon,closeLive} from "./campaign-replay-admission.browser";
import {mapText} from "@/test/helpers/BranchingCampaign";
import {creditRules,creditArt} from "@/test/helpers/YrStockCampaignAiCreditScenario";
import {paidDemandMap} from "@/test/helpers/YrStockCampaignPaidDemandScenario";
import {mixedDemandMap,mixedDemandProfile} from "@/test/helpers/YrStockCampaignPaidMixedDemandScenario";
import {vehicleDemandMap,vehicleDemandProfile} from "@/test/helpers/YrStockCampaignPaidVehicleDemandScenario";
import {QueueType} from "@/game/player/production/ProductionQueue";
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
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {ActionsApi} from "@/game/api/ActionsApi";
import {FactoryType} from "@/game/rules/TechnoRules";
import {GameStatus} from "@/game/Game";
import {EventType} from "@/game/event/EventType";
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
const vehicleProbe=new URLSearchParams(location.search).get("kind")==="vehicle";
const pairProbe=new URLSearchParams(location.search).get("kind")==="pair";
const mixedProbe=new URLSearchParams(location.search).get("kind")==="mixed";
const settleTick=mixedProbe?230:pairProbe?260:vehicleProbe?240:130,memberName=vehicleProbe?"SCOUT":"RANGER";
async function mount(scenario:"normal"|"settled"="normal"){
 const useDefault=new URLSearchParams(location.search).get("group")==="default";
 const group=useDefault?{teamGroup:null,taskForceGroup:null}:{teamGroup:"-1",taskForceGroup:"-2"};
 const v={scenario,...group,eco:"ownable" as const,iq:"0",foundation:"3x2"};
 const authored=mixedProbe?mixedDemandMap(mapText(1),v):vehicleProbe?vehicleDemandMap(mapText(1),v):paidDemandMap(mapText(1),{scenario,...group,...(pairProbe?{teamCount:2}:{})});
 const overlay=mixedProbe?mixedDemandProfile(v):vehicleProbe?vehicleDemandProfile(v):{rulesOverlay:creditRules,artOverlay:creditArt};
 const m=await deferredMount(50,authored,{},"[Battle]\n1=Battle,Authored,fixture.ini,standard,yes");
 mountIniFiles(m.vfs,"authored-credit-scenario",{[Engine.customRulesFileName]:overlay.rulesOverlay.toString(),[Engine.customArtFileName]:overlay.artOverlay.toString(),[Engine.getTheaterSettings(Engine.getActiveEngine(),TheaterType.Snow).theaterIni]:"[General]\n[TileSet0000]\nTilesInSet=1\nFileName=fixturetile\nSetName=Authored"},ResourceLayer.MapOverride);
 await Engine.prepareMatchContent();
 const media:any[]=[],audioPattern=/\.(wav|mp3|ogg|flac|aac|m4a|aud|bik|webm|mp4|aif|aiff|voc)(?:$|[?#])/i;
 for(const method of ["openFile","openFileWithRfs","fileExists","resolveFile","getFile"]){const old=(m.vfs as any)[method];if(typeof old==="function")(m.vfs as any)[method]=function(n:any,...args:any[]){if(typeof n==="string"&&audioPattern.test(n)){media.push([method,n]);throw Error("Media access forbidden");}return old.call(this,n,...args);};}
 for(const method of ["getThemes","getSounds"]){(Engine as any)[method]=()=>{media.push([method]);throw Error("Media collection forbidden");};}
 (Engine as any).unloadTheater=noop;(Engine as any).loadTheater=async(type:any)=>({type,settings:Engine.getTheaterSettings(Engine.getActiveEngine(),type)});
 (TileSets.prototype as any).loadTileData=noop;(TileSets.prototype as any).getGeneralValue=()=>0;(TileSets.prototype as any).getTileImage=()=>({terrainType:TerrainType.Clear,rampType:0,height:0});
 (TileSets.prototype as any).isCliffTile=()=>false;(TileSets.prototype as any).isHighBridgeBoundaryTile=()=>false;
 (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
 (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
 const real:any=Object.assign(Object.create(GameLoader.prototype),{gameModes:Engine.getMpModes(),speedCheat:new BoxedVar(false),debugBotIndex:new BoxedVar(-1)});
 const witness:any[]=[];
 const gameLoader={clearStaticCaches:noop,load:async(id:string,timestamp:number,opts:any,map:any,name:any,solo:boolean,progress:any)=>{
  const {game:g,theater}=await real.createGame(id,timestamp,opts,map,solo,{});
  const ai=g.getPlayerByHouseName("Guard");
  const preInit={bank:ai.credits,raw:ai.mapHouse.credits};
  g.init(name===undefined?undefined:g.resolveLocalPlayerForSession(name));
  witness.push({name:name??null,profile:Engine.getYrAreaArmorProfile(),content:Engine.getContentIdentity(),preInit,postInit:{bank:ai.credits,raw:ai.mapHouse.credits},map:opts.mapDigest,solo,...(vehicleProbe||mixedProbe?{priority:{iq:ai.mapHouse.iq,harvesters:g.rules.general.harvesterUnit,refineries:(g.rules.ai as any).buildRefinery}}:{})});
  progress?.onLoadProgress?.(100);return {game:g,theater,hudSide:0,cameoFilenames:[]};
 }};
 const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("campaign-paid-demand-proof",{create:true});
 const storage=new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
 return {m,storage,gameLoader,witness,media};
}
function read(g:any){
 const p=g.getPlayerByHouseName("Lead"),a=g.getPlayerByHouseName("Guard"),q=a.production.getQueue(vehicleProbe?QueueType.Vehicles:QueueType.Infantry),f=a.production.getPrimaryFactory(vehicleProbe?FactoryType.UnitType:FactoryType.InfantryType);
 return {tick:g.currentTick,hash:g.getHash(),rng:g.prng.getHash(),banks:[p.credits,a.credits],raw:[p.mapHouse.credits,a.mapHouse.credits],
  flags:[8,9,10].map(n=>g.triggers.getLocalVariable(n)),production:[p.productionEnabled,a.productionEnabled],queue:q.captureState(),
  team:g.teamRuntime.captureState(),factory:f?{id:f.id,member:f.factoryTrait.deliveringUnit?.id??null,status:f.factoryTrait.status}:null,
  people:a.getOwnedObjects(true).filter((o:any)=>(mixedProbe?["RANGER","SCOUT"].includes(o.name):o.name===memberName)&&!o.isDestroyed).map((u:any)=>({id:u.id,...(mixedProbe?{name:u.name,idle:u.unitOrderTrait.isIdle(),assigned:g.teamRuntime.getTeamForObject(u.id)??null}:{}),tile:[u.tile.rx,u.tile.ry],hp:u.healthTrait.getHitPoints(),purchase:u.purchaseValue??null,tasks:u.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)})),
  ...(mixedProbe?{mixed:{vehicles:a.production.getQueue(QueueType.Vehicles).captureState(),infantry:a.production.getQueue(QueueType.Infantry).captureState(),
   factories:[FactoryType.InfantryType,FactoryType.UnitType].map(t=>{const x=a.production.getPrimaryFactory(t),d=x?.factoryTrait?.deliveryRally;return x?{id:x.id,member:x.factoryTrait.deliveringUnit?.id??null,status:x.factoryTrait.status,point:d?.rallyPoint?[d.rallyPoint.rx,d.rallyPoint.ry]:null,node:d?.rallyNode?[d.rallyNode.tile.rx,d.rallyNode.tile.ry]:null}:null;}),
   recruited:g.teamRuntime.getMembers("DEMANDTEAM")}}:{}),
  ended:g.status===GameStatus.Ended,victory:g.campaignResult?.victory??null,
  result:g.campaignResult?{outcome:g.campaignResult.outcome,victory:g.campaignResult.victory,scripted:g.campaignResult.scripted,house:g.campaignResult.house?[g.campaignResult.house.playerListIndex,g.campaignResult.house.houseName??g.campaignResult.house.name]:null,houseName:g.campaignResult.houseName,nextScenario:g.campaignResult.nextScenario,altNextScenario:g.campaignResult.altNextScenario,endOfGame:g.campaignResult.endOfGame,skipScore:g.campaignResult.skipScore}:null};
}
function advance(screen:any){const g=screen.game,t=g.currentTick;screen.gameTurnMgr.doGameTurn(t*screen.gameTurnMgr.getTurnMillis());if(g.currentTick!==t+1)throw Error("Turn stalled "+t);return read(g);}
function select(screen:any,alternate=false){const g=screen.game,p=g.localPlayer,actor=p.getOwnedObjects().find((o:any)=>o.name==="MECHANIC"&&o.tile.ry===(alternate?21:22));if(!actor)throw Error("Missing tagged actor");const result=new UnitSelectionHandler(undefined,undefined,p,g.getUnitSelection(),undefined,2).selectSingleUnit(actor);if(!result)throw Error("Selection refused");}
function actualScreen(x:Awaited<ReturnType<typeof mount>>,errors:any[],notices:any[],routes:any[],events:any[]){
 const s:any=Object.assign(Object.create(GameScreen.prototype),deferredCommon(x.m),{gameLoader:x.gameLoader,replayManager:x.storage,localPrefs:prefs,backgroundStorageQueue:Promise.resolve(),backgroundCheckpointGeneration:1,toastApi:{push:(s:string)=>notices.push(s)},loadUi:()=>({}),controller:{goToScreen:(_:any,p:any)=>routes.push(p)},gameAnimationLoop:{stop:noop,destroy:noop},uiAnimationLoop:{start:noop},
  errorHandler:{handle:(e:any,s:string)=>errors.push([String(e),s])},messageBoxApi:{show:(s:string)=>errors.push([s])},handleMapLoadError:(e:any)=>errors.push([String(e)]),handleGameLoadError:(e:any)=>errors.push([String(e)]),handleError:(e:any,s:string)=>errors.push([String(e),s]),
  onGameStart:(local:any,g:any,_ui:any,queue:any,factory:any,replay:any)=>{s.actions=new ActionsApi(g,factory,queue,local);g.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>events.push({tick:g.currentTick,target:e.target.name,owner:e.target.owner.name,id:e.target.id,paid:e.paid,price:e.target.purchaseValue,hp:e.target.healthTrait.getHitPoints()}));const end=()=>s.onGameEnd(g,local,undefined,replay);g.onEnd.subscribe(end);s.disposables.add(()=>g.onEnd.unsubscribe(end));g.start();}});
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
const receipt=(r:any)=>({identity:r.modHash,finishedTick:r.finishedTick,records:r.actionRecords.map((a:any)=>[a.tick,a.playerId,a.actionType,[...a.data]]),checkpoints:r.hashCheckpoints,worldBanks:r.worldState?.players?.map((p:any)=>[p.name,p.credits])??null,engineVersion:r.engineVersion});
w.createPaidMission=async(scenario:"normal"|"settled"="normal")=>{
 const x=await mount(scenario),errors:any[]=[],notices:any[]=[],routes:any[]=[],events:any[]=[],s=actualScreen(x,errors,notices,routes,events);
 const params=campaignLaunchToGameScreenParams(x.m.launchDef,{playerName:"Commander",timestamp:42000,gameOptions:{gameSpeed:5}});
 await s.onEnter(params);if(!s.game)throw Error(JSON.stringify(errors));const init=read(s.game);
 await s.saveGame(s.game);const initialEntry=(await x.storage.loadList(true)).find(e=>e.name.startsWith("[SAVE] "))!;
 const initialSave=await x.storage.loadReplay(initialEntry);const rows:any[]=[];select(s);
 let active:any,settled:any,forged:any;const pairHolds:any[]=[],mixedHolds:any[]=[];
 while(s.game.status!==GameStatus.Ended&&s.game.currentTick<(scenario==="settled"?settleTick+1:320)){
  rows.push(advance(s));
  if(s.game.currentTick===20&&scenario==="normal"){
   const before=(await x.storage.loadListExact()).length,hash=s.game.getHash();let error:string|null=null;
   try{await s.saveGame(s.game);}catch(e){error=String(e);}
   await s.saveBackgroundGameState(s.game,1);
   const after=(await x.storage.loadListExact()).length;
   active={before,after,error,marker:prefs.getItem(StorageKey.BackgroundResume)??null,unchanged:hash===s.game.getHash(),row:read(s.game)};
   const pending=s.game.teamRuntime.captureState().pendingPaidAiDemand;
   if(pending){
    const rec=new Replay();rec.unserialize(initialSave.serialize());(rec.worldState as any).teamState.pendingPaidAiDemand=pending;rec.actionRecords=s.replay.actionRecords.map((a:any)=>({...a}));rec.finish(20);
    rec.name="[SAVE] deliberately forged active demand";const id=await x.storage.saveReplay(rec,true);
    rec.name="[AUTO] deliberately forged active demand";const autoId=await x.storage.saveReplay(rec,true);
    forged={id,autoId,marker:{replayId:autoId,engineVersion:rec.engineVersion,modHash:rec.modHash,profileId:Engine.getActiveProfile().id,modId:Engine.getActiveMod()??null}};
   }
  }
  if((pairProbe&&[85,100,160,195].includes(s.game.currentTick)||mixedProbe&&[65,85,100,130].includes(s.game.currentTick))&&scenario==="normal"&&s.game.teamRuntime.hasActivePaidAiDemand()){
   const before=(await x.storage.loadListExact()).length,hash=s.game.getHash();let error:string|null=null;
   try{await s.saveGame(s.game);}catch(e){error=String(e);}
   await s.saveBackgroundGameState(s.game,1);
   (mixedProbe?mixedHolds:pairHolds).push({tick:s.game.currentTick,before,after:(await x.storage.loadListExact()).length,error,marker:prefs.getItem(StorageKey.BackgroundResume)??null,unchanged:hash===s.game.getHash(),row:read(s.game)});
  }
  if(scenario==="settled"&&s.game.currentTick===settleTick){
   const row=read(s.game);await s.saveGame(s.game);
   const list=await x.storage.loadListExact();const entry=list.find(e=>e.id!==initialEntry.id&&e.name.startsWith("[SAVE] "))!;
   settled={row,id:entry.id,record:receipt(await x.storage.loadReplay(entry))};select(s,true);
  }
 }
 const final=read(s.game),terminal=await terminalEntry(x,s,routes),entry=(await x.storage.loadList(true)).find(e=>e.id===terminal.id)!;
 const complete=await x.storage.loadReplay(entry);
 await s.onLeave();
 return {scenario,init,rows,final,events,score:terminal.score,initialId:initialEntry.id,terminalId:terminal.id,initialSave:receipt(initialSave),complete:receipt(complete),active,settled,forged,...(pairProbe?{pairHolds}:{}),...(mixedProbe?{mixedHolds}:{}),identity:Engine.getContentIdentity(),witness:x.witness,errors,notices,media:x.media,playback:w.authoredPlaybackCalls};
};
w.createPaidBackground=async()=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],routes:any[]=[],events:any[]=[],s=actualScreen(x,errors,notices,routes,events);
 const params=campaignLaunchToGameScreenParams(x.m.launchDef,{playerName:"Commander",timestamp:42000,gameOptions:{gameSpeed:5}});
 await s.onEnter(params);if(!s.game)throw Error(JSON.stringify(errors));const row=read(s.game);
 await s.saveBackgroundGameState(s.game,1);const marker=JSON.parse(prefs.getItem(StorageKey.BackgroundResume)!);
 const entry=(await x.storage.loadListExact()).find(e=>e.id===marker.replayId)!;
 // Genuine abrupt close retains this admitted earlier checkpoint.
 return {row,id:entry.id,marker,record:receipt(await x.storage.loadReplay(entry)),errors,notices,media:x.media,playback:w.authoredPlaybackCalls};
};
w.openPaidMission=async({kind,id,marker,scenario="normal"}:{kind:string,id:string,marker?:any,scenario?:"normal"|"settled"})=>{
 const x=await mount(scenario),errors:any[]=[],notices:any[]=[],routes:any[]=[],events:any[]=[],entry=(await x.storage.loadListExact()).find(e=>e.id===id);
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
  }finally{await viewer.onLeave();}
 }else if(route){
  const s=actualScreen(x,errors,notices,routes,events);
  try{await s.onEnter(route);if(s.game){admitted=true;while(s.gameTurnMgr.isResuming()&&!s.gameTurnMgr.getErrorState())s.gameTurnMgr.doGameTurn(0);
   restored=read(s.game);
   if(s.game.currentTick===0)select(s);
   while(s.game.status!==GameStatus.Ended&&s.game.currentTick<(scenario==="settled"?settleTick+1:320)){
    if(scenario==="settled"&&s.game.currentTick===settleTick)select(s,true);
    rows.push(advance(s));
   }
   finished=true;final=read(s.game);
   // No asynchronous navigation is allowed to leak past closure; the result
   // route is exercised by the separate genuine creator.
  }}finally{await s.onLeave();}
 }
 const bytes=atob(record.serialize());const hash=await crypto.subtle.digest("SHA-256",Uint8Array.from(bytes,c=>c.charCodeAt(0)));
 return {kind,routed:!!route,admitted,restored,rows,final,finished,identity:Engine.getContentIdentity(),witness:x.witness,errors,notices,events,media:x.media,playback:w.authoredPlaybackCalls,backgroundRetained,record:receipt(record),sha256:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("")};
};
