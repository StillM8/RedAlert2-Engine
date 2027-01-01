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
import {AttackOrder} from "@/game/order/AttackOrder";
import {EventType} from "@/game/event/EventType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {Replay} from "@/network/gamestate/Replay";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {findOwnedTargetOrderTick,readOwnedWeaponDamageEvidence} from "./OwnedWeaponDamageEvidence";
import type {YrAreaArmorProfile} from "@/game/rules/YrOrdinaryAreaArmorPolicy";

export type ExactVeteranCase={profile?:YrAreaArmorProfile|null;npatch?:"none"|"extended-169";phobos?:"none"|"0.4.0.2";value?:number;prior?:boolean;discount?:boolean;countryDiscount?:boolean;friendly?:boolean;customXp?:boolean;trainable?:boolean};
const stock={id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge} as const;
function ensure(v:unknown,label:string):asserts v{if(!v)throw Error(label);}
export function exactVeteranInputs(c:ExactVeteranCase){
 const cfg=rules.clone().mergeWith(new IniFile(`[Indigo]
Armor=1
Firepower=1
CostInfantryMult=1
CostUnitsMult=1
[Ochre]
Armor=1
Firepower=1
CostInfantryMult=1
CostUnitsMult=${c.countryDiscount?".5":"1"}
[General]
BuildSpeed=0.015
MaximumQueuedObjects=5
VeteranRatio=3
VeteranCap=2
VeteranCombat=1.5
[DEPOT]
Sight=15
Power=200
[BuildingTypes]
1=ACADEMY
2=DISCOUNTER
[ACADEMY]
Factory=InfantryType
Barracks=yes
Strength=300
Owner=Indigo,Ochre
Sight=12
[DISCOUNTER]
Strength=300
Owner=Indigo,Ochre
FactoryPlant=yes
UnitsCostBonus=0.5
InfantryCostBonus=1
[InfantryTypes]
1=FIELDMAN
[FIELDMAN]
Strength=150
Cost=200
Owner=Indigo,Ochre
TechLevel=1
Prerequisite=ACADEMY
Speed=6
ROT=12
Sight=12
Armor=none
Organic=yes
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Trainable=${c.trainable===false?"no":"yes"}
VeteranAbilities=FIREPOWER
EliteAbilities=FIREPOWER
CanPassiveAquire=no
CanRetaliate=no
Primary=Probe
${c.customXp?"Experience.FromPassengers=yes":""}
[Probe]
Range=9
Damage=100
ROF=20
Speed=100
Projectile=Flash
Warhead=ProbeWH
[Flash]
Inviso=yes
AG=yes
[Warheads]
80=ProbeWH
[ProbeWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
AffectsOwner=yes
AffectsAllies=yes
PreventScatter=yes
[VehicleTypes]
1=WAGON
2=TESTBODY
3=LIGHT
[WAGON]
Strength=300
Cost=${c.value??(c.prior?400:600)}
Armor=steel
Owner=Indigo,Ochre
Speed=8
ROT=12
Sight=10
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
[TESTBODY]
Strength=600
Cost=600
Armor=steel
Owner=Indigo,Ochre
Speed=8
ROT=12
Sight=10
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
[LIGHT]
Strength=100
Cost=200
Armor=steel
Owner=Indigo,Ochre
Speed=8
ROT=12
Sight=10
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
 const ar=art.clone().mergeWith(new IniFile("[ACADEMY]\nFoundation=2x2\n[DISCOUNTER]\nFoundation=1x1\n[FIELDMAN]\n[WAGON]\nVoxel=yes\n[TESTBODY]\nVoxel=yes\n[LIGHT]\nVoxel=yes"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored exact rank award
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
2=Blue,ACADEMY,256,25,24,0,None,0,0,1,Guard,0,0,0,0,0
${c.discount?"3=Amber,DISCOUNTER,256,34,33,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Units]
0=${c.friendly?"Blue":"Amber"},WAGON,256,30,24,64,Guard,None,0,0,0,0,0,0
1=Amber,TESTBODY,256,30,27,64,Guard,None,0,0,0,0,0,0
${c.prior?"2=Amber,LIGHT,256,28,23,64,Guard,None,0,0,0,0,0,0":""}`);
 const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
 const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Exact rank,fixture.ini,standard,yes"),()=>cfg);
 const opts={gameSpeed:5,gameMode:1,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
  humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
 return {cfg,ar,map,terrain,modes,opts};
}
function setup(c:ExactVeteranCase,externalGame?:ReturnType<typeof GameFactory.create>){
 const {cfg,ar,map,terrain,modes,opts}=exactVeteranInputs(c);
 const game=externalGame??GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",c.npatch??"none",c.phobos??"none",undefined,c.profile===null?undefined:c.profile??stock);
 const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
 const find=(owner:any,name:string)=>owner.getOwnedObjects().find((o:any)=>o.name===name),shop=find(blue,"ACADEMY"),actor=()=>find(blue,"FIELDMAN"),
 target=find(c.friendly?blue:amber,"WAGON"),probe=find(amber,"TESTBODY"),prior=find(amber,"LIGHT");
 ensure(shop&&target&&probe,"authored combat graph missing");
 const body=(o:any)=>o?{id:o.id,owner:o.owner.name,hp:o.healthTrait.getHitPoints(),cost:o.rules.cost,rank:o.veteranLevel,spawned:o.isSpawned,destroyed:o.isDestroyed,cell:[o.tile.rx,o.tile.ry],zone:o.zone}:null;
 const view=()=>{const a=actor();return {tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),bank:[blue.credits,amber.credits],
  actor:a?{...body(a),price:a.purchaseValue,state:a.veteranTrait?.captureState()??null}:null,target:body(target),probe:body(probe),prior:body(prior)};};
 return {game,opts,blue,amber,shop,actor,target,probe,prior,view};
}
export function playExactVeteran(c:ExactVeteranCase={},externalGame?:ReturnType<typeof GameFactory.create>){
 const {game,opts,blue,shop,actor,target,probe,prior,view}=setup(c,externalGame);
 const r=new Replay();r.gameOpts=opts;r.gameTimestamp=game.startTimestamp;r.name="Authored exact rank award";
 const f=new ActionFactory(),q=new ActionQueue();new ActionFactoryReg().register(f,game,blue.name);
 const turn=new SoloPlayTurnManager(game,blue,q,undefined,new ReplayRecorder(game,r));turn.init();
 const api=new ActionsApi(game as any,f,q,blue),rows:any[]=[],births:any[]=[],damage:any[]=[],kills:any[]=[],promotions:any[]=[],fires:any[]=[];
 game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.name==="FIELDMAN")births.push({tick:game.currentTick,id:e.target.id,paid:e.paid,price:e.target.purchaseValue,hp:e.target.healthTrait.getHitPoints()});});
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===actor())fires.push({tick:game.currentTick,actor:e.gameObject.id,weapon:e.weapon.rules.name,rank:e.gameObject.veteranLevel,target:e.gameObject.attackTrait.currentTarget?.obj?.id});});
 game.events.subscribe(EventType.InflictDamage,(e:any)=>{if([target,probe,prior].includes(e.target)){const a=actor(),hit=readOwnedWeaponDamageEvidence(e,a,e.target,a.primaryWeapon,"Probe");ensure(hit,"unattributed actual shot");damage.push({tick:game.currentTick,target:e.target.id,actor:a.id,rank:a.veteranLevel,...hit});}});
 game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if([target,prior].includes(e.target)){const a=actor();kills.push({tick:game.currentTick,target:e.target.id,owner:e.target.owner.name,actor:a.id,state:a.veteranTrait?.captureState()??null});}});
 game.events.subscribe(EventType.UnitPromote,(e:any)=>{if(e.target===actor())promotions.push({tick:game.currentTick,id:e.target.id,level:e.level,state:e.target.veteranTrait.captureState()});});
 const step=()=>{ensure(turn.doGameTurn(game.currentTick*turn.getTurnMillis()),"actual turn refused");rows.push(view());};
 const advance=(n:number)=>{for(let i=0;i<n;i++)step();};
 const until=(p:()=>boolean,label:string,max=700)=>{for(let i=0;i<max&&!p();i++)step();ensure(p(),label+" "+JSON.stringify(view()));};
 const issue=(a:any,t:any,force=false)=>{
  const orderType=force?OrderType.ForceAttack:OrderType.Attack,order=new AttackOrder(game,{forceAttack:force,noIvanBomb:true}).set(a,game.createTarget(t,t.tile));
  ensure(order.isValid()&&order.isAllowed(),"ordinary attack refused "+t.name);
  const at=game.currentTick;api.orderUnits([a.id],orderType,t.id);return {at,orderType,id:t.id};
 };
 try{
  advance(10);api.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"FIELDMAN",1);
  until(()=>!!actor(),"paid infantry");const a=actor();until(()=>a.unitOrderTrait.isIdle()&&!shop.factoryTrait.deliveringUnit,"settled paid infantry");
  const bought=view();ensure(bought.actor?.hp===150&&bought.actor.price===200&&bought.bank[0]===800,"unproven paid infantry");
  const orders:any[]=[];
  if(prior){orders.push(issue(a,prior));until(()=>prior.isDestroyed,"prior actual hostile kill");api.orderUnits([a.id],OrderType.Stop);advance(3);}
  const beforeKill=view();
  orders.push(issue(a,target,c.friendly));until(()=>target.isDestroyed,"actual first hostile/force kill");
  const afterKill=view();
  api.orderUnits([a.id],OrderType.Stop);advance(3);
  orders.push(issue(a,probe));until(()=>probe.healthTrait.getHitPoints()<600,"actual subsequent damage");
  const afterProbe=view();api.orderUnits([a.id],OrderType.Stop);advance(3);const final=view();
  const wires=orders.map(order=>findOwnedTargetOrderTick(r.actionRecords,{playerId:game.getPlayerNumber(blue),minimumTick:order.at,actorId:a.id,targetId:order.id,selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order:order.orderType}));
  r.finish(game.currentTick);return {bought,beforeKill,afterKill,afterProbe,final,births,damage,kills,promotions,fires,wires,rows,serial:r.serialize()};
 }finally{turn.dispose();game.dispose();}
}
export function replayExactVeteran(c:ExactVeteranCase,serial:string,externalGame?:ReturnType<typeof GameFactory.create>){
 const {game,blue,view}=setup(c,externalGame),r=new Replay();r.unserialize(serial);
 const f=new ActionFactory();new ActionFactoryReg().register(f,game,blue.name);
 const turn=new ReplayTurnManager(game,r,f);turn.init();const rows:any[]=[];
 try{while(game.currentTick<r.finishedTick){ensure(turn.doGameTurn(game.currentTick*turn.getTurnMillis()),"viewer turn refused");rows.push(view());}
 turn.doGameTurn(game.currentTick*turn.getTurnMillis());ensure(turn.isFinished(),"viewer unfinished");return rows;}
 finally{turn.dispose();game.dispose();}
}
