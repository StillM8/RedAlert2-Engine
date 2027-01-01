import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EngineType} from "@/engine/EngineType";
import {ObjectType} from "@/engine/type/ObjectType";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {AttackOrder} from "@/game/order/AttackOrder";
import {DockOrder} from "@/game/order/DockOrder";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {FactoryType} from "@/game/rules/TechnoRules";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {Replay} from "@/network/gamestate/Replay";
import {BoxedVar} from "@/util/BoxedVar";
import type {YrAreaArmorProfile} from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {readOwnedWeaponDamageEvidence} from "./OwnedWeaponDamageEvidence";

const stock:YrAreaArmorProfile={id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge};
export type AirReturnCase={profile?:YrAreaArmorProfile|null;npatch?:NpatchEdition;phobos?:PhobosEdition;primaryFar?:boolean;homeSurvives?:boolean;explicitFar?:boolean;busy?:boolean;tie?:boolean;initialAbsent?:boolean;noAlternate?:boolean;fourDocks?:boolean;invalidNear?:boolean};
function ensure(v:unknown,label:string):asserts v {if(!v)throw Error(label);}
export function airReturnInputs(c:AirReturnCase={}){
 const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=8
PadAircraft=WING
FlightLevel=256
ReloadRate=0.02
[DEPOT]
Strength=2000
Power=200
Sight=18
[BuildingTypes]
1=FIELD
[FIELD]
Strength=400
Armor=steel
Owner=Indigo,Ochre
Sight=15
Factory=AircraftType
Helipad=yes
UnitReload=yes
NumberOfDocks=${c.fourDocks?4:1}
Powered=yes
Power=-5
[AircraftTypes]
0=WING
[WING]
Owner=Indigo,Ochre
Strength=100
Cost=400
Armor=light
TechLevel=1
Prerequisite=FIELD
Speed=12
ROT=15
Sight=15
MovementZone=Fly
SpeedType=Winged
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
Landable=yes
AirportBound=yes
Fighter=yes
Dock=FIELD
FlightLevel=256
Ammo=3
ManualReload=yes
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
Primary=FLIGHTTAP
[VAN]
Strength=500
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=16
Armor=steel
Turret=yes
Primary=DEMOLISH
CanPassiveAquire=no
CanRetaliate=no
[FLIGHTTAP]
Range=4
Damage=25
ROF=120
Speed=100
Projectile=GROUNDPROJ
Warhead=TESTWH
[DEMOLISH]
Range=12
Damage=500
ROF=600
Speed=100
Projectile=GROUNDPROJ
Warhead=TESTWH
[GROUNDPROJ]
Inviso=yes
AG=yes
ROT=4
[Warheads]
1=TESTWH
[TESTWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[Clear]
Track=100%
Wheel=100%
Foot=100%
Winged=100%`));
 const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary airfield loss
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=25025
1=37037
[Structures]
0=Blue,DEPOT,256,${c.fourDocks?"21,23":"23,23"},0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,29,25,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,FIELD,256,25,24,0,None,0,0,1,Guard,0,0,0,0,0
${c.noAlternate?"":`3=Blue,FIELD,256,${c.tie?"30,29":"23,22"},0,None,0,0,1,Guard,0,0,0,0,0
4=Blue,FIELD,256,34,29,0,None,0,0,${c.invalidNear?0:1},Guard,0,0,0,0,0`}
[Units]
0=Amber,VAN,256,27,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
${c.initialAbsent?"[Aircraft]\n0=Blue,WING,256,33,25,0,None,None,0,0,0,Guard,None,0":""}`);
 const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
 const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Authored field recovery,fixture.ini,standard,yes"),()=>cfg);
 const opts={gameSpeed:5,gameMode:1,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
 const ar=art.clone().mergeWith(new IniFile("[FIELD]\n"+(c.fourDocks?
   "Foundation=2x2\nDockingOffset0=-128,-128,0\nDockingOffset1=128,-128,0\nDockingOffset2=-128,128,0\nDockingOffset3=128,128,0":
   "Foundation=1x1\nDockingOffset0=0,0,0")+"\n[WING]\nVoxel=yes"));
 return {cfg,map,terrain,modes,opts,ar};
}
function setup(c:AirReturnCase,externalGame?:ReturnType<typeof GameFactory.create>){
 const {cfg,map,terrain,modes,opts,ar}=airReturnInputs(c);
 const game=externalGame??GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],73,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",c.npatch??"none",c.phobos??"none",undefined,c.profile===null?undefined:c.profile??stock);
 const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
 const fields=blue.getOwnedObjects().filter(o=>o.name==="FIELD") as any[];
 const [home,far,near]=fields;const enemy=amber.getOwnedObjects().find(o=>o.name==="VAN") as any;
 const target=amber.getOwnedObjects().find(o=>o.name==="DEPOT") as any;
 const actors=()=>blue.getOwnedObjects().filter(o=>o.name==="WING") as any[];
 const pad=(o:any)=>o?({id:o.id,owner:o.owner.name,hp:o.healthTrait.getHitPoints(),spawned:o.isSpawned,destroyed:o.isDestroyed,ready:o.buildStatus,powered:o.poweredTrait.isPoweredOn(),free:o.isSpawned?o.dockTrait.getAvailableDockCount():null,position:o.position.getMapPosition()?.toArray()??null}):null;
 const unit=(o:any)=>{const link=o.traits.get(DockableTrait);return {id:o.id,hp:o.healthTrait.getHitPoints(),ammo:o.ammoTrait.ammo,zone:o.zone,cell:[o.tile.rx,o.tile.ry],position:o.position.getMapPosition()?.toArray(),crashing:o.isCrashing,destroyed:o.isDestroyed,preferred:o.airportBoundTrait.preferredAirport?.id??null,dock:link.dock?.id??null,reserved:link.reservedDock?.id??null,idle:o.unitOrderTrait.isIdle(),moving:o.moveTrait.isMoving(),task:o.unitOrderTrait.getCurrentTask()?.constructor.name??null};};
 const view=()=>({tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),bank:[blue.credits,amber.credits],home:pad(home),far:pad(far),near:pad(near),actors:actors().map(unit),primary:blue.production.getPrimaryFactory(FactoryType.AircraftType)?.id??null,targetHp:target.healthTrait.getHitPoints()});
 return {game,opts,blue,amber,home,far,near,enemy,target,actors,view};
}
export function playAirReturn(c:AirReturnCase={},externalGame?:ReturnType<typeof GameFactory.create>){
 const {game,opts,blue,amber,home,far,near,enemy,target,actors,view}=setup(c,externalGame);
 const replay=new Replay();replay.gameOpts=opts;replay.gameTimestamp=game.startTimestamp;replay.name="Authored airfield loss";
 const rec=new ReplayRecorder(game,replay),f=new ActionFactory(),q=new ActionQueue(),ef=new ActionFactory(),eq=new ActionQueue();
 new ActionFactoryReg().register(f,game,blue.name);new ActionFactoryReg().register(ef,game,amber.name);
 const local=new SoloPlayTurnManager(game,blue,q,undefined,rec),remote=new SoloPlayTurnManager(game,amber,eq,undefined,rec);local.init();remote.init();
 const api=new ActionsApi(game as any,f,q,blue),opponent=new ActionsApi(game as any,ef,eq,amber);
 const rows:ReturnType<typeof view>[]=[],births:any[]=[],impacts:any[]=[];
 game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.name==="WING")births.push({tick:game.currentTick,id:e.target.id,paid:e.paid,price:e.target.purchaseValue,hp:e.target.healthTrait.getHitPoints()});});
 game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===home||e.target===target){const a=e.target===home?enemy:actors()[0],hit=readOwnedWeaponDamageEvidence(e,a,e.target,a.primaryWeapon,e.target===home?"DEMOLISH":"FLIGHTTAP");ensure(hit,"actual weapon attribution absent");impacts.push({tick:game.currentTick,actor:a.id,target:e.target.id,...hit});}});
 const step=(mgr=local)=>{ensure(mgr.doGameTurn(game.currentTick*mgr.getTurnMillis()),"actual turn refused");rows.push(view());};
 const until=(p:()=>boolean,label:string,mgr=local,max=1000)=>{for(let i=0;i<max&&!p();i++)step(mgr);ensure(p(),label+" "+JSON.stringify({row:view(),births,impacts}));};
 const settled=(a:any,p:any)=>a.zone===ZoneType.Ground&&p.dockTrait.isDocked(a)&&p.dockTrait.occupiesDockTile(a)&&a.unitOrderTrait.isIdle()&&!a.moveTrait.isMoving();
 const primary=(p:any)=>{api.orderUnits([p.id],OrderType.DeploySelected);until(()=>blue.production.getPrimaryFactory(FactoryType.AircraftType)===p,"actual primary change");};
 try{
  until(()=>[home,far,near].filter(Boolean).every(p=>p.buildStatus===BuildStatus.Ready&&(p===near&&c.invalidNear||p.poweredTrait.isPoweredOn())),"natural field readiness");
  ensure(blue.production.getPrimaryFactory(FactoryType.AircraftType)===home,"initial home not primary");
  api.queueForProduction(QueueType.Aircrafts,ObjectType.Aircraft,"WING",1);
  until(()=>!!actors()[0]&&settled(actors()[0],home),"naturally paid home aircraft");
  const a=actors()[0],bought=view();ensure(bought.bank[0]===600&&births[0]?.paid&&a.ammoTrait.ammo===3,"paid full wing absent");
  if(c.busy){primary(near);api.queueForProduction(QueueType.Aircrafts,ObjectType.Aircraft,"WING",1);until(()=>actors().length===2&&settled(actors()[1],near),"busy real alternate");}
  api.orderUnits([a.id],OrderType.Attack,target.id);
  until(()=>impacts.some(i=>i.target===target.id)&&a.zone===ZoneType.Air,"actual airborne shot and released home");
  ensure(a.airportBoundTrait.preferredAirport===home,"cached home not retained");
  const shot=view();api.orderUnits([a.id],OrderType.Move,c.tie?32:34, c.tie?29:27);step();
  if(!c.noAlternate&&!(c.busy&&!c.primaryFar))primary(c.primaryFar?far:near);
  until(()=>!a.traits.get(DockableTrait).dock&&!a.traits.get(DockableTrait).reservedDock&&a.zone===ZoneType.Air,"actual home lease released before hostile order");
  const before=view();
  if(!c.homeSurvives){
   const order=new AttackOrder(game).set(enemy,game.createTarget(home,home.tile));ensure(order.isValid()&&order.isAllowed(),"hostile home attack invalid");
   opponent.orderUnits([enemy.id],OrderType.Attack,home.id);
   until(()=>home.isDestroyed,"real hostile home destruction",remote);
   ensure(a.zone===ZoneType.Air&&!a.isDestroyed,"lost actor alongside home");
   ensure(!a.airportBoundTrait.preferredAirport,"cache not cleared after home loss");
  }
  const loss=view();
  if(c.noAlternate){
   until(()=>a.isCrashing||a.isDestroyed,"actual no alternate crash");
   const crash=view();until(()=>a.isDestroyed,"actual crash destruction");
   const destroyed=view();replay.finish(game.currentTick);
   return {bought,shot,before,loss,crash,destroyed,births,impacts,rows,serial:replay.serialize()};
  }
  if(c.explicitFar){const order=new DockOrder(game).set(a,game.createTarget(far,far.tile));ensure(order.isValid()&&order.isAllowed(),"explicit alternate dock invalid");api.orderUnits([a.id],OrderType.Dock,far.id);}
  until(()=>a.airportBoundTrait.preferredAirport&&a.airportBoundTrait.preferredAirport!==home||c.homeSurvives&&settled(a,home),"actual fallback lease");
  const assigned=view(),chosen=a.airportBoundTrait.preferredAirport;
  until(()=>settled(a,chosen),"physically landed alternate");
  const landed=view();
  until(()=>a.ammoTrait.ammo===3,"actual full rearm");
  const rearmed=view();ensure(a.healthTrait.getHitPoints()===100,"unexpected aircraft health loss");
  // A genuine second player move exercises the same paid surviving wing,
  // the new cached home and the normal landing path, with no extra charge.
  api.orderUnits([a.id],OrderType.Move,31,27);
  until(()=>a.zone===ZoneType.Air&&!a.traits.get(DockableTrait).dock&&!a.traits.get(DockableTrait).reservedDock,"second ordinary flight released lease");
  const subsequentFlight=view();
  until(()=>settled(a,chosen),"second cached home return");
  const subsequentLand=view();
  replay.finish(game.currentTick);
  return {bought,shot,before,loss,assigned,landed,rearmed,subsequentFlight,subsequentLand,births,impacts,records:replay.actionRecords.map(r=>({tick:r.tick,player:r.playerId,type:r.actionType,data:Array.from(r.data)})),rows,serial:replay.serialize()};
 }finally{local.dispose();remote.dispose();game.dispose();}
}
export function replayAirReturn(c:AirReturnCase,serial:string,externalGame?:ReturnType<typeof GameFactory.create>){
 const {game,blue,view}=setup(c,externalGame),r=new Replay();r.unserialize(serial);
 const f=new ActionFactory();new ActionFactoryReg().register(f,game,blue.name);
 const turn=new ReplayTurnManager(game,r,f);turn.init();const rows:ReturnType<typeof view>[]=[];
 try{while(game.currentTick<r.finishedTick){ensure(turn.doGameTurn(game.currentTick*turn.getTurnMillis()),"viewer turn refused");rows.push(view());}turn.doGameTurn(game.currentTick*turn.getTurnMillis());ensure(turn.isFinished(),"viewer unfinished");return rows;}finally{turn.dispose();game.dispose();}
}

export function playInitiallyUncachedAirReturn(externalGame?:ReturnType<typeof GameFactory.create>){
 const {game,opts,blue,home,near,actors,view}=setup({initialAbsent:true},externalGame),a=actors()[0];
 const replay=new Replay();replay.gameOpts=opts;replay.gameTimestamp=game.startTimestamp;replay.name="Authored initially unassigned aircraft";
 const f=new ActionFactory(),q=new ActionQueue(),rec=new ReplayRecorder(game,replay);
 new ActionFactoryReg().register(f,game,blue.name);const turn=new SoloPlayTurnManager(game,blue,q,undefined,rec);turn.init();
 const api=new ActionsApi(game as any,f,q,blue),rows:ReturnType<typeof view>[]=[];
 const step=()=>{ensure(turn.doGameTurn(game.currentTick*turn.getTurnMillis()),"actual turn refused");rows.push(view());};
 const until=(p:()=>boolean,label:string,max=1000)=>{for(let i=0;i<max&&!p();i++)step();ensure(p(),label+" "+JSON.stringify(view()));};
 try{
  const spawned=view();ensure(a&&!a.airportBoundTrait.preferredAirport,"map preplaced aircraft must have no initial cache");
  api.orderUnits([near.id],OrderType.DeploySelected);until(()=>blue.production.getPrimaryFactory(FactoryType.AircraftType)===near,"actual selected near primary");
  ensure(!a.airportBoundTrait.preferredAirport,"initial absent cache lost before flight");
  api.orderUnits([a.id],OrderType.Move,34,27);until(()=>a.zone===ZoneType.Air&&!a.airportBoundTrait.preferredAirport,"actual unbound flight");
  const flight=view();until(()=>!!a.airportBoundTrait.preferredAirport,"actual unbound assignment");const assigned=view();
  until(()=>a.zone===ZoneType.Ground&&a.airportBoundTrait.preferredAirport.dockTrait.isDocked(a)&&a.unitOrderTrait.isIdle(),"actual unbound landing");
  const landed=view();replay.finish(game.currentTick);
  return {spawned,flight,assigned,landed,rows,serial:replay.serialize()};
 }finally{turn.dispose();game.dispose();}
}
