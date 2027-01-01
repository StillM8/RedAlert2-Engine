import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EngineType} from "@/engine/EngineType";
import {TerrainType} from "@/engine/type/TerrainType";
import {ObjectType} from "@/engine/type/ObjectType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionType} from "@/game/action/ActionType";
import {ActionsApi} from "@/game/api/ActionsApi";
import {OrderType} from "@/game/order/OrderType";
import {CaptureOrder} from "@/game/order/CaptureOrder";
import {EventType} from "@/game/event/EventType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {Replay} from "@/network/gamestate/Replay";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {findOwnedTargetOrderTick} from "./OwnedWeaponDamageEvidence";
import type {YrAreaArmorProfile} from "@/game/rules/YrOrdinaryAreaArmorPolicy";

export type TechHealCase={profile?:YrAreaArmorProfile|null;npatch?:"none"|"extended-169";phobos?:"none"|"0.4.0.2";grant?:number;frames?:string;amount?:string;organic?:boolean;personal?:boolean;multi?:boolean;initialOwned?:boolean;leaveNeutral?:boolean;damage?:number;loss?:"destroy"|"transfer"};
const stock={id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge} as const;
function ensure(v:unknown,label:string):asserts v{if(!v)throw Error(label);}
export function techHealInputs(c:TechHealCase){
 const cfg=rules.clone().mergeWith(new IniFile(`[Indigo]
Armor=1
Firepower=1
[Ochre]
Armor=1
Firepower=1
[General]
BuildSpeed=0.015
MaximumQueuedObjects=5
EngineerAlwaysCaptureTech=yes
SelfHealUnitFrames=${c.frames??"7"}
SelfHealUnitAmount=${c.amount??"7"}
SelfHealInfantryFrames=7
SelfHealInfantryAmount=5
RepairRate=0.1
[DEPOT]
Sight=15
Power=200
[BuildingTypes]
1=WORKSHOP
2=SHOP
[WORKSHOP]
Strength=200
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Capturable=yes
NeedsEngineer=yes
Returnable=yes
Power=0
UnitsGainSelfHeal=${c.grant??1}
[SHOP]
Factory=UnitType
WeaponsFactory=yes
Strength=300
Owner=Indigo,Ochre
Sight=12
[InfantryTypes]
1=ENGINEER
2=RIDER
[ENGINEER]
Strength=100
Owner=Indigo,Ochre
Engineer=yes
Selectable=yes
Speed=6
Sight=12
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[RIDER]
Strength=200
Owner=Indigo,Ochre
Speed=6
Sight=8
Organic=yes
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[VehicleTypes]
1=TREAD
2=HOSTILE
[TREAD]
Strength=200
Cost=400
Owner=Indigo,Ochre
TechLevel=1
Prerequisite=SHOP
Speed=8
ROT=12
Sight=12
Armor=steel
Organic=${c.organic?"yes":"no"}
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
SelfHealing=${c.personal?"yes":"no"}
[VAN]
Strength=3000
Armor=steel
Sight=15
ROT=15
Primary=Probe
CanPassiveAquire=no
CanRetaliate=no
[Probe]
Range=12
Damage=${c.damage??60}
ROF=600
Projectile=Flash
Warhead=ProbeWH
FireOnce=yes
[Flash]
Inviso=yes
AG=yes
[Warheads]
80=ProbeWH
[ProbeWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=yes
AffectsAllies=yes
PreventScatter=yes
[HOSTILE]
Strength=3000
Armor=steel
Sight=15
ROT=15
Speed=6
Owner=Indigo,Ochre
Primary=DestroyProbe
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[DestroyProbe]
Range=12
Damage=300
ROF=600
Projectile=Flash
Warhead=ProbeWH
FireOnce=yes
[AircraftTypes]
0=FLYER
[FLYER]
Strength=200
Owner=Indigo,Ochre
Cost=500
Speed=16
ROT=15
Sight=12
Landable=yes
AirportBound=no
MovementZone=Fly
SpeedType=Winged
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
SelfHealing=no
[Clear]
Foot=100%
Track=100%
Wheel=100%
Winged=100%`));
 const ar=art.clone().mergeWith(new IniFile("[WORKSHOP]\nFoundation=1x1\n[SHOP]\nFoundation=3x2\n[ENGINEER]\n[RIDER]\n[TREAD]\nVoxel=yes\n[HOSTILE]\nVoxel=yes\n[FLYER]\nVoxel=yes"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored captured workshop ground grant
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
0=Blue,DEPOT,256,23,23,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,35,0,None,0,0,1,Guard,0,0,0,0,0
2=${c.initialOwned?"Blue":"Civilian"},WORKSHOP,256,24,21,0,None,0,0,1,Guard,0,0,0,0,0
3=Blue,SHOP,256,28,24,0,None,0,0,1,Guard,0,0,0,0,0
${c.multi?"4=Blue,WORKSHOP,256,25,22,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Infantry]
0=Blue,ENGINEER,256,23,21,1,Guard,0,None,0,0,0,0,0
1=Amber,ENGINEER,256,26,21,1,Guard,0,None,0,0,0,0,0
2=Blue,RIDER,128,26,25,1,Guard,0,None,0,0,0,0,0
[Units]
0=Blue,VAN,256,27,23,64,Guard,None,0,0,0,0,0,0
1=Amber,HOSTILE,256,29,21,64,Guard,None,0,0,0,0,0,0
2=Amber,TREAD,128,30,22,64,Guard,None,0,0,0,0,0,0
[Aircraft]
0=Blue,FLYER,128,25,25,0,None,None,0,0,0,Guard,None,0`);
 const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
 const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Tech recovery,fixture.ini,standard,yes"),()=>cfg);
 const opts={gameSpeed:5,gameMode:1,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
  humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
 return {cfg,ar,map,terrain,modes,opts};
}
function setup(c:TechHealCase,externalGame?:ReturnType<typeof GameFactory.create>){
 const {cfg,ar,map,terrain,modes,opts}=techHealInputs(c);
 const game=externalGame??GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",c.npatch??"none",c.phobos??"none",undefined,c.profile===null?undefined:c.profile??stock);
 const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
 const find=(p:any,n:string)=>p.getOwnedObjects().find((o:any)=>o.name===n);
 const provider=game.world.getAllObjects().find(o=>o.name==="WORKSHOP"&&o.tile.rx===24) as any;
 const shop=find(blue,"SHOP"),donor=find(blue,"VAN"),engineer=find(blue,"ENGINEER"),enemyEngineer=find(amber,"ENGINEER"),enemyShooter=find(amber,"HOSTILE"),foreign=find(amber,"TREAD"),infantry=find(blue,"RIDER"),aircraft=find(blue,"FLYER"),paid=()=>find(blue,"TREAD");
 ensure(provider&&shop&&donor&&engineer&&enemyEngineer&&enemyShooter&&foreign&&infantry&&aircraft,"authored tech graph missing");
 const view=()=>{const t=paid();return {tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),bank:[blue.credits,amber.credits],
  tank:t?{id:t.id,hp:t.healthTrait.getHitPoints(),owner:t.owner.name,price:t.purchaseValue,cell:[t.tile.rx,t.tile.ry],zone:t.zone,spawned:t.isSpawned}:null,
  foreign:{id:foreign.id,hp:foreign.healthTrait.getHitPoints(),owner:foreign.owner.name},infantry:infantry.healthTrait.getHitPoints(),
  aircraft:aircraft.healthTrait.getHitPoints(),provider:{id:provider.id,owner:provider.owner.name,spawned:provider.isSpawned,destroyed:provider.isDestroyed,hp:provider.healthTrait.getHitPoints(),
  origin:provider.initialReturnOwnerIndex,country:provider.initialFactoryOwnerId,ready:provider.buildStatus},
  engineers:[engineer.isSpawned,enemyEngineer.isSpawned]};};
 return {game,opts,blue,amber,provider,shop,donor,engineer,enemyEngineer,enemyShooter,foreign,infantry,aircraft,paid,view};
}
export function playTechGroundHeal(c:TechHealCase={},externalGame?:ReturnType<typeof GameFactory.create>){
 const {game,opts,blue,amber,provider,shop,donor,engineer,enemyEngineer,enemyShooter,paid,view}=setup(c,externalGame);
 const r=new Replay();r.gameOpts=opts;r.gameTimestamp=game.startTimestamp;r.name="Authored captured workshop ground grant";
 const f=new ActionFactory(),q=new ActionQueue(),ef=new ActionFactory(),eq=new ActionQueue(),record=new ReplayRecorder(game,r);
 new ActionFactoryReg().register(f,game,blue.name);new ActionFactoryReg().register(ef,game,amber.name);
 const local=new SoloPlayTurnManager(game,blue,q,undefined,record),remote=new SoloPlayTurnManager(game,amber,eq,undefined,record);
 local.init();remote.init();
 const api=new ActionsApi(game as any,f,q,blue),enemyApi=new ActionsApi(game as any,ef,eq,amber);
 const rows:any[]=[],births:any[]=[],hits:any[]=[],captures:any[]=[],losses:any[]=[],heals:any[]=[];
 game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.name==="TREAD"&&e.target.owner===blue)births.push({tick:game.currentTick,id:e.target.id,hp:e.target.healthTrait.getHitPoints(),paid:e.paid,price:e.target.purchaseValue});});
 game.events.subscribe(EventType.InflictDamage,(e:any)=>{
  if(e.target===paid()||e.target===provider){
   ensure(e.attacker?.obj===(e.target===paid()?donor:enemyShooter),"wrong actual damage source");
   hits.push({tick:game.currentTick,target:e.target.id,source:e.attacker.obj.id,amount:e.damageHitPoints,hp:e.target.healthTrait.getHitPoints()});
  }
 });
 game.events.subscribe(EventType.BuildingCapture,(e:any)=>{if(e.target===provider)captures.push({tick:game.currentTick,old:e.oldOwner?.name,owner:provider.owner.name,id:provider.id});});
 game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===provider)losses.push({tick:game.currentTick,id:provider.id});});
 let manager=local;
 const step=()=>{ensure(manager.doGameTurn(game.currentTick*manager.getTurnMillis()),"actual turn refused");rows.push(view());};
 const advance=(n:number)=>{for(let i=0;i<n;i++)step();};
 const until=(p:()=>boolean,label:string,max=800)=>{for(let i=0;i<max&&!p();i++)step();ensure(p(),label+" "+JSON.stringify(view()));};
 try{
  advance(10);api.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"TREAD",1);
  until(()=>!!paid(),"paid tank");const unit=paid();
  until(()=>unit.unitOrderTrait.isIdle()&&!shop.factoryTrait.deliveringUnit,"settled paid tank");
  const bought=view();ensure(bought.tank?.hp===200&&bought.tank.price===400&&bought.bank[0]===600,"unproven paid tank");
  api.orderUnits([donor.id],OrderType.ForceAttack,unit.id);
  until(()=>unit.healthTrait.getHitPoints()<=200-(c.damage??60),"attributed damage");
  api.orderUnits([donor.id],OrderType.Stop);advance(2);const injured=view();
  advance(22);const beforeCapture=view();
  let captureWire:number|undefined;
  if(!c.leaveNeutral&&!c.initialOwned){
   const order=new CaptureOrder(game).set(engineer,game.createTarget(provider,provider.tile));
   ensure(order.isValid()&&order.isAllowed(),"normal engineer capture refused");
   const at=game.currentTick;api.orderUnits([engineer.id],OrderType.Capture,provider.id);
   until(()=>provider.owner===blue&&!engineer.isSpawned&&captures.length===1,"actual neutral capture");
   captureWire=findOwnedTargetOrderTick(r.actionRecords,{playerId:game.getPlayerNumber(blue),minimumTick:at,actorId:engineer.id,targetId:provider.id,selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order:OrderType.Capture});
  }
  const afterCapture=view();
  // The wounded paid chassis remains away from the provider during actual
  // global pulses. Real normal Move further demonstrates non-local service.
  api.orderUnits([unit.id],OrderType.Move,34,29);
  advance(24);const during=view();
  if(!c.leaveNeutral){
   manager=remote;
   if(c.loss==="transfer"){
    const order=new CaptureOrder(game).set(enemyEngineer,game.createTarget(provider,provider.tile));
    ensure(order.isValid()&&order.isAllowed(),"enemy capture refused");
    enemyApi.orderUnits([enemyEngineer.id],OrderType.Capture,provider.id);
    until(()=>provider.owner===amber&&!enemyEngineer.isSpawned,"actual enemy capture");
   }else{
    enemyApi.orderUnits([enemyShooter.id],OrderType.Attack,provider.id);
    until(()=>provider.isDestroyed&&losses.length===1,"actual hostile destruction");
   }
  }
  const loss=view();advance(28);const final=view();r.finish(game.currentTick);
  for(let i=1;i<rows.length;i++)if(rows[i].tank&&rows[i-1].tank&&rows[i].tank.hp>rows[i-1].tank.hp)
    heals.push({tick:rows[i].tick,hp:rows[i].tank.hp,from:rows[i-1].tank.hp,bank:rows[i].bank,provider:rows[i].provider.owner,providerAlive:!rows[i].provider.destroyed});
  return {bought,injured,beforeCapture,afterCapture,during,loss,final,captureWire,births,hits,captures,losses,heals,rows,serial:r.serialize()};
 }finally{local.dispose();remote.dispose();game.dispose();}
}
export function replayTechGroundHeal(c:TechHealCase,serial:string,externalGame?:ReturnType<typeof GameFactory.create>){
 const {game,blue,view}=setup(c,externalGame),r=new Replay();r.unserialize(serial);
 const f=new ActionFactory();new ActionFactoryReg().register(f,game,blue.name);
 const turn=new ReplayTurnManager(game,r,f);turn.init();const rows:any[]=[];
 try{while(game.currentTick<r.finishedTick){ensure(turn.doGameTurn(game.currentTick*turn.getTurnMillis()),"viewer turn refused");rows.push(view());}
 turn.doGameTurn(game.currentTick*turn.getTurnMillis());ensure(turn.isFinished(),"viewer did not finish");return rows;}
 finally{turn.dispose();game.dispose();}
}
