import {deferredMount,deferredCommon,closeLive} from "./campaign-replay-admission.browser";
import {mapText} from "@/test/helpers/BranchingCampaign";
import {buildInfantryMap,buildInfantryRules,buildInfantryArt,type BuildInfantryVariant} from "@/test/helpers/YrStockBuildInfantryEventScenario";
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
import {QueueType} from "@/game/player/production/ProductionQueue";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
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
const probe:BuildInfantryVariant["kind"]="overwrite";
const activeTick=200;
async function mount(){
 const v:BuildInfantryVariant={kind:probe,watchScout:true,closeEnough:0};
 const authored=buildInfantryMap(mapText(1),v);
 const overlay={rulesOverlay:buildInfantryRules(v),artOverlay:buildInfantryArt()};
 const m=await deferredMount(50,authored,{},"[Battle]\n1=Battle,Authored,fixture.ini,standard,yes");
 mountIniFiles(m.vfs,"authored-credit-scenario",{[Engine.customRulesFileName]:overlay.rulesOverlay.toString(),[Engine.customArtFileName]:overlay.artOverlay.toString(),[Engine.getTheaterSettings(Engine.getActiveEngine(),TheaterType.Snow).theaterIni]:"[General]\n[TileSet0000]\nTilesInSet=1\nFileName=fixturetile\nSetName=Authored"},ResourceLayer.MapOverride);
 await Engine.prepareMatchContent();
 const media:any[]=[],audioPattern=/\.(wav|mp3|ogg|flac|aac|m4a|aud|bik|webm|mp4|aif|aiff|voc|wma|midi|mid|opus)(?:$|[?#])/i;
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
  witness.push({name:name??null,profile:Engine.getYrAreaArmorProfile(),content:Engine.getContentIdentity(),preInit,postInit:{bank:ai.credits,raw:ai.mapHouse.credits},map:opts.mapDigest,solo,});
  progress?.onLoadProgress?.(100);return {game:g,theater,hudSide:0,cameoFilenames:[]};
 }};
 const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("campaign-adjacent-paid-infantry-tail-proof",{create:true});
 const storage=new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
 return {m,storage,gameLoader,witness,media};
}
function read(g:any){
 const p=g.getPlayerByHouseName("Lead"),enemy=g.getPlayerByHouseName("Guard"),state=g.triggers.captureState(),q=p.production.getQueue(QueueType.Infantry);
 const host=g.world.getAllObjects().find((o:any)=>o.name==="SHELTER");
 const a=p.getOwnedObjects(true).find((o:any)=>o.name==="SCOUT"),t=a?.unitOrderTrait.getCurrentTask(),m=a?.moveTrait;
 const paidHost=p.production.getPrimaryFactory(FactoryType.InfantryType),f=paidHost.factoryTrait;
 const obj=(o:any)=>({id:o.id,name:o.name,typeIndex:o.rules.index,hp:o.healthTrait.getHitPoints(),owner:o.owner.name,point:[o.tile.rx,o.tile.ry],world:g.world.hasObjectId(o.id),owned:o.owner.getOwnedObjectById(o.id)===o,limbo:!!o.limboData,price:o.purchaseValue??null,idle:o.unitOrderTrait.isIdle(),tasks:o.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)});
 return {tick:g.currentTick,hash:g.getHash(),rng:g.prng.getHash(),banks:[p.credits,enemy.credits],flag:g.triggers.getLocalVariable(8),latch:(state as any).stockBuiltInfantry??null,watch:state.instances.find((i:any)=>i.id==="BUILDWATCH")??null,queue:q.captureState(),
   delivering:p.production.getPrimaryFactory(FactoryType.InfantryType)?.factoryTrait?.deliveringUnit?.id??null,actors:p.getOwnedObjects(true).filter((o:any)=>["RANGER","SCOUT"].includes(o.name)).map(obj),host:host?{id:host.id,occupants:host.garrisonTrait.getOccupantsInEntryOrder().map((o:any)=>o.id)}:null,
   tail:a?{id:a.id,actorTile:[a.tile.rx,a.tile.ry],host:paidHost.id,holder:f.deliveringUnit?.id??null,hostStatus:f.status,delivery:f.deliveryRally?{point:[f.deliveryRally.rallyPoint.rx,f.deliveryRally.rallyPoint.ry]}:null,move:m.captureState(),
    task:t?{state:t.getDeterministicState(),node:t.rallyPoint?{tile:[t.rallyPoint.tile.rx,t.rallyPoint.tile.ry],keys:Object.keys(t.rallyPoint).sort(),onBridgeUndefined:t.rallyPoint.onBridge===undefined}:null,
      nodeInPath:t.path?.indexOf(t.rallyPoint)??-1,nodeInLines:t.targetLinesConfig?.pathNodes.indexOf(t.rallyPoint)??-1,nodeIsWaypoint:t.rallyPoint===m.currentWaypoint,nodeIsReserved:m.reservedPathNodes.includes(t.rallyPoint),
      waypointIndex:t.path?.indexOf(m.currentWaypoint)??-1,reservedIndices:m.reservedPathNodes.map((n:any)=>t.path?.indexOf(n)??-1),lineAlias:t.targetLinesConfig?.pathNodes===t.path,ignored:t.options?.ignoredBlockers?.map((o:any)=>o.id)??null,ignoredOwn:Object.prototype.hasOwnProperty.call(t.options??{},"ignoredBlockers"),pathFinderIgnored:t.options?.pathFinderIgnoredBlockers?.map((o:any)=>o.id)??null,pathFinderIgnoredOwn:Object.prototype.hasOwnProperty.call(t.options??{},"pathFinderIgnoredBlockers")}:null}:null,
   ended:g.status===GameStatus.Ended,result:g.campaignResult?{victory:g.campaignResult.victory,scripted:g.campaignResult.scripted,next:g.campaignResult.nextScenario}:null};
}
function act(s:any){const g=s.game,t=g.currentTick,p=g.localPlayer,k=probe;
 if(["delayed","overwrite","free-other"].includes(k!)&&t===20)s.actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"RANGER",1);
 if(k==="overwrite"&&t===100)s.actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SCOUT",1);
 if(k==="reentry"&&t===10){const a=p.getOwnedObjects().find((o:any)=>o.name==="RANGER"),host=p.getOwnedObjects().find((o:any)=>o.name==="SHELTER");s.actions.orderUnits([a.id],OrderType.Occupy,host.id);}
 if(k==="reentry"&&t===150){const host=p.getOwnedObjects().find((o:any)=>o.name==="SHELTER");s.actions.orderUnits([host.id],OrderType.Deploy,host.id);}
}
function advance(screen:any){const g=screen.game,t=g.currentTick;act(screen);screen.gameTurnMgr.doGameTurn(t*screen.gameTurnMgr.getTurnMillis());if(g.currentTick!==t+1)throw Error("Turn stalled "+t);return read(g);}
function actualScreen(x:Awaited<ReturnType<typeof mount>>,errors:any[],notices:any[],routes:any[],events:any[]){
 const s:any=Object.assign(Object.create(GameScreen.prototype),deferredCommon(x.m),{gameLoader:x.gameLoader,replayManager:x.storage,localPrefs:prefs,backgroundStorageQueue:Promise.resolve(),backgroundCheckpointGeneration:1,toastApi:{push:(s:string)=>notices.push(s)},loadUi:()=>({}),controller:{goToScreen:(_:any,p:any)=>routes.push(p)},gameAnimationLoop:{stop:noop,destroy:noop},uiAnimationLoop:{start:noop},
  errorHandler:{handle:(e:any,s:string)=>errors.push([String(e),s])},messageBoxApi:{show:(s:string)=>errors.push([s])},handleMapLoadError:(e:any)=>errors.push([String(e)]),handleGameLoadError:(e:any)=>errors.push([String(e)]),handleError:(e:any,s:string)=>errors.push([String(e),s]),
  onGameStart:(local:any,g:any,_ui:any,queue:any,factory:any,replay:any)=>{s.actions=new ActionsApi(g,factory,queue,local);g.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(["RANGER","SCOUT"].includes(e.gameObject?.name))events.push({kind:"spawn",tick:g.currentTick,id:e.gameObject.id,owner:e.gameObject.owner.name,name:e.gameObject.name});});
 g.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(["RANGER","SCOUT"].includes(e.target?.name))events.push({kind:"factory",tick:g.currentTick,id:e.target.id,owner:e.target.owner.name,name:e.target.name,paid:e.paid,price:e.target.purchaseValue});});
 g.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(["RANGER","SCOUT"].includes(e.gameObject?.name))events.push({kind:"unspawn",tick:g.currentTick,id:e.gameObject.id,owner:e.gameObject.owner.name,name:e.gameObject.name});});const end=()=>s.onGameEnd(g,local,undefined,replay);g.onEnd.subscribe(end);s.disposables.add(()=>g.onEnd.unsubscribe(end));g.start();}});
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
const savedTask=(r:any)=>r.worldState?.objects?.find((o:any)=>o.id===6)?.traits.flatMap((t:any)=>t.state?.tasks??[]).find((t:any)=>typeof t?.type==="string"&&t.type.includes("move-subclass")||t?.type==="paid-infantry-stock-campaign-adjacent-released-tail-v1");
const receipt=(r:any)=>({savedTask:savedTask(r)??null,identity:r.modHash,finishedTick:r.finishedTick,records:r.actionRecords.map((a:any)=>[a.tick,a.playerId,a.actionType,[...a.data]]),checkpoints:r.hashCheckpoints,worldBanks:r.worldState?.players?.map((p:any)=>[p.name,p.credits])??null,latch:r.extensionState?.triggerState?.stockBuiltInfantry??null,engineVersion:r.engineVersion});
const qualifies=(row:any)=>{const a=row.tail,t=a?.task,s=t?.state,m=a?.move;return !!a&&a.hostStatus===0&&a.holder===null&&!!t&&s.status===1&&s.cancellable===true&&s.preventOpportunityFire===false&&s.options.strictCloseEnough===false&&a.actorTile[0]===s.targetTile.rx&&a.actorTile[1]===s.targetTile.ry&&m.reservedPathNodes.length===0&&[0,1].includes(m.locomotorState?.endPauseFrames);};
async function startScreen(){
 const x=await mount(),errors:any[]=[],notices:any[]=[],routes:any[]=[],events:any[]=[],s=actualScreen(x,errors,notices,routes,events);
 const params=campaignLaunchToGameScreenParams(x.m.launchDef,{playerName:"Commander",timestamp:42000,gameOptions:{gameSpeed:5}});
 await s.onEnter(params);if(!s.game)throw Error(JSON.stringify(errors));return {x,s,errors,notices,routes,events};
}
w.createAdjacentTailMission=async()=>{
 const {x,s,errors,notices,routes,events}=await startScreen(),init=read(s.game),rows:any[]=[],saves:any[]=[],forged:any[]=[];
 let origin:any;
 while(s.game.status!==GameStatus.Ended&&s.game.currentTick<360){
  const row=advance(s);rows.push(row);
  const a=s.game.localPlayer.getOwnedObjects(true).find((o:any)=>o.name==="SCOUT"),t=a?.unitOrderTrait.getCurrentTask();
  if(a&&t&&!origin)origin={actor:a,task:t,node:t.rallyPoint};
  if(!qualifies(row)||!(saves.length===0||row.tick===activeTick||row.tail.move.locomotorState.endPauseFrames===0))continue;
  if(a!==origin.actor||t!==origin.task||t.rallyPoint!==origin.node)throw Error("Actual original delivery identity changed");
  const before=new Set((await x.storage.loadListExact()).map(e=>e.id));await s.saveGame(s.game);
  const e=(await x.storage.loadListExact()).find(e=>!before.has(e.id)&&e.name.startsWith("[SAVE] "));
  if(!e)throw Error("No actual newly written active checkpoint");
  const rec=await x.storage.loadReplay(e);saves.push({id:e.id,row,record:receipt(rec),originalTaskAndNode:true});
  if(row.tick===activeTick&&savedTask(rec)?.type==="paid-infantry-stock-campaign-adjacent-released-tail-v1"){
   for(const mode of ["receipt-owner","receipt-blocker","receipt-node","path","path-alias","ignored-flag","blocker-body","move-extension","production-extension","omit-world","omit-extension"]){
    const bad=new Replay();bad.unserialize(rec.serialize());const desc=savedTask(bad),ww=bad.worldState as any,ext=bad.extensionState as any;
    if(mode==="receipt-owner")desc.releaseReceipt.owner=9;
    if(mode==="receipt-blocker")desc.releaseReceipt.blocker=99;
    if(mode==="receipt-node")desc.releaseReceipt.rally.rx++;
    if(mode==="path")desc.path[0].rx++;
    if(mode==="path-alias")desc.plainMoveState.binding.reservedIndices=[0];
    if(mode==="ignored-flag")desc.ignoredBlockersAbsent=false;
    if(mode==="blocker-body")ww.objects.find((o:any)=>o.id===5).position.rx++;
    if(mode==="move-extension")ext.moveStates.find((o:any)=>o.objectId===6).state.currentWaypoint.rx++;
    if(mode==="production-extension")ext.players.find((o:any)=>o.playerListIndex===0).productionState.queues.find((q:any)=>q.type===2).status=99;
    if(mode==="omit-world")bad.worldState=undefined;
    if(mode==="omit-extension")bad.extensionState=undefined;
    bad.name="[SAVE] forged adjacent exit "+mode;forged.push({mode,id:await x.storage.saveReplay(bad,true)});
   }
  }
 }
 const final=read(s.game),terminal=await terminalEntry(x,s,routes),entry=(await x.storage.loadList(true)).find(e=>e.id===terminal.id)!;
 const complete=await x.storage.loadReplay(entry);await s.onLeave();
 return {init,rows,final,events,score:terminal.score,terminalId:terminal.id,complete:receipt(complete),saves,forged,identity:Engine.getContentIdentity(),witness:x.witness,errors,notices,media:x.media,playback:w.authoredPlaybackCalls};
};
w.createAdjacentTailBackground=async()=>{
 const {x,s,errors,notices,events}=await startScreen();
 while(s.game.currentTick<activeTick)advance(s);
 const row=read(s.game);if(!qualifies(row))throw Error("Missing actual active final tail");
 await s.saveBackgroundGameState(s.game,1);const marker=JSON.parse(prefs.getItem(StorageKey.BackgroundResume)!);
 const entry=(await x.storage.loadListExact()).find(e=>e.id===marker.replayId)!;
 return {row,id:entry.id,marker,record:receipt(await x.storage.loadReplay(entry)),errors,notices,events,media:x.media,playback:w.authoredPlaybackCalls};
};
w.openAdjacentTailMission=async({kind,id,marker}:{kind:string,id:string,marker?:any})=>{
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
 let admitted=false,rows:any[]=[],restored:any=null,finished=false,final:any=null,failureFrontier:any=null;
 const backgroundRetained=kind==="background"?!!prefs.getItem(StorageKey.BackgroundResume):undefined;
 if(route&&kind.includes("viewer")){
  const viewer:any=Object.assign(Object.create(ReplayScreen.prototype),deferredCommon(x.m),handlers,{gameLoader:x.gameLoader,onGameStart:(g:any)=>g.start(),leaveAction:noop});
  try{await viewer.onEnter({replay:route});if(viewer.game){admitted=true;const g=viewer.game;restored=read(g);
   for(let i=0;i<record.finishedTick;i++){viewer.gameTurnMgr.doGameTurn(0);rows.push(read(g));}viewer.gameTurnMgr.doGameTurn(0);final=read(g);finished=viewer.gameTurnMgr.isFinished();}
  }catch(e){errors.push([String(e)]);if(viewer.game)failureFrontier=read(viewer.game);}finally{await viewer.onLeave();}
 }else if(route){
  const s=actualScreen(x,errors,notices,routes,events);
  try{await s.onEnter(route);if(s.game){admitted=true;while(s.gameTurnMgr.isResuming()&&!s.gameTurnMgr.getErrorState())s.gameTurnMgr.doGameTurn(0);
   restored=read(s.game);

   while(s.game.status!==GameStatus.Ended&&s.game.currentTick<360){
    rows.push(advance(s));
   }
   finished=true;final=read(s.game);
   // No asynchronous navigation is allowed to leak past closure; the result
   // route is exercised by the separate genuine creator.
  }}catch(e){errors.push([String(e)]);if(s.game)failureFrontier=read(s.game);}finally{await s.onLeave();}
 }
 const bytes=atob(record.serialize());const hash=await crypto.subtle.digest("SHA-256",Uint8Array.from(bytes,c=>c.charCodeAt(0)));
 return {kind,routed:!!route,admitted,restored,rows,final,failureFrontier,finished,identity:Engine.getContentIdentity(),witness:x.witness,errors,notices,events,media:x.media,playback:w.authoredPlaybackCalls,backgroundRetained,record:receipt(record),sha256:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("")};
};
