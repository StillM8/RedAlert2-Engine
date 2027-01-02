import {deferredMount,deferredCommon} from "./campaign-replay-admission.browser";
import {groundDepotContent,observeGroundDepot,prepareGroundDepot,type GroundDepotVariant} from "@/test/helpers/YrOrdinaryGroundDepotRepairScenario";
import {Replay} from "@/network/gamestate/Replay";
import {Engine} from "@/engine/Engine";
import {TheaterType} from "@/engine/TheaterType";
import {TileSets} from "@/game/theater/TileSets";
import {GameLoader} from "@/gui/screen/game/GameLoader";
import {GameScreen} from "@/gui/screen/game/GameScreen";
import {ReplayScreen} from "@/gui/screen/replay/ReplayScreen";
import {ReplaySelScreen} from "@/gui/screen/replay/ReplaySelScreen";
import {LoadGameScreen} from "@/gui/screen/mainMenu/loadGame/LoadGameScreen";
import {SkirmishScreen} from "@/gui/screen/mainMenu/lobby/SkirmishScreen";
import {RootController} from "@/gui/screen/RootController";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {MapDigest} from "@/engine/MapDigest";
import {MapSupport} from "@/engine/MapSupport";
import {MapFile} from "@/data/MapFile";
import {Rules} from "@/game/rules/Rules";
import {ReplayManager} from "@/gui/ReplayManager";
import {ReplayStorageFileSystem} from "@/gui/replay/ReplayStorageFileSystem";
import {RealFileSystemDir} from "@/data/vfs/RealFileSystemDir";
import {mountIniFiles} from "@/test/helpers/PhobosIncludeScenario";
import {ResourceLayer} from "@/data/vfs/ResourceLayer";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionsApi} from "@/game/api/ActionsApi";
import {HudFactory} from "@/gui/screen/game/HudFactory";
import {WorldView} from "@/gui/screen/game/WorldView";
import {StorageKey} from "@/LocalPrefs";
import {Gui} from "@/Gui";
import {ORDINARY_PAID_DEPOT_REPAIR_KEY as key} from "@/game/gameobject/task/OrdinaryPaidDepotRepairType";

const w=window as any,noop=()=>{},strings={get:(s:string,...args:any[])=>args.length?s+" "+args.join(" "):s};
const prefs={getItem:(k:string)=>localStorage.getItem(k)??undefined,setItem:(k:string,v:string)=>{localStorage.setItem(k,v);return true;},removeItem:(k:string)=>localStorage.removeItem(k)};
const probe=(new URLSearchParams(location.search).get("case")??"default-funded-tank") as GroundDepotVariant["mode"];
if(!["default-funded-tank","default-underfunded-tank","default-native-rate-funded-tank","default-income-tank","funded-different-fee","default-discount-tank","near-full"].includes(probe))throw Error("Unknown ground depot browser case");
const variant:GroundDepotVariant={mode:probe},limit=900,
    saveTick=(dockTick:number)=>probe==="default-income-tank"?260:probe==="default-native-rate-funded-tank"?250:dockTick+6;
async function mount(){
 const content=groundDepotContent(variant),m=await deferredMount(50,content.mapText.replace("MultiplayerOnly=yes","NewINIFormat=4\nMultiplayerOnly=yes").replaceAll("Blue,","Spawn1,").replaceAll("Amber,","Spawn2,").replace("[Units]","4=Spawn2,SHOP,256,36,33,0,None,0,0,1,Guard,0,0,0,0,0\n[Units]"),{},"[Battle]\n0=Battle,Repair,fixture.ini,standard,yes");
 mountIniFiles(m.vfs,"authored-ground-depot",{[Engine.customRulesFileName]:content.cfg.toString()+"\n[NukePayload]\nDamage=0\nRange=1\nROF=1\nProjectile=Flash\nWarhead=ProbeWH\n",[Engine.customArtFileName]:content.ar.toString(),
  [Engine.getTheaterSettings(Engine.getActiveEngine(),TheaterType.Snow).theaterIni]:"[General]\n[TileSet0000]\nTilesInSet=1\nFileName=fixturetile\nSetName=Authored"},ResourceLayer.MapOverride);
 await Engine.prepareMatchContent();
 const media:any[]=[],audioPattern=/\.(wav|mp3|ogg|flac|aac|m4a|aud|bik|webm|mp4|aif|aiff|voc|wma|midi|mid|opus)(?:$|[?#])/i;
 for(const method of ["openFile","openFileWithRfs","fileExists","resolveFile","getFile"]){const old=(m.vfs as any)[method];if(typeof old==="function")(m.vfs as any)[method]=function(n:any,...args:any[]){if(typeof n==="string"&&audioPattern.test(n)){media.push([method,n]);throw Error("Media access forbidden");}return old.call(this,n,...args);};}
 for(const method of ["getThemes","getSounds"]){(Engine as any)[method]=()=>{media.push([method]);throw Error("Media collection forbidden");};}
 (Engine as any).unloadTheater=noop;(Engine as any).loadTheater=async(type:any)=>({type,settings:Engine.getTheaterSettings(Engine.getActiveEngine(),type)});
 (TileSets.prototype as any).loadTileData=noop;(TileSets.prototype as any).getGeneralValue=()=>0;(TileSets.prototype as any).getTileImage=content.terrain.getTileImage;
 (TileSets.prototype as any).isCliffTile=()=>false;(TileSets.prototype as any).isHighBridgeBoundaryTile=()=>false;
 (HudFactory.prototype as any).create=()=>({sidebarWidth:0,actionBarHeight:0,getTextColor:()=>0,setMinimap:noop,destroy:noop});
 (WorldView.prototype as any).init=()=>({worldScene:{create3DObject:noop},worldSound:{},renderableManager:{}});
 const real:any=Object.assign(Object.create(GameLoader.prototype),{gameModes:Engine.getMpModes(),speedCheat:new BoxedVar(false),debugBotIndex:new BoxedVar(-1)});
 const witness:any[]=[];
 const gameLoader={clearStaticCaches:noop,load:async(id:string,timestamp:number,opts:any,map:any,name:any,solo:boolean,progress:any)=>{
  const {game:g,theater}=await real.createGame(id,timestamp,opts,map,solo,{});
  g.init(name===undefined?undefined:g.resolveLocalPlayerForSession(name));
  witness.push({name:name??null,profile:Engine.getYrAreaArmorProfile(),content:Engine.getContentIdentity(),bank:g.getPlayerByName("Blue").credits,
    map:opts.mapDigest,solo,campaign:g.campaignMode,house:g.getPlayerByName("Blue").playerListIndex});
  progress?.onLoadProgress?.(100);return {game:g,theater,hudSide:0,cameoFilenames:[]};
 }};
 const raw=await m.loader.load(m.launchDef.mapFile),opts={...content.opts,humanPlayers:[content.opts.humanPlayers[0]],aiPlayers:[{difficulty:AiDifficulty.Easy,countryId:1,colorId:1,startPos:1,teamId:1}],mapName:m.launchDef.mapFile,mapTitle:"Authored paid ground depot",
    mapDigest:MapDigest.compute(raw),mapSizeBytes:raw.getBytes().length,mapOfficial:false};
 const {input}=Engine.prepareProfileMapInput(raw,true);const map=MapFile.fromProfileFile(input,Engine.getPhobosEdition(),Engine.getPhobosInheritance());await Engine.prepareMatchContent();
 const unsupported=MapSupport.check(map,strings as any,opts);
 if(unsupported){
  const rr=new Rules(Engine.getRules().clone().mergeWith(map));
  const weaponIssues=[...rr.weaponTypes.values()].map(n=>({n,section:!!rr.getIni().getSection(n),projectile:rr.getIni().getSection(n)?rr.getWeapon(n)?.projectile:null,warhead:rr.getIni().getSection(n)?rr.getWeapon(n)?.warhead:null}));
  throw Error("Actual authored selected map support refused "+JSON.stringify({unsupported,weaponIssues}));
 }
 let params:any;
 const pregame={getGameOpts:()=>opts,meetsMinimumTeams:()=>true},menu={},view={pregame,menuController:menu,startRequested:false};
 const root:any=Object.assign(Object.create(RootController.prototype),{serverRegions:{},goToScreenBlocking:async(_:any,p:any)=>{params=p;}});
 const lobby:any=Object.assign(Object.create(SkirmishScreen.prototype),{playerName:"Blue",pregameController:pregame,launchView:view,controller:menu,
    rootController:root,errorHandler:{handle:(e:any)=>{throw e;}},messageBoxApi:{show:(s:any)=>{throw Error(s);}},strings});
 await lobby.handleStartGame(view);if(!params)throw Error("Actual ordinary skirmish entry did not route");
 const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("ground-depot-proof",{create:true});
 const storage=new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
 return {m,storage,gameLoader,witness,media,params,content};
}
function actualScreen(x:Awaited<ReturnType<typeof mount>>,errors:any[],notices:any[]){
 const s:any=Object.assign(Object.create(GameScreen.prototype),deferredCommon(x.m),{gameLoader:x.gameLoader,replayManager:x.storage,
  localPrefs:prefs,backgroundStorageQueue:Promise.resolve(),backgroundCheckpointGeneration:1,toastApi:{push:(s:string)=>notices.push(s)},
  loadUi:()=>({}),controller:{goToScreen:noop},gameAnimationLoop:{stop:noop,destroy:noop},uiAnimationLoop:{start:noop},
  errorHandler:{handle:(e:any,s:string)=>errors.push([String(e),s])},messageBoxApi:{show:(s:string)=>errors.push([s])},
  handleMapLoadError:(e:any)=>errors.push([String(e)]),handleGameLoadError:(e:any)=>errors.push([String(e)]),handleError:(e:any,s:string)=>errors.push([String(e),s]),
  onGameStart:(local:any,g:any,_ui:any,queue:any,factory:any)=>{
   s.actions=new ActionsApi(g,factory,queue,local);s.obs=observeGroundDepot(g,g.getPlayerByName("Blue"));s.disposables.add(()=>s.obs.dispose());g.start();
  }});
 return s;
}
function step(s:any,rows:any[]){
 const g=s.game,t=g.currentTick;s.gameTurnMgr.doGameTurn(t*s.gameTurnMgr.getTurnMillis());if(g.currentTick!==t+1)throw Error("Ground depot turn stalled "+t);
 const row=s.obs.read();rows.push(row);return row;
}
function prepare(s:any,rows:any[]){
 try{prepareGroundDepot(variant,s.game,s.actions,s.obs,()=>step(s,rows));}
 catch(e){
  const donor=s.obs.donor,g=s.game,r=donor.rules,weapon=r.primary&&g.rules.getWeapon(r.primary);
  throw Error(String(e)+" actual authored donor "+JSON.stringify({status:g.status,combatants:g.getCombatants().map((p:any)=>({name:p.name,defeated:p.defeated,objects:p.getOwnedObjects().map((o:any)=>[o.id,o.name])})),pending:s.actions.actionQueue.peekAll().map((a:any)=>[a.actionType,a.player?.name,a.orderType]),id:donor.id,owner:donor.owner.name,tile:[donor.tile.rx,donor.tile.ry],
   primary:r.primary,weaponRange:weapon?.range,weaponDamage:weapon?.damage,warhead:weapon?.warhead,projectile:weapon?.projectile,
   task:donor.unitOrderTrait.captureState(),observers:s.obs.damages,records:s.replay.actionRecords.map((a:any)=>[a.tick,a.playerId,a.actionType,[...a.data]]),
   owned:g.getPlayerByName("Blue").getOwnedObjects().map((o:any)=>[o.id,o.name,o.tile.rx,o.tile.ry])}));
 }

 while(!s.obs.read().actor?.dock&&s.game.currentTick<limit)step(s,rows);
 if(!s.obs.read().actor?.dock)throw Error("Actual mounted paid dock not reached");
 return s.obs.read();
}
const receipt=(r:any,host?:number)=>({identity:r.modHash,finishedTick:r.finishedTick,records:r.actionRecords.map((a:any)=>[a.tick,a.playerId,a.actionType,[...a.data]]),
 checkpoints:r.hashCheckpoints,clock:r.worldState?.objects?.find((o:any)=>o.id===host)?.core?.[key]??null,engineVersion:r.engineVersion});
async function save(s:any,x:any){
 const before=new Set((await x.storage.loadListExact()).map((e:any)=>e.id));await s.saveGame(s.game);
 const entry=(await x.storage.loadListExact()).find((e:any)=>!before.has(e.id)&&e.name.startsWith("[SAVE] "));
 if(!entry)throw Error("Actual manual save not persisted");return {id:entry.id,row:s.obs.read(),record:receipt(await x.storage.loadReplay(entry),s.obs.read().host.id)};
}
w.createGroundDepot=async()=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],s=actualScreen(x,errors,notices),rows:any[]=[];
 await s.onEnter(x.params);if(!s.game)throw Error(JSON.stringify(errors));const init=s.obs.read(),docked=prepare(s,rows);
 while(s.game.currentTick<saveTick(docked.tick))step(s,rows);
 const active=await save(s,x),entry=(await x.storage.loadListExact()).find(e=>e.id===active.id)!,rec=await x.storage.loadReplay(entry),forged:any[]=[];
 if(active.record.clock&&probe==="default-funded-tank"){
  for(const mode of ["fee","amount","omit"]){
   const bad=new Replay();bad.unserialize(rec.serialize());const row=(bad.worldState as any).objects.find((o:any)=>o.id===active.row.host.id);
   if(mode==="fee")row.core[key].math.fee++;
   else if(mode==="amount")row.core[key].pulse.amount++;
   else delete row.core[key];
   bad.name="[SAVE] forged ground depot "+mode;forged.push({mode,id:await x.storage.saveReplay(bad,true)});
  }
 }
 while(s.game.currentTick<limit)step(s,rows);
 const final=s.obs.read(),settled=final.actor?.dock?null:await save(s,x);
 s.replay.finish(s.game.currentTick);const tape=await x.storage.saveReplay(s.replay,true),events={births:s.obs.births,damages:s.obs.damages,repairs:s.obs.repairs};
 await s.onLeave();
 return {init,rows,docked,active,settled,final,tape,events,forged,identity:Engine.getContentIdentity(),witness:x.witness,errors,notices,media:x.media,playback:w.authoredPlaybackCalls};
};
w.createGroundDepotBackground=async()=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],s=actualScreen(x,errors,notices),rows:any[]=[];
 await s.onEnter(x.params);if(!s.game)throw Error(JSON.stringify(errors));const docked=prepare(s,rows);
 while(s.game.currentTick<saveTick(docked.tick))step(s,rows);
 const row=s.obs.read();await s.saveBackgroundGameState(s.game,1);const marker=JSON.parse(prefs.getItem(StorageKey.BackgroundResume)!);
 const entry=(await x.storage.loadListExact()).find(e=>e.id===marker.replayId)!;
 return {row,id:entry.id,marker,record:receipt(await x.storage.loadReplay(entry),row.host.id),errors,notices,media:x.media,playback:w.authoredPlaybackCalls};
};
w.openGroundDepot=async({kind,id,marker}:{kind:string,id:string,marker?:any})=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],entry=(await x.storage.loadListExact()).find(e=>e.id===id);
 if(!entry)throw Error("Missing actual depot OPFS entry "+id);const record=await x.storage.loadReplay(entry);
 const handlers={strings,errorHandler:{handle:(e:any,s:string)=>errors.push([String(e),s])},messageBoxApi:{show:(s:string)=>errors.push([s])}};
 let route:any;
 if(kind==="load"){
  const loader:any=Object.assign(Object.create(LoadGameScreen.prototype),handlers,{selectedSave:entry,replayManager:x.storage,rootController:{goToScreen:(_:any,p:any)=>route=p}});
  await loader.loadSelectedSave();
 }else if(kind==="background"){
  prefs.setItem(StorageKey.BackgroundResume,JSON.stringify(marker));const gui:any=Object.assign(Object.create(Gui.prototype),{appVersion:record.engineVersion,localPrefs:prefs});route=await gui.loadBackgroundResumeParams(x.storage);
 }else if(kind==="direct-load")route={create:true,gameId:record.gameId,timestamp:record.gameTimestamp*1000,playerName:"Blue",gameOpts:record.gameOpts,singlePlayer:true,createPrivateGame:false,mapTransfer:false,tournament:false,gservUrl:"",resumeReplay:record};
 else if(kind==="viewer"){
  const selector:any=Object.assign(Object.create(ReplaySelScreen.prototype),handlers,{engineVersion:record.engineVersion,engineModHash:x.m.shell,selectedReplay:entry,replayManager:x.storage,rootController:{goToScreen:(_:any,p:any)=>route=p.replay}});
  await selector.loadSelectedReplay();
 }else if(kind==="direct-viewer")route=record;
 else throw Error("Unknown ground depot open route");
 let admitted=false,rows:any[]=[],restored:any=null,finished=false,final:any=null;
 if(route&&kind.includes("viewer")){
  const viewer:any=Object.assign(Object.create(ReplayScreen.prototype),deferredCommon(x.m),handlers,{gameLoader:x.gameLoader,onGameStart:(g:any)=>{viewer.obs=observeGroundDepot(g,g.getPlayerByName("Blue"));viewer.disposables.add(()=>viewer.obs.dispose());g.start();},leaveAction:noop});
  try{await viewer.onEnter({replay:route});if(viewer.game){admitted=true;const g=viewer.game;restored=viewer.obs.read();
   for(let i=0;i<record.finishedTick;i++){viewer.gameTurnMgr.doGameTurn(0);rows.push(viewer.obs.read());}
   viewer.gameTurnMgr.doGameTurn(0);final=viewer.obs.read();finished=viewer.gameTurnMgr.isFinished();}
  }catch(e){errors.push([String(e)]);if(viewer.game&&viewer.obs)final=viewer.obs.read();}finally{await viewer.onLeave();}
 }else if(route){
  const s=actualScreen(x,errors,notices);
  try{await s.onEnter(route);if(s.game){admitted=true;while(s.gameTurnMgr.isResuming()&&!s.gameTurnMgr.getErrorState())s.gameTurnMgr.doGameTurn(0);restored=s.obs.read();
   if(s.gameTurnMgr.getErrorState())throw s.gameTurnMgr.getErrorState();
   while(s.game.currentTick<limit)step(s,rows);
   finished=true;final=s.obs.read();
  }}catch(e){errors.push([String(e)]);if(s.game&&s.obs)final=s.obs.read();}finally{await s.onLeave();}
 }
 const hash=await crypto.subtle.digest("SHA-256",Uint8Array.from(atob(record.serialize()),c=>c.charCodeAt(0)));
 return {kind,routed:!!route,admitted,restored,rows,final,finished,identity:Engine.getContentIdentity(),witness:x.witness,errors,notices,media:x.media,playback:w.authoredPlaybackCalls,record:receipt(record,1),sha256:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("")};
};
