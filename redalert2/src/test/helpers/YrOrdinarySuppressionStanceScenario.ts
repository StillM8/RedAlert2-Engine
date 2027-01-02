import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {ObjectType} from "@/engine/type/ObjectType";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {OrderType} from "@/game/order/OrderType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {ORDINARY_SUPPRESSION_STANCE_KEY as key,ordinarySuppressionStanceHash} from "@/game/rules/YrOrdinaryDerivedInfantryStancePolicy";
import {paidNoncrawlContent,observePaidNoncrawl,mountedYr,type ProneCase} from "./YrOrdinaryPaidNonCrawlingScenario";
import {readOwnedWeaponDamageEvidence} from "./OwnedWeaponDamageEvidence";
export type StanceVariant=ProneCase&{idle?:boolean;deployed?:boolean;multihuman?:boolean;nonSolo?:boolean};
const ensure=(v:unknown,label:string)=>{if(!v)throw Error(label);};
export function suppressionGame(v:StanceVariant){
 const content=paidNoncrawlContent(v);
 if(v.deployed)content.cfg.getSection("FOOTMAN")!.set("Deployer","yes");
 const map=new MapFile().fromString(v.multihuman?content.mapText:content.mapText.replaceAll("Blue,","Spawn1,").replaceAll("Amber,","Spawn2,").replace("[Units]","3=Spawn2,ACADEMY,256,31,27,0,None,0,0,1,Guard,0,0,0,0,0\n[Units]"));
 const opts={...content.opts,...(v.multihuman?{}:{humanPlayers:[content.opts.humanPlayers[0]],aiPlayers:[{difficulty:AiDifficulty.Easy,countryId:1,colorId:1,startPos:1,teamId:1}]})};
 const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Prone,fixture.ini,standard,yes"),()=>content.cfg);
 const game=GameFactory.create(map as any,content.terrain,content.cfg,content.ar,new IniFile(),new IniFile(),[],71,1,opts as any,modes,!v.nonSolo,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",v.npatch??"none",v.phobos??"none",undefined,v.profile===null?undefined:v.profile??mountedYr);
 const local=game.getPlayerByName("Blue");game.init(local);game.start();
 const obs=observePaidNoncrawl(game,local),f=new ActionFactory(),q=new ActionQueue();new ActionFactoryReg().register(f,game,local.name);
 const read=()=>{const row=obs.observe(),foot=obs.getFoot();return {...row,underlying:foot?.getUnderlyingStanceForCheckpoint()??null};};
 const snapshot=()=>{const foot=obs.getFoot(),world=captureWorldState(game),extension=captureExtensionState(game);return {tick:game.currentTick,row:read(),world,extension,wire:world.objects.find(o=>o.id===foot?.id),move:extension.moveStates?.filter(e=>e.objectId===foot?.id)};};
 return {game,local,opts,obs,f,q,read,snapshot,api:new ActionsApi(game as any,f,q,local)};
}
// Actual normal player queue, factory door, positive donor weapon impacts and
// optionally real Move or DeploySelected actions; no state insertion.
export function recordSuppression(v:StanceVariant){
 const x=suppressionGame(v),{game,local,obs,api}=x,r=new Replay();r.gameOpts=x.opts as any;r.name="Authored paid ordinary suppression";r.gameTimestamp=game.startTimestamp;
 const turns=new SoloPlayTurnManager(game,local,x.q,undefined,new ReplayRecorder(game,r));turns.init();const hits:any[]=[],births:any[]=[],rows:ReturnType<typeof x.read>[]=[],snapshots:any[]=[];
 game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target?.name==="FOOTMAN"&&e.target.owner===local)births.push({id:e.target.id,tick:game.currentTick,paid:e.paid,price:e.target.purchaseValue});});
 game.events.subscribe(EventType.InflictDamage,(e:any)=>{const foot=obs.getFoot();if(e.target===foot){const w=obs.actor.primaryWeapon,hit=readOwnedWeaponDamageEvidence(e,obs.actor,foot,w,w.rules.name);if(hit)hits.push({tick:game.currentTick,...hit});}});
 const step=()=>{ensure(turns.doGameTurn(game.currentTick*turns.getTurnMillis()),"actual turn failed");rows.push(x.read());};
 const until=(f:()=>boolean,label:string,max=500)=>{for(let i=0;i<max&&!f();i++)step();ensure(f(),label+" "+JSON.stringify(x.read()));};
 try{
  while(game.currentTick<10)step();api.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"FOOTMAN",1);
  until(()=>!!obs.getFoot(),"paid absent");const foot=obs.getFoot();until(()=>foot.unitOrderTrait.isIdle()&&!obs.shop.factoryTrait.deliveringUnit,"actual paid factory exit");
  ensure(local.credits===800&&foot.purchaseValue===200&&births.some(b=>b.id===foot.id&&b.paid),"ordinary paid identity");
  if(v.deployed){api.orderUnits([foot.id],OrderType.DeploySelected);until(()=>foot.deployerTrait.isDeployed()&&foot.unitOrderTrait.isIdle(),"actual explicit deploy");}
  api.orderUnits([obs.actor.id],OrderType.ForceAttack,foot.id);until(()=>hits.length>=2,"actual positive hits");api.orderUnits([obs.actor.id],OrderType.Stop);step();
  if(v.idle)until(()=>obs.actor.unitOrderTrait.isIdle(),"actual donor settlement");
  else if(!v.deployed){api.orderUnits([foot.id],OrderType.Move,foot.tile.rx+3,foot.tile.ry);until(()=>foot.moveTrait.isMoving(),"actual plain move");}
  const first=game.currentTick;
  for(const tick of [first,first+4,first+14,first+27,205]){
   while(game.currentTick<tick)step();snapshots.push(x.snapshot());
  }
  while(game.currentTick<260)step();r.finish(game.currentTick);
  return {serial:r.serialize(),rows,snapshots,births,hits,selected:game.ordinarySuppressionCheckpointSolo};
 }finally{turns.dispose();game.dispose();}
}
export function independentSuppressionFrontier(v:StanceVariant,serial:string,tick:number){
 const x=suppressionGame(v),r=new Replay();r.unserialize(serial);const viewer=new ReplayTurnManager(x.game,r,x.f);viewer.init();
 try{while(x.game.currentTick<tick)ensure(viewer.doGameTurn(x.game.currentTick*viewer.getTurnMillis()),"independent replay refused");return {...x.snapshot(),currentHash:x.game.getHash()};}finally{viewer.dispose();x.game.dispose();}
}
export function resumeSuppression(v:StanceVariant,serial:string,saved:any,kind:"solo"|"viewer",override?:{world?:any;extension?:any}){
 const world=override&&Object.prototype.hasOwnProperty.call(override,"world")?override.world:saved.world,extension=override&&Object.prototype.hasOwnProperty.call(override,"extension")?override.extension:saved.extension;
 const x=suppressionGame(v),r=new Replay();r.unserialize(serial);r.finishedTick=saved.tick;r.actionRecords=r.actionRecords.filter(a=>a.tick<saved.tick);r.hashCheckpoints=r.hashCheckpoints.filter(a=>a.tick<=saved.tick);
 const manager=kind==="solo"?new SoloPlayTurnManager(x.game,x.local,x.q,undefined,undefined,{records:r.actionRecords,untilTick:saved.tick,actionFactory:x.f,worldState:world,extensionState:extension,restoreExtensionState:state=>restoreExtensionState(x.game,state,{strict:true})}):new ReplayTurnManager(x.game,Object.assign(r,{worldState:world,extensionState:extension}),x.f);
 manager.init();let error:string|undefined;const rows:any[]=[];try{
  try{while(x.game.currentTick<saved.tick)manager.doGameTurn(x.game.currentTick*manager.getTurnMillis());if(kind==="viewer")manager.doGameTurn(x.game.currentTick*manager.getTurnMillis());}
  catch(e){error=String(e);}
  const frontier=x.snapshot();
  if(!error&&kind==="solo"&&!manager.getErrorState())while(x.game.currentTick<260){manager.doGameTurn(x.game.currentTick*manager.getTurnMillis());rows.push(x.read());}
  return {error,frontier,rows};
 }finally{manager.dispose();x.game.dispose();}
}
export function probeUnderlyingHash(v:StanceVariant,serial:string,tick:number){
 const x=suppressionGame(v),r=new Replay();r.unserialize(serial);const viewer=new ReplayTurnManager(x.game,r,x.f);viewer.init();
 try{while(x.game.currentTick<tick)ensure(viewer.doGameTurn(x.game.currentTick*viewer.getTurnMillis()),"independent replay refused");
  const foot=x.obs.getFoot(),before=x.snapshot(),ordinaryBefore=ordinarySuppressionStanceHash(x.game,x.game.getWorld().getAllObjects().slice().sort((a,b)=>a.id-b.id));
  // Deliberately simulate only the previous codec's corrupt assignment as a
  // negative check. Never claim this setter is a normal live player action.
  foot.stance=StanceType.Prone;const corrupt=x.snapshot(),ordinaryCorrupt=ordinarySuppressionStanceHash(x.game,x.game.getWorld().getAllObjects().slice().sort((a,b)=>a.id-b.id));
  let refused:string|undefined;try{restoreWorldState(x.game,corrupt.world,{strict:true});}catch(e){refused=String(e);}
  const afterRefusal=x.snapshot();foot.stance=StanceType.None;const recovered=x.snapshot();
  return {before,corrupt,afterRefusal,recovered,ordinaryBefore,ordinaryCorrupt,refused};
 }finally{viewer.dispose();x.game.dispose();}
}
export function probeStrictDirectResolver(v:StanceVariant,serial:string,saved:any){
 const x=suppressionGame(v),r=new Replay();r.unserialize(serial);const viewer=new ReplayTurnManager(x.game,r,x.f);viewer.init();
 try{while(x.game.currentTick<saved.tick)ensure(viewer.doGameTurn(x.game.currentTick*viewer.getTurnMillis()),"independent replay refused");
  const before=x.snapshot(),actor=x.obs.getFoot();let error:string|undefined;
  try{restoreWorldState(x.game,saved.world,{strict:true,resolveObjectById:id=>id===actor.id?x.obs.actor:x.game.getWorld().getObjectById(id)});}catch(e){error=String(e);}
  return {before,after:x.snapshot(),error};
 }finally{viewer.dispose();x.game.dispose();}
}
export {key};
