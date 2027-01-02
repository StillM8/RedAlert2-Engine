import {deferredMount,deferredCommon} from "./campaign-replay-admission.browser";
import {aircraftRepairContent,type AircraftRepairCase} from "@/test/helpers/YrOrdinaryPaidAircraftRepairContent";
import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {FactoryType} from "@/game/rules/TechnoRules";
import {FactoryStatus} from "@/game/gameobject/trait/FactoryStatus";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {AttackOrder} from "@/game/order/AttackOrder";
import {DockOrder} from "@/game/order/DockOrder";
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
const key="ordinaryPaidAircraftRepairOrigin";

const w=window as any,noop=()=>{},strings={get:(s:string,...args:any[])=>args.length?s+" "+args.join(" "):s};
const prefs={getItem:(k:string)=>localStorage.getItem(k)??undefined,setItem:(k:string,v:string)=>{localStorage.setItem(k,v);return true;},removeItem:(k:string)=>localStorage.removeItem(k)};
const probe=new URLSearchParams(location.search).get("case")??"rounding";
const cases:Record<string,AircraftRepairCase>={
 rounding:{kind:"damage-only",selected:true,rawPrice:700,rawStrength:300},
 minimum:{kind:"damage-only",selected:true,rawPrice:80,rawStrength:300},
 underfunded:{kind:"damage-only",selected:true,rawPrice:999,rawStrength:300},
 tail:{kind:"damage-only",selected:true,rawPrice:700,rawStrength:300,damage:2},
 discount:{kind:"damage-only",selected:true,rawPrice:700,rawStrength:300,discount:true},
 exact:{kind:"damage-only",selected:true,rawPrice:400,rawStrength:100}
};
const variant=cases[probe],limit=720;if(!variant)throw Error("Unknown aircraft repair case");
async function mount(){
 const content=aircraftRepairContent(variant);
 const mapText=content.mapText.replace("MultiplayerOnly=yes","NewINIFormat=4\nMultiplayerOnly=yes").replaceAll("Blue,","Spawn1,").replaceAll("Amber,","Spawn2,").replace("0=Spawn2,VAN","0=Spawn1,VAN").replace("[Units]","3=Spawn2,GUARDFACTORY,256,28,23,0,None,0,0,1,Guard,0,0,0,0,0\n[Units]");
 const m=await deferredMount(50,mapText,{},"[Battle]\n1=Battle,Aircraft,fixture.ini,standard,yes");
 content.cfg.mergeWith(new IniFile("[TESTWH]\nAffectsOwner=yes\n[VAN]\nTechLevel=-1\n[BuildingTypes]\n2=GUARDFACTORY\n[GUARDFACTORY]\nStrength=200\nOwner=Indigo,Ochre\nFactory=UnitType\nSight=4\nPower=0"));
 content.graphics.mergeWith(new IniFile("[GUARDFACTORY]\nFoundation=1x1"));
 mountIniFiles(m.vfs,"authored-aircraft-repair",{[Engine.customRulesFileName]:content.cfg.toString()+"\n[NukePayload]\nDamage=0\nRange=1\nROF=1\nProjectile=Flash\nWarhead=TESTWH\n",[Engine.customArtFileName]:content.graphics.toString(),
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
 const raw=await m.loader.load(m.launchDef.mapFile),opts={...content.opts,humanPlayers:[content.opts.humanPlayers[0]],aiPlayers:[{difficulty:AiDifficulty.Easy,countryId:1,colorId:1,startPos:1,teamId:1}],mapName:m.launchDef.mapFile,mapTitle:"Authored paid aircraft repair",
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
 const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("aircraft-repair-proof",{create:true});
 const storage=new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
 return {m,storage,gameLoader,witness,media,params,content};
}
function observe(g:any,local:any){
 const host=local.getOwnedObjects().find((o:any)=>o.name==="FIELD"),donor=local.getOwnedObjects().find((o:any)=>o.name==="VAN"),prod=local.production.getQueue(QueueType.Aircrafts);
 const units=()=>local.getOwnedObjects().filter((o:any)=>o.name==="WING"),births:any[]=[],damages:any[]=[];
 const off=[
  g.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.owner===local&&e.target.name==="WING")births.push({tick:g.currentTick,id:e.target.id,value:e.target.purchaseValue,paid:e.paid,spawned:e.target.isSpawned,queue:prod.captureState(),lease:host.dockTrait.captureState()});}),
  g.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target?.name==="WING")damages.push({tick:g.currentTick,target:e.target.id,source:e.attacker?.obj?.id??e.source?.id??null,hp:e.target.healthTrait.getHitPoints(),amount:e.damageHitPoints});})
 ];
 const read=()=>{
  const u=units().at(-1),link=u?.traits.find(DockableTrait),rt=host.unitRepairTrait,attack=u?.attackTrait?.captureState();
  return {tick:g.currentTick,credits:local.credits,actor:u?{id:u.id,owner:u.owner.playerListIndex,price:u.purchaseValue,hp:u.healthTrait.getHitPoints(),ammo:u.ammoTrait.ammo,zone:u.zone,tile:[u.tile.rx,u.tile.ry],idle:u.unitOrderTrait.isIdle(),move:u.moveTrait.captureState(),dock:link?.dock?.id??null,reserved:link?.reservedDock?.id??null,origin:link?.getOrdinaryPaidAircraftRepairOrigin?.()??null,targets:[attack.currentTargetId,attack.retaliateTargetId,attack.opportunity]}:null,
    host:{id:host.id,lease:host.dockTrait.captureState(),status:rt.status,cooldown:rt.cooldownTicks,last:rt.lastRepairTickSuccessful,reload:host.unitReloadTrait.captureState()},queue:prod.captureState(),hash:g.getHash(),rng:g.prng.getHash(),rngIndex:g.prng.captureState().index,profile:g.rules.yrOrdinaryAreaArmorPolicy};
 };
 return {host,donor,units,read,births,damages,dispose(){off.forEach((f:any)=>f());}};
}
function actualScreen(x:Awaited<ReturnType<typeof mount>>,errors:any[],notices:any[]){
 const s:any=Object.assign(Object.create(GameScreen.prototype),deferredCommon(x.m),{gameLoader:x.gameLoader,replayManager:x.storage,
  localPrefs:prefs,backgroundStorageQueue:Promise.resolve(),backgroundCheckpointGeneration:1,toastApi:{push:(s:string)=>notices.push(s)},
  loadUi:()=>({}),controller:{goToScreen:noop},gameAnimationLoop:{stop:noop,destroy:noop},uiAnimationLoop:{start:noop},
  errorHandler:{handle:(e:any,s:string)=>errors.push([String(e),s])},messageBoxApi:{show:(s:string)=>errors.push([s])},
  handleMapLoadError:(e:any)=>errors.push([String(e)]),handleGameLoadError:(e:any)=>errors.push([String(e)]),handleError:(e:any,s:string)=>errors.push([String(e),s]),
  onGameStart:(local:any,g:any,_ui:any,queue:any,factory:any)=>{
   s.actions=new ActionsApi(g,factory,queue,local);s.obs=observe(g,g.getPlayerByName("Blue"));s.disposables.add(()=>s.obs.dispose());g.start();
  }});
 return s;
}
function step(s:any,rows:any[]){
 const g=s.game,t=g.currentTick;s.gameTurnMgr.doGameTurn(t*s.gameTurnMgr.getTurnMillis());if(g.currentTick!==t+1)throw Error("Aircraft service turn stalled "+t);
 const row=s.obs.read();rows.push(row);return row;
}
async function prepare(s:any,rows:any[],x:any,flightSave=false){
 const g=s.game,local=g.getPlayerByName("Blue"),{host,donor,units,read}=s.obs,api=s.actions;
 const until=(predicate:()=>boolean,label:string,max=1200)=>{for(let i=0;i<max&&!predicate();i++)step(s,rows);if(!predicate())throw Error(label+" "+JSON.stringify(read()));};
 until(()=>host.buildStatus===BuildStatus.Ready&&host.poweredTrait.isPoweredOn()&&host.factoryTrait.status===FactoryStatus.Idle&&local.production.isAvailableForProduction(g.rules.getObject("WING",ObjectType.Aircraft)),"Actual mounted aircraft factory readiness");
 api.queueForProduction(QueueType.Aircrafts,ObjectType.Aircraft,"WING",1);
 until(()=>!!units()[0]&&host.dockTrait.isDocked(units()[0])&&units()[0].zone===ZoneType.Ground&&units()[0].unitOrderTrait.isIdle(),"Actual paid aircraft delivery");
 const u=units()[0],link=u.traits.get(DockableTrait),berth=host.dockTrait.getDockTile(0);
 api.orderUnits([u.id],OrderType.Move,28,22);
 until(()=>u.zone===ZoneType.Air&&!host.dockTrait.isDocked(u)&&!link.dock&&!link.reservedDock&&Math.abs(u.tile.rx-berth.rx)+Math.abs(u.tile.ry-berth.ry)>=3,"Actual ordinary airborne movement");
 const flight=flightSave?await save(s,x):null;
 const attack=new AttackOrder(g,{forceAttack:true}).set(donor,g.createTarget(u,u.tile));
 if(!attack.isValid()||!attack.isAllowed())throw Error("Actual mounted ordinary donor attack not allowed");
 api.orderUnits([donor.id],OrderType.ForceAttack,u.id);
 until(()=>u.healthTrait.getHitPoints()===x.content.maxHp-(variant.damage??50),"Actual ordinary own-force AA hit");
 api.orderUnits([donor.id],OrderType.Stop);step(s,rows);
 api.orderUnits([u.id],OrderType.Stop);step(s,rows);
 const dock=new DockOrder(g).set(u,g.createTarget(host,host.tile));if(!dock.isValid()||!dock.isAllowed())throw Error("Actual mounted ordinary Dock refused");
 api.orderUnits([u.id],OrderType.Dock,host.id);
 until(()=>u.zone===ZoneType.Ground&&host.dockTrait.isDocked(u)&&host.dockTrait.occupiesDockTile(u)&&u.unitOrderTrait.isIdle()&&!link.reservedDock&&u.moveTrait.isIdle()&&u.attackTrait.isSettledWithoutTargets(),"Actual settled aircraft dock");
 return {docked:read(),flight};
}
const receipt=(r:any,actor?:number)=>({identity:r.modHash,finishedTick:r.finishedTick,records:r.actionRecords.map((a:any)=>[a.tick,a.playerId,a.actionType,[...a.data]]),
 checkpoints:r.hashCheckpoints,origin:r.worldState?.objects?.find((o:any)=>o.id===actor)?.core?.[key]??null,engineVersion:r.engineVersion});
async function save(s:any,x:any){
 const before=new Set((await x.storage.loadListExact()).map((e:any)=>e.id));await s.saveGame(s.game);
 const entry=(await x.storage.loadListExact()).find((e:any)=>!before.has(e.id)&&e.name.startsWith("[SAVE] "));
 if(!entry)throw Error("Actual manual save not persisted");return {id:entry.id,row:s.obs.read(),record:receipt(await x.storage.loadReplay(entry),s.obs.read().actor?.id)};
}
w.createAircraftRepair=async()=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],s=actualScreen(x,errors,notices),rows:any[]=[];
 await s.onEnter(x.params);if(!s.game)throw Error(JSON.stringify(errors));const init=s.obs.read(),{docked,flight}=await prepare(s,rows,x,true);
 while(s.game.currentTick<docked.tick+35)step(s,rows);
 const active=await save(s,x),entry=(await x.storage.loadListExact()).find(e=>e.id===active.id)!,rec=await x.storage.loadReplay(entry),forged:any[]=[];
 if(active.record.origin&&probe==="rounding"){
  for(const mode of ["price","omit","lease","move","production"]){
   const bad=new Replay();bad.unserialize(rec.serialize());const world=bad.worldState as any,row=world.objects.find((o:any)=>o.id===active.row.actor.id),host=world.objects.find((o:any)=>o.id===active.row.host.id);
   if(mode==="price")row.core[key].price++;
   else if(mode==="omit")delete row.core[key];
   else if(mode==="lease")host.traits.find((x:any)=>x.key==="DockTrait").state.docked[0]=null;
   else if(mode==="move"){const r=(bad.extensionState as any).moveStates.find((x:any)=>x.objectId===row.id);r.state.disabled=!r.state.disabled;}
   else (bad.extensionState as any).players.find((x:any)=>x.playerListIndex===row.ownerIndex).productionState.queues[0].maxSize++;
   bad.name="[SAVE] forged aircraft "+mode;forged.push({mode,id:await x.storage.saveReplay(bad,true)});
  }
 }
 while(s.game.currentTick<limit)step(s,rows);
 const final=s.obs.read(),settled=await save(s,x);
 s.replay.finish(s.game.currentTick);const tape=await x.storage.saveReplay(s.replay,true),events={births:s.obs.births,damages:s.obs.damages};
 await s.onLeave();
 return {init,rows,docked,flight,active,settled,final,tape,events,forged,identity:Engine.getContentIdentity(),witness:x.witness,errors,notices,media:x.media,playback:w.authoredPlaybackCalls};
};
w.createAircraftRepairBackground=async()=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],s=actualScreen(x,errors,notices),rows:any[]=[];
 await s.onEnter(x.params);if(!s.game)throw Error(JSON.stringify(errors));const {docked}=await prepare(s,rows,x);
 while(s.game.currentTick<docked.tick+35)step(s,rows);
 const row=s.obs.read();await s.saveBackgroundGameState(s.game,1);const marker=JSON.parse(prefs.getItem(StorageKey.BackgroundResume)!);
 const entry=(await x.storage.loadListExact()).find(e=>e.id===marker.replayId)!;
 return {row,id:entry.id,marker,record:receipt(await x.storage.loadReplay(entry),row.actor?.id),errors,notices,media:x.media,playback:w.authoredPlaybackCalls};
};
w.openAircraftRepair=async({kind,id,marker}:{kind:string,id:string,marker?:any})=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],entry=(await x.storage.loadListExact()).find(e=>e.id===id);
 if(!entry)throw Error("Missing actual aircraft OPFS entry "+id);const record=await x.storage.loadReplay(entry);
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
 else throw Error("Unknown aircraft repair open route");
 let admitted=false,rows:any[]=[],restored:any=null,finished=false,final:any=null;
 if(route&&kind.includes("viewer")){
  const viewer:any=Object.assign(Object.create(ReplayScreen.prototype),deferredCommon(x.m),handlers,{gameLoader:x.gameLoader,onGameStart:(g:any)=>{viewer.obs=observe(g,g.getPlayerByName("Blue"));viewer.disposables.add(()=>viewer.obs.dispose());g.start();},leaveAction:noop});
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
 return {kind,routed:!!route,admitted,restored,rows,final,finished,identity:Engine.getContentIdentity(),witness:x.witness,errors,notices,media:x.media,playback:w.authoredPlaybackCalls,record:receipt(record,(record.worldState as any)?.objects?.find((o:any)=>o.name==="WING")?.id),sha256:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("")};
};
