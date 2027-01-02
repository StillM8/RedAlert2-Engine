import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {deferredMount,deferredCommon} from "./campaign-replay-admission.browser";
import {paidNoncrawlContent,observePaidNoncrawl,type ProneCase} from "@/test/helpers/YrOrdinaryPaidNonCrawlingScenario";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {readOwnedWeaponDamageEvidence} from "@/test/helpers/OwnedWeaponDamageEvidence";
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
const probe=new URLSearchParams(location.search).get("case")??"noncrawl";
const variants:Record<string,ProneCase>={noncrawl:{crawls:false},crawl:{crawls:true},default:{},numeric:{rawCrawls:"0"},alias:{crawls:false,imageAlias:true},deployed:{crawls:true},idle:{crawls:true}};
if(!variants[probe])throw Error("Unknown noncrawling browser case");
const variant=variants[probe],limit=260,saveTick=205;
function observer(g:any){
 const x=observePaidNoncrawl(g,g.getPlayerByName("Blue")),hits:any[]=[],births:any[]=[],attacks:any[]=[];
 const removed:any[]=[];const sub=(type:any,fn:any)=>{g.events.subscribe(type,fn);removed.push(()=>g.events.unsubscribe(type,fn));};
 sub(EventType.FactoryProduceUnit,(e:any)=>{if(e.target?.name==="FOOTMAN"&&e.target.owner.name==="Blue")births.push({tick:g.currentTick,id:e.target.id,paid:e.paid,price:e.target.purchaseValue});});
 sub(EventType.InflictDamage,(e:any)=>{const foot=x.getFoot();if(foot&&e.target===foot){const hit=readOwnedWeaponDamageEvidence(e,x.actor,foot,x.actor.primaryWeapon,x.actor.primaryWeapon.rules.name);if(hit)hits.push({tick:g.currentTick,prone:foot.stance,...hit});}});
 sub(EventType.ObjectAttacked,(e:any)=>{const foot=x.getFoot();if(foot&&e.target===foot&&e.attacker?.obj===x.actor)attacks.push({tick:g.currentTick,ordinary:e.attacker.ordinaryProjectileImpact,unmodified:e.attacker.yrOrdinaryUnmodifiedProjectile,incidental:e.incidental,artName:foot.art.art.name,raw:foot.art.art.getString("Crawls"),own:foot.art.art.sourceSectionFor("Crawls")===foot.art.art,sameSection:g.art.getIni().getSection(foot.rules.imageName)===foot.art.art,sameArt:g.art.getObject(foot.name,foot.type)===foot.art});});
 return {...x,read:()=>({...x.observe(),underlying:x.getFoot()?.getUnderlyingStanceForCheckpoint?.()??x.getFoot()?._stance??null}),hits,births,attacks,dispose:()=>removed.forEach(fn=>fn())};
}
async function mount(){
 const content=paidNoncrawlContent(variant);if(probe==="deployed")content.cfg.getSection("FOOTMAN").set("Deployer","yes");const m=await deferredMount(50,content.mapText.replace("MultiplayerOnly=yes","NewINIFormat=4\nMultiplayerOnly=yes").replaceAll("Blue,","Spawn1,").replaceAll("Amber,","Spawn2,").replace("[Units]","3=Spawn2,ACADEMY,256,31,27,0,None,0,0,1,Guard,0,0,0,0,0\n[Units]"),{},"[Battle]\n0=Battle,Repair,fixture.ini,standard,yes");
 mountIniFiles(m.vfs,"authored-noncrawling",{[Engine.customRulesFileName]:content.cfg.toString()+"\n[NukePayload]\nDamage=0\nRange=1\nROF=1\nProjectile=PROBEFLASH\nWarhead=PROBEWH\n",[Engine.customArtFileName]:content.ar.toString(),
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
 const raw=await m.loader.load(m.launchDef.mapFile),opts={...content.opts,gameMode:0,humanPlayers:[content.opts.humanPlayers[0]],aiPlayers:[{difficulty:AiDifficulty.Easy,countryId:1,colorId:1,startPos:1,teamId:1}],mapName:m.launchDef.mapFile,mapTitle:"Authored paid derived infantry stance",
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
   s.actions=new ActionsApi(g,factory,queue,local);s.obs=observer(g);s.disposables.add(()=>s.obs.dispose());g.start();
  }});
 return s;
}
function step(s:any,rows:any[]){
 const g=s.game,t=g.currentTick;s.gameTurnMgr.doGameTurn(t*s.gameTurnMgr.getTurnMillis());if(g.currentTick!==t+1)throw Error("Noncrawling turn stalled "+t);
 const row=s.obs.read();rows.push(row);return row;
}
function prepare(s:any,rows:any[]){
 const g=s.game,o=s.obs,p=g.getPlayerByName("Blue"),api=s.actions;
 const until=(f:()=>boolean,label:string,max=500)=>{for(let i=0;i<max&&!f();i++)step(s,rows);if(!f())throw Error(label+" "+JSON.stringify(o.read()));};
 while(g.currentTick<10)step(s,rows);
 api.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"FOOTMAN",1);until(()=>!!o.getFoot(),"paid foot not born");const foot=o.getFoot();until(()=>foot.unitOrderTrait.isIdle()&&!o.shop.factoryTrait.deliveringUnit,"normal factory not settled");const bought=o.read();
 if(p.credits!==800||foot.purchaseValue!==200||!o.births.some((b:any)=>b.id===foot.id&&b.paid&&b.price===200))throw Error("Actual real paid infantry missing "+JSON.stringify({bought,births:o.births}));
 if(probe==="deployed"){api.orderUnits([foot.id],OrderType.DeploySelected);until(()=>foot.deployerTrait?.isDeployed()&&foot.unitOrderTrait.isIdle(),"actual explicit deployment did not settle");}
 api.orderUnits([o.actor.id],OrderType.ForceAttack,foot.id);until(()=>o.hits.length>=2,"actual normal donor hits not reached");api.orderUnits([o.actor.id],OrderType.Stop);step(s,rows);const beforeMove=o.read();
 if(probe==="idle"){until(()=>o.actor.unitOrderTrait.isIdle(),"actual donor Stop task did not settle");return {bought,beforeMove:o.read(),moving:o.read()};}if(probe==="deployed")return {bought,beforeMove,moving:beforeMove};
 api.orderUnits([foot.id],OrderType.Move,foot.tile.rx+3,foot.tile.ry);until(()=>foot.moveTrait.isMoving(),"actual normal paid move did not start");const moving=o.read();return {bought,beforeMove,moving};
}
const receipt=(r:any,actor?:number)=>({identity:r.modHash,finishedTick:r.finishedTick,records:r.actionRecords.map((a:any)=>[a.tick,a.playerId,a.actionType,[...a.data]]),
 checkpoints:r.hashCheckpoints,suppression:r.worldState?.objects?.find((o:any)=>o.id===actor)?.traits?.find((t:any)=>t.key==="SuppressionTrait")?.state??null,engineVersion:r.engineVersion});
function readStanceWire(s:any){
 const g=s.game,actor=s.obs.getFoot();if(!actor)return null;
 const world=captureWorldState(g),extension=captureExtensionState(g),record=world.objects.find(o=>o.id===actor.id);
 return {tick:g.currentTick,base:actor.getUnderlyingStanceForCheckpoint?.()??actor._stance,effective:actor.stance,suppression:actor.suppressionTrait?.captureState(),record,move:extension.moveStates?.filter((r:any)=>r.objectId===actor.id),taskName:actor.unitOrderTrait.getCurrentTask()?.constructor?.name??null,worldHash:g.getHash(),profile:g.rules.yrOrdinaryInfantryPronePolicy,human:g.gameOpts.humanPlayers?.length,lan:g.getLanOrderSelectionHash()??null};
}
async function save(s:any,x:any){
 const before=new Set((await x.storage.loadListExact()).map((e:any)=>e.id));await s.saveGame(s.game);
 const entry=(await x.storage.loadListExact()).find((e:any)=>!before.has(e.id)&&e.name.startsWith("[SAVE] "));
 if(!entry)throw Error("Actual manual save not persisted");return {id:entry.id,row:s.obs.read(),record:receipt(await x.storage.loadReplay(entry),s.obs.getFoot()?.id),wire:readStanceWire(s)};
}
const key="ordinarySuppressionStance";
w.createStanceCheckpoint=async()=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],s=actualScreen(x,errors,notices),rows:any[]=[];
 await s.onEnter(x.params);if(!s.game||!s.obs)throw Error(JSON.stringify({errors,notices,witness:x.witness}));const init=s.obs.read(),prepared=prepare(s,rows),first=s.game.currentTick,active:any[]=[];
 for(const tick of [first,first+4,first+14,first+27]){while(s.game.currentTick<tick)step(s,rows);active.push(await save(s,x));}
 while(s.game.currentTick<saveTick)step(s,rows);
 if(!s.obs.getFoot().unitOrderTrait.isIdle()||s.obs.getFoot().moveTrait.isMoving())throw Error("Normal movement not settled by actual frontier");
 const settled=await save(s,x),forged:any[]=[];
 if(probe==="crawl"&&active[0].wire?.record?.core?.[key]){
  const entry=(await x.storage.loadListExact()).find((e:any)=>e.id===active[0].id)!,rec=await x.storage.loadReplay(entry);
  for(const mode of ["underlying","effective","timer","omit-marker","move-duplicate","move-forge","omit-world","omit-extension"]){
   const bad=new Replay();bad.unserialize(rec.serialize());const id=active[0].row.targetId,row=(bad.worldState as any).objects.find((o:any)=>o.id===id),mark=row.core[key];
   if(mode==="underlying")mark.underlying=2;else if(mode==="effective")mark.effective=0;else if(mode==="timer")mark.suppression.suppressionTicks++;
   else if(mode==="omit-marker")delete row.core[key];else if(mode==="move-duplicate")(bad.extensionState as any).moveStates.push((bad.extensionState as any).moveStates.find((r:any)=>r.objectId===id));
   else if(mode==="move-forge")(bad.extensionState as any).moveStates.find((r:any)=>r.objectId===id).state.speedPenalty=99;
   else if(mode==="omit-world")bad.worldState=undefined;else bad.extensionState=undefined;
   bad.name="[SAVE] forged derived stance "+mode;forged.push({mode,id:await x.storage.saveReplay(bad,true)});
  }
 }
 while(s.game.currentTick<limit)step(s,rows);
 const final=s.obs.read();s.replay.finish(s.game.currentTick);const tape=await x.storage.saveReplay(s.replay,true),events={births:s.obs.births,hits:s.obs.hits,attacks:s.obs.attacks};await s.onLeave();
 return {init,rows,prepared,active,settled,final,tape,events,forged,identity:Engine.getContentIdentity(),witness:x.witness,errors,notices,media:x.media,playback:w.authoredPlaybackCalls};
};
w.createStanceBackground=async()=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],s=actualScreen(x,errors,notices),rows:any[]=[];
 await s.onEnter(x.params);if(!s.game||!s.obs)throw Error(JSON.stringify(errors));prepare(s,rows);const first=s.game.currentTick;
 while(s.game.currentTick<first+4)step(s,rows);
 const row=s.obs.read(),wire=readStanceWire(s);await s.saveBackgroundGameState(s.game,1);const marker=JSON.parse(prefs.getItem(StorageKey.BackgroundResume)!);
 const entry=(await x.storage.loadListExact()).find(e=>e.id===marker.replayId)!;
 const record=receipt(await x.storage.loadReplay(entry),row.targetId),continued:any[]=[];
 // Observe the same natural live creator after its true background save,
 // then abruptly close the page (no onLeave, no synthetic continuation).
 while(s.game.currentTick<limit)step(s,continued);
 return {row,wire,id:entry.id,marker,record,continued,final:s.obs.read(),errors,notices,media:x.media,playback:w.authoredPlaybackCalls};
};
w.openStanceCheckpoint=async({kind,id,marker}:{kind:string,id:string,marker?:any})=>{
 const x=await mount(),errors:any[]=[],notices:any[]=[],entry=(await x.storage.loadListExact()).find(e=>e.id===id);
 if(!entry)throw Error("Missing actual noncrawling OPFS entry "+id);const record=await x.storage.loadReplay(entry);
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
 else throw Error("Unknown derived infantry stance open route");
 let admitted=false,rows:any[]=[],restored:any=null,finished=false,final:any=null,wires:any[]=[];
 if(route&&kind.includes("viewer")){
  const viewer:any=Object.assign(Object.create(ReplayScreen.prototype),deferredCommon(x.m),handlers,{gameLoader:x.gameLoader,onGameStart:(g:any)=>{viewer.obs=observer(g);viewer.disposables.add(()=>viewer.obs.dispose());g.start();},leaveAction:noop});
  try{await viewer.onEnter({replay:route});if(viewer.game){admitted=true;const g=viewer.game;restored=viewer.obs.read();
   for(let i=0;i<record.finishedTick;i++){viewer.gameTurnMgr.doGameTurn(0);rows.push(viewer.obs.read());if([96,100,110,123,124,205].includes(viewer.game.currentTick))wires.push(readStanceWire(viewer));}
   viewer.gameTurnMgr.doGameTurn(0);final=viewer.obs.read();finished=viewer.gameTurnMgr.isFinished();}
  }catch(e){errors.push([String(e)]);if(viewer.game&&viewer.obs){final=viewer.obs.read();wires.push(readStanceWire(viewer));}}finally{await viewer.onLeave();}
 }else if(route){
  const s=actualScreen(x,errors,notices);
  try{await s.onEnter(route);if(s.game){admitted=true;while(s.gameTurnMgr.isResuming()&&!s.gameTurnMgr.getErrorState())s.gameTurnMgr.doGameTurn(0);restored=s.obs.read();wires.push(readStanceWire(s));
   if(s.gameTurnMgr.getErrorState())throw s.gameTurnMgr.getErrorState();
   while(s.game.currentTick<limit)step(s,rows);
   finished=true;final=s.obs.read();
  }}catch(e){errors.push([String(e)]);if(s.game&&s.obs){final=s.obs.read();wires.push(readStanceWire(s));}}finally{await s.onLeave();}
 }
 const hash=await crypto.subtle.digest("SHA-256",Uint8Array.from(atob(record.serialize()),c=>c.charCodeAt(0)));
 return {kind,routed:!!route,admitted,restored,rows,final,finished,wires,identity:Engine.getContentIdentity(),witness:x.witness,errors,notices,media:x.media,playback:w.authoredPlaybackCalls,record:receipt(record),sha256:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("")};
};
