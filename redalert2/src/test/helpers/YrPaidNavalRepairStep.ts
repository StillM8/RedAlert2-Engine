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
import {DockOrder} from "@/game/order/DockOrder";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {EventType} from "@/game/event/EventType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {Replay} from "@/network/gamestate/Replay";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {findOwnedTargetOrderTick} from "./OwnedWeaponDamageEvidence";
import type {YrAreaArmorProfile} from "@/game/rules/YrOrdinaryAreaArmorPolicy";

export type RepairCase={profile?:YrAreaArmorProfile|null;damage?:number;cost?:number;bank?:number;percent?:string;npatch?:"none"|"extended-169";phobos?:"none"|"0.4.0.2";organic?:boolean;discount?:boolean};
const stock={id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge} as const;
function ensure(v:unknown,label:string):asserts v{if(!v)throw Error(label);}
export function paidNavalRepairInputs(c:RepairCase) {
 const cfg=rules.clone().mergeWith(new IniFile(`[Indigo]
Armor=1
Firepower=1
[Ochre]
Armor=1
Firepower=1
[General]
BuildSpeed=0.015
MaximumQueuedObjects=5
RepairPercent=${c.percent??"20%"}
RepairStep=8
URepairRate=0.02
[DEPOT]
Sight=15
Power=200
${c.discount?"FactoryPlant=yes\nUnitsCostBonus=0.5":""}
[BuildingTypes]
1=SLIP
2=SERVICE
[SLIP]
Strength=300
Owner=Indigo,Ochre
Sight=12
Factory=UnitType
Naval=yes
WaterBound=yes
[SERVICE]
Strength=400
Owner=Indigo,Ochre
Sight=15
UnitRepair=yes
NumberOfDocks=1
Naval=yes
WaterBound=yes
[VehicleTypes]
1=CUTTER
[CUTTER]
Strength=600
Cost=${c.cost??1000}
Armor=steel
Owner=Indigo,Ochre
TechLevel=1
Prerequisite=SLIP
Sight=12
Speed=8
ROT=12
Dock=SERVICE
Organic=${c.organic?"yes":"no"}
Naval=yes
MovementZone=Water
SpeedType=Float
Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}
CanPassiveAquire=no
CanRetaliate=no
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
Damage=${c.damage??48}
ROF=300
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
[Clear]
Float=0%
Track=100%
[Water]
Float=100%
Track=0%`));
 const ar=art.clone().mergeWith(new IniFile("[SLIP]\nFoundation=2x2\n[SERVICE]\nFoundation=1x1\nDockingOffset0=-256,0,0\n[CUTTER]\nVoxel=yes"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored paid surface cutter service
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
0=Blue,SERVICE,256,28,24,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,35,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,DEPOT,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0
3=Blue,SLIP,256,23,20,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,24,19,64,Guard,None,0,0,0,0,0,0`);
 for(const t of map.tiles)if(t&&t.rx>=20&&t.rx<=31&&t.ry>=20&&t.ry<=24)t.tileNum=1;
 map.maxTileNum=1;
 const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
 const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Naval repair,fixture.ini,standard,yes"),()=>cfg);
 const price=(c.cost??1000)*(c.discount?0.5:1);
 const opts={gameSpeed:5,gameMode:1,credits:price+(c.bank??1000),unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
 return {map,terrain,cfg,ar,modes,opts,price};
}
function setup(c:RepairCase,externalGame?:ReturnType<typeof GameFactory.create>) {
 const {map,terrain,cfg,ar,modes,opts,price}=paidNavalRepairInputs(c);
 const game=externalGame??GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",c.npatch??"none",c.phobos??"none",undefined,c.profile===null?undefined:c.profile??stock);
 const blue=game.getPlayerByName("Blue");game.init(blue);game.start();
 const find=(n:string)=>blue.getOwnedObjects().find(o=>o.name===n) as any;
 const yard=find("SLIP"),depot=find("SERVICE"),donor=find("VAN"),getShip=()=>find("CUTTER");
 ensure(yard&&depot&&donor,"authored graph missing");
 const view=()=>{const ship=getShip(),link=ship?.traits.get(DockableTrait);
 return {tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),bank:blue.credits,ship:ship?{id:ship.id,price:ship.purchaseValue,hp:ship.healthTrait.getHitPoints(),cell:[ship.tile.rx,ship.tile.ry],zone:ship.zone,spawned:ship.isSpawned,dock:link?.dock?.id??null,reserved:link?.reservedDock?.id??null,occupied:depot.dockTrait.occupiesDockTile(ship),task:ship.unitOrderTrait.getCurrentTask()?.constructor.name??null}:null,
 yard:yard.id,depot:depot.id,berth:[depot.dockTrait.getDockTile(0).rx,depot.dockTrait.getDockTile(0).ry],lease:depot.dockTrait.captureState()};};
 return {game,opts,blue,yard,depot,donor,getShip,view,price};
}
export function playPaidNavalRepair(c:RepairCase={},externalGame?:ReturnType<typeof GameFactory.create>){
 const {game,opts,blue,yard,depot,donor,getShip,view,price}=setup(c,externalGame);
 const f=new ActionFactory();new ActionFactoryReg().register(f,game,blue.name);
 const q=new ActionQueue(),r=new Replay();r.gameOpts=opts;r.name="Authored paid surface cutter repair";r.gameTimestamp=game.startTimestamp;
 const turn=new SoloPlayTurnManager(game,blue,q,undefined,new ReplayRecorder(game,r));turn.init();
 const api=new ActionsApi(game as any,f,q,blue),rows:any[]=[],births:any[]=[],hits:any[]=[],fires:any[]=[];
 game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.name==="CUTTER")births.push({tick:game.currentTick,id:e.target.id,price:e.target.purchaseValue,paid:e.paid,hp:e.target.healthTrait.getHitPoints(),cell:[e.target.tile.rx,e.target.tile.ry]});});
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===donor)fires.push({tick:game.currentTick,target:donor.attackTrait.currentTarget?.obj?.id,weapon:e.weapon.rules.name});});
 game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===getShip())hits.push({tick:game.currentTick,target:e.target.id,source:e.attacker?.obj?.id,amount:e.damageHitPoints,hp:e.target.healthTrait.getHitPoints()});});
 const step=()=>{ensure(turn.doGameTurn(game.currentTick*turn.getTurnMillis()),"actual turn refused");rows.push(view());};
 const until=(p:()=>boolean,label:string,max=700)=>{for(let i=0;i<max&&!p();i++)step();ensure(p(),label+" "+JSON.stringify(view()));};
 try{
  for(let i=0;i<10;i++)step();
  api.queueForProduction(QueueType.Ships,ObjectType.Vehicle,"CUTTER",1);
  until(()=>!!getShip(),"paid hull");const ship=getShip();
  until(()=>ship.unitOrderTrait.isIdle()&&!yard.factoryTrait.deliveringUnit,"settled hull");
  const paid=view();ensure(paid.ship?.hp===600&&paid.ship.price===price&&paid.bank===(c.bank??1000),"uncertain paid hull");
  api.orderUnits([donor.id],OrderType.ForceAttack,ship.id);
  until(()=>ship.healthTrait.getHitPoints()===600-(c.damage??48),"actual damage");
  api.orderUnits([donor.id],OrderType.Stop);step();step();
  const injured=view(),order=new DockOrder(game).set(ship,game.createTarget(depot,depot.tile));
  ensure(order.isValid()&&order.isAllowed(),"normal dock refused");const at=game.currentTick;
  api.orderUnits([ship.id],OrderType.Dock,depot.id);
  until(()=>depot.dockTrait.isDocked(ship),"actual service berth");const docked=view();
  for(let i=0;i<260;i++)step();
  const wire=findOwnedTargetOrderTick(r.actionRecords,{playerId:game.getPlayerNumber(blue),minimumTick:at,actorId:ship.id,targetId:depot.id,selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order:OrderType.Dock});
  const pulses=rows.filter((p,i)=>i>0&&p.ship&&rows[i-1].ship&&p.ship.hp>rows[i-1].ship.hp).map(p=>({tick:p.tick,hp:p.ship.hp,bank:p.bank,dock:p.ship.dock,occupied:p.ship.occupied}));
  const final=view();r.finish(game.currentTick);
  return {paid,injured,docked,wire,births,hits,fires,pulses,final,rows,serial:r.serialize()};
 }finally{turn.dispose();game.dispose();}
}
export function replayPaidNavalRepair(c:RepairCase,serial:string,externalGame?:ReturnType<typeof GameFactory.create>){
 const {game,blue,view}=setup(c,externalGame),r=new Replay();r.unserialize(serial);
 const f=new ActionFactory();new ActionFactoryReg().register(f,game,blue.name);
 const turn=new ReplayTurnManager(game,r,f);turn.init();const rows:any[]=[];
 try{while(game.currentTick<r.finishedTick){ensure(turn.doGameTurn(game.currentTick*turn.getTurnMillis()),"viewer turn refused");rows.push(view());}turn.doGameTurn(game.currentTick*turn.getTurnMillis());ensure(turn.isFinished(),"viewer did not finish");return rows;}
 finally{turn.dispose();game.dispose();}
}
