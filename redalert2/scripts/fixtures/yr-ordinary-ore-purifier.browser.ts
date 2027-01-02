import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {deferredMount,deferredCommon} from "./campaign-replay-admission.browser";
import {orePurifierContent,observeOrePurifier,type OrePurifierScenarioOptions} from "@/test/helpers/YrOrdinaryOrePurifierScenario";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {QueueStatus} from "@/game/player/production/ProductionQueue";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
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


const w=window as any,noop=()=>{},strings={get:(s:string,...args:any[])=>args.length?s+" "+args.join(" "):s};
const prefs={getItem:(k:string)=>localStorage.getItem(k)??undefined,setItem:(k:string,v:string)=>{localStorage.setItem(k,v);return true;},removeItem:(k:string)=>localStorage.removeItem(k)};
const probe=new URLSearchParams(location.search).get("case")??"dynamic";
const variants:Record<string,OrePurifierScenarioOptions & {mode?:Parameters<typeof orePurifierContent>[0]}>={
 dynamic:{restorePower:true},full:{supply:100},none:{purifier:false},gem:{mode:"gem"},special:{special:true},unpowered:{unpowered:true},inbound:{lifecycle:"capture-in"},custom:{bonus:"0.2"},multiple:{lifecycle:"multiple"}
};
if(!variants[probe])throw Error("Unknown authored ore purifier case");
const variant=variants[probe],limit=1050;
function observer(g:any){
 const o=observeOrePurifier(g,g.getPlayerByName("Blue"));
 return {...o,read:()=>({...o.view(),allPurifiers:g.getAllPlayers().flatMap((p:any)=>p.getOwnedObjects(true).filter((x:any)=>x.name==="PURIFIER").map((x:any)=>({id:x.id,owner:x.owner.name,ready:x.buildStatus,world:g.world.hasObjectId(x.id),hp:x.healthTrait.getHitPoints(),spawned:x.isSpawned})))})};
}
async function mount(){
 const content=orePurifierContent(variant.mode??"ordinary",-1,variant);
 const m=await deferredMount(50,content.mapText.replace("MultiplayerOnly=yes","NewINIFormat=4\nMultiplayerOnly=yes").replaceAll("Blue,","Spawn1,").replaceAll("Amber,","Spawn2,").replace("[Structures]","[Structures]\n10=Spawn2,YARD,256,36,36,0,None,0,0,1,Guard,0,0,0,0,0\n11=Spawn2,SHOP,256,37,35,0,None,0,0,1,Guard,0,0,0,0,0"),{},"[Battle]\n0=Battle,Harvest,fixture.ini,standard,yes");
 mountIniFiles(m.vfs,"authored-ore-purifier",{[Engine.customRulesFileName]:content.cfg.toString()+"\n[NukePayload]\nDamage=0\nRange=1\nROF=1\nProjectile=PurifierFlash\nWarhead=PurifierWH\n",[Engine.customArtFileName]:content.ar.toString(),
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
 const raw=await m.loader.load(m.launchDef.mapFile),opts={...content.opts,gameMode:0,humanPlayers:[content.opts.humanPlayers[0]],aiPlayers:[{difficulty:AiDifficulty.Easy,countryId:1,colorId:1,startPos:1,teamId:1}],mapName:m.launchDef.mapFile,mapTitle:"Authored paid ore purifier",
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
 const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("ore-purifier-proof",{create:true});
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
   s.actions=new ActionsApi(g,factory,queue,local);s.obs=observer(g);s.disposables.add(()=>s.obs.dispose());g.start();
  }});
 return s;
}
function step(s:any,rows:any[]){
 const g=s.game,t=g.currentTick;s.gameTurnMgr.doGameTurn(t*s.gameTurnMgr.getTurnMillis());if(g.currentTick!==t+1)throw Error("Ore turn stalled "+t);
 const row=s.obs.read();rows.push(row);return row;
}

function prepare(s:any,rows:any[],events:any[]){
 const g=s.game,p=g.getPlayerByName("Blue"),api=s.actions,q=p.production.getQueue(QueueType.Structures),o=s.obs;
 const until=(f:()=>boolean,label:string,max=1600)=>{for(let i=0;i<max&&!f();i++)step(s,rows);if(!f())throw Error(label+" "+JSON.stringify(o.read()));};
 const get=(n:string)=>p.getOwnedObjects(true).find((a:any)=>a.name===n);
 const place=(name:string,x:number,y:number)=>{
  api.queueForProduction(QueueType.Structures,ObjectType.Building,name,1);
  until(()=>q.status===QueueStatus.Ready,"paid queue "+name);
  const queue=q.captureState(),tile=g.map.tiles.getByMapCoords(x,y);
  if(!g.getConstructionWorker(p).canPlaceAt(name,tile,{normalizedTile:true,paidPlacement:true}))throw Error("Actual placement refused "+name);
  api.placeBuilding(name,x,y);step(s,rows);until(()=>!!get(name)&&get(name).buildStatus===BuildStatus.Ready,"actual ready "+name);
  const a=get(name);events.push({kind:"placed",tick:g.currentTick,name,id:a.id,price:a.purchaseValue,queue,bank:p.credits});
 };
 until(()=>p.getOwnedObjects().filter((x:any)=>x.isBuilding()).every((x:any)=>x.buildStatus===BuildStatus.Ready),"ordinary starting buildings ready");
 if(variant.purifier!==false&&variant.lifecycle!=="capture-in")place("PURIFIER",24,25);
 api.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"MINER",1);until(()=>o.births.length===1,"real paid miner");
 return {place,until,get};
}
const receipt=(r:any)=>({identity:r.modHash,finishedTick:r.finishedTick,records:r.actionRecords.map((a:any)=>[a.tick,a.playerId,a.actionType,[...a.data]]),checkpoints:r.hashCheckpoints,engineVersion:r.engineVersion,worldBanks:r.worldState?.players?.map((p:any)=>[p.name,p.credits])??null});
async function save(s:any,x:any,ids:Set<any>){
 await s.saveGame(s.game);const entry=(await x.storage.loadListExact()).find((e:any)=>!ids.has(e.id)&&e.name.startsWith("[SAVE] "));
 if(!entry)throw Error("No actual OPFS save at "+s.game.currentTick);
 ids.add(entry.id);return {id:entry.id,row:s.obs.read(),record:receipt(await x.storage.loadReplay(entry))};
}
w.createPurifier=async(background=false)=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],s=actualScreen(x,errors,notices),rows:any[]=[],events:any[]=[],ids=new Set<any>();
 await s.onEnter(x.params);if(!s.game||!s.obs)throw Error(JSON.stringify(errors));const init=s.obs.read(),p=s.game.getPlayerByName("Blue"),g=s.game;
 const ctrl=prepare(s,rows,events);let active:any=null,settled:any=null,marker:any=null,seen=0;
 while(g.currentTick<limit){
  const prev=s.obs.read();
  if(!background&&!active&&(probe!=="inbound"||seen===1)&&prev.unit?.harvest.status===8&&prev.unit.docked&&prev.unit.reserved){active=await save(s,x,ids);}
  const next=step(s,rows);
  if(prev.unit&&(prev.unit.harvest.ore||prev.unit.harvest.gems)&&next.unit?.harvest.ore===0&&next.unit?.harvest.gems===0&&next.credits>prev.credits){
   events.push({kind:"payout",tick:g.currentTick,before:prev.credits,after:next.credits,amount:next.credits-prev.credits,cargo:prev.unit.harvest.ore,gems:prev.unit.harvest.gems,low:prev.low,drain:prev.drain,power:prev.power,providers:prev.allPurifiers,lease:[prev.unit.docked,prev.unit.reserved]});seen++;
   if(seen===1&&variant.restorePower)ctrl.place("PLANT",22,23);
   if(seen===1&&variant.lifecycle==="capture-in"){
    const a=g.getAllPlayers().flatMap((a:any)=>a.getOwnedObjects(true)).find((a:any)=>a.name==="PURIFIER"),e=ctrl.get("MECHANIC");
    s.actions.orderUnits([e.id],OrderType.Capture,a.id);step(s,rows);ctrl.until(()=>a.owner===p,"actual incoming capture");events.push({kind:"captureDone",tick:g.currentTick,id:a.id,owner:a.owner.name});
   }
  }
  if(!settled&&seen>=2&&s.obs.units()[0].unitOrderTrait.isIdle()&&!s.obs.view().unit?.docked&&!s.obs.view().unit?.reserved){
   if(background){
    await s.saveBackgroundGameState(s.game,1);marker=JSON.parse(prefs.getItem(StorageKey.BackgroundResume)!);
    const entry=(await x.storage.loadListExact()).find((e:any)=>e.id===marker.replayId)!;
    settled={id:entry.id,row:s.obs.read(),record:receipt(await x.storage.loadReplay(entry))};
   }else settled=await save(s,x,ids);
  }
 }
 if(seen!==2||!settled||(!background&&!active))throw Error("Natural two unload/settled routes unavailable "+JSON.stringify({seen,active:!!active,settled:!!settled,final:s.obs.read()}));
 const final=s.obs.read();
 let tape:any=null,record:any=null;
 if(!background){s.replay.finish(s.game.currentTick);tape=await x.storage.saveReplay(s.replay,true);const entry=(await x.storage.loadListExact()).find((e:any)=>e.id===tape)!;record=receipt(await x.storage.loadReplay(entry));await s.onLeave();}
 return {init,rows,events,active,settled,tape,record,marker,final,identity:Engine.getContentIdentity(),witness:x.witness,errors,notices,media:x.media,playback:w.authoredPlaybackCalls};
};
w.openPurifier=async({kind,id,marker}:{kind:string,id:string,marker?:any})=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],entry=(await x.storage.loadListExact()).find(e=>e.id===id);
 if(!entry)throw Error("Missing actual ore OPFS entry "+id);const record=await x.storage.loadReplay(entry);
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
 else throw Error("Unknown ore open route");
 let admitted=false,rows:any[]=[],restored:any=null,finished=false,final:any=null,wires:any[]=[];
 if(route&&kind.includes("viewer")){
  const viewer:any=Object.assign(Object.create(ReplayScreen.prototype),deferredCommon(x.m),handlers,{gameLoader:x.gameLoader,onGameStart:(g:any)=>{viewer.obs=observer(g);viewer.disposables.add(()=>viewer.obs.dispose());g.start();},leaveAction:noop});
  try{await viewer.onEnter({replay:route});if(viewer.game){admitted=true;const g=viewer.game;restored=viewer.obs.read();
   for(let i=0;i<record.finishedTick;i++){viewer.gameTurnMgr.doGameTurn(0);rows.push(viewer.obs.read());}
   viewer.gameTurnMgr.doGameTurn(0);final=viewer.obs.read();finished=viewer.gameTurnMgr.isFinished();}
  }catch(e){errors.push([String(e)]);if(viewer.game&&viewer.obs){final=viewer.obs.read();}}finally{await viewer.onLeave();}
 }else if(route){
  const s=actualScreen(x,errors,notices);
  try{await s.onEnter(route);if(s.game){admitted=true;while(s.gameTurnMgr.isResuming()&&!s.gameTurnMgr.getErrorState())s.gameTurnMgr.doGameTurn(0);restored=s.obs.read();
   if(s.gameTurnMgr.getErrorState())throw s.gameTurnMgr.getErrorState();
   while(s.game.currentTick<limit)step(s,rows);
   finished=true;final=s.obs.read();
  }}catch(e){errors.push([String(e)]);if(s.game&&s.obs){final=s.obs.read();}}finally{await s.onLeave();}
 }
 const hash=await crypto.subtle.digest("SHA-256",Uint8Array.from(atob(record.serialize()),c=>c.charCodeAt(0)));
 return {kind,routed:!!route,admitted,restored,rows,final,finished,wires,identity:Engine.getContentIdentity(),witness:x.witness,errors,notices,media:x.media,playback:w.authoredPlaybackCalls,record:receipt(record),sha256:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("")};
};
