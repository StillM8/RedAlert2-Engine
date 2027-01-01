import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EngineType} from "@/engine/EngineType";
import {ObjectType} from "@/engine/type/ObjectType";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {FactoryType} from "@/game/rules/TechnoRules";
import {EventType} from "@/game/event/EventType";
import {AttackOrder} from "@/game/order/AttackOrder";
import {OrderType} from "@/game/order/OrderType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {Replay} from "@/network/gamestate/Replay";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {readOwnedWeaponDamageEvidence} from "./OwnedWeaponDamageEvidence";
import type {YrAreaArmorProfile} from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";
const stock:YrAreaArmorProfile={id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge};
export type LowPowerCase={power?:number;drain?:number;kind?:"infantry"|"structure"|"dynamic";profile?:YrAreaArmorProfile|null;npatch?:NpatchEdition;phobos?:PhobosEdition;
 penalty?:number;min?:number;max?:number|string;underfunded?:boolean;authored?:boolean;discount?:boolean;multi?:boolean;discountCountry?:boolean;factoryPowered?:boolean};
function ensure(v:unknown,label:string):asserts v{if(!v)throw Error(label);}
export function lowPowerInputs(c:LowPowerCase={}){
 const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.5
MaximumQueuedObjects=5
LowPowerPenaltyModifier=${c.penalty??1}
MinLowPowerProductionSpeed=${c.min??0.5}
MaxLowPowerProductionSpeed=${c.max??0.9}
MultipleFactory=1
[Indigo]
CostInfantryMult=${c.discountCountry?0.5:1}
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=15
Power=0
Strength=1000
[BuildingTypes]
1=BARRACK
2=GEN
3=LOAD
4=AUX
5=PLANT
6=DISCOUNTER
[BARRACK]
Factory=InfantryType
Owner=Indigo,Ochre
Strength=300
Armor=steel
Power=0
Powered=${c.factoryPowered?"yes":"no"}
Sight=12
BaseNormal=yes
[GEN]
Strength=100
Power=${c.power??75}
Owner=Indigo,Ochre
Armor=steel
BaseNormal=yes
[LOAD]
Strength=100
Power=-${c.drain??100}
Owner=Indigo,Ochre
Armor=steel
BaseNormal=yes
[AUX]
Strength=100
Power=25
Owner=Indigo,Ochre
Armor=steel
BaseNormal=yes
[PLANT]
BuildCat=Power
Strength=200
Cost=400
Owner=Indigo,Ochre
Armor=steel
TechLevel=1
Prerequisite=DEPOT
Adjacent=5
BaseNormal=yes
Power=25
Sight=8
[DISCOUNTER]
Strength=100
Owner=Indigo,Ochre
Power=0
FactoryPlant=yes
InfantryCostBonus=0.5
[InfantryTypes]
1=WORKER
[WORKER]
Strength=100
Cost=600
Speed=6
Sight=8
Owner=Indigo,Ochre
TechLevel=1
Prerequisite=BARRACK
Armor=none
BuildTimeMultiplier=1
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
${c.authored?"BuildTime.LowPowerPenalty=0.75":""}
[VAN]
Strength=200
Armor=steel
ROT=15
Turret=yes
Sight=15
Primary=Probe
CanPassiveAquire=no
CanRetaliate=no
[Probe]
Range=10
Damage=150
ROF=600
Speed=100
Projectile=TestInstant
Warhead=TESTWH
FireOnce=yes
[TestInstant]
Inviso=yes
AG=yes
[Warheads]
1=TESTWH
[TESTWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[Clear]
Foot=100%
Track=100%
Wheel=100%
Buildable=yes`));
 const ar=art.clone().mergeWith(new IniFile("[BARRACK]\nFoundation=1x1\n[GEN]\nFoundation=1x1\n[LOAD]\nFoundation=1x1\n[AUX]\nFoundation=1x1\n[PLANT]\nFoundation=1x1\n[DISCOUNTER]\nFoundation=1x1\n[WORKER]"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary low power production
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
0=Blue,DEPOT,256,22,23,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,32,29,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,BARRACK,256,24,23,0,None,0,0,1,Guard,0,0,0,0,0
3=Blue,GEN,256,21,22,0,None,0,0,1,Guard,0,0,0,0,0
4=Blue,LOAD,256,23,25,0,None,0,0,1,Guard,0,0,0,0,0
${c.kind==="dynamic"?"5=Blue,AUX,256,25,24,0,None,0,0,1,Guard,0,0,0,0,0":""}
${c.multi?"6=Blue,BARRACK,256,25,22,0,None,0,0,1,Guard,0,0,0,0,0":""}
${c.discount?"7=Blue,DISCOUNTER,256,20,23,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Units]
0=Amber,VAN,256,27,24,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0`);
 const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
 const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Authored low power,fixture.ini,standard,yes"),()=>cfg);
 const opts={gameSpeed:5,gameMode:1,credits:c.underfunded?300:2000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
 return {cfg,ar,map,terrain,modes,opts};
}
function setup(c:LowPowerCase,externalGame?:ReturnType<typeof GameFactory.create>){
 const {cfg,ar,map,terrain,modes,opts}=lowPowerInputs(c);
 const game=externalGame??GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],73,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",c.npatch??"none",c.phobos??"none",undefined,c.profile===null?undefined:c.profile??stock);
 const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
 const find=(player:any,name:string)=>player.getOwnedObjects().find((x:any)=>x.name===name);
 const yard=find(blue,"DEPOT"),barracks=find(blue,"BARRACK"),aux=find(blue,"AUX"),enemy=find(amber,"VAN");
 const iq=blue.production.getQueue(QueueType.Infantry),sq=blue.production.getQueue(QueueType.Structures);
 const obj=(o:any)=>o?{id:o.id,owner:o.owner.name,hp:o.healthTrait.getHitPoints(),cost:o.purchaseValue,cell:[o.tile.rx,o.tile.ry],spawned:o.isSpawned,destroyed:o.isDestroyed,ready:o.buildStatus??null,idle:o.unitOrderTrait.isIdle()}:null;
 const state=(q:any)=>({status:q.status,size:q.currentSize,item:q.getFirst()?{name:q.getFirst().rules.name,cost:q.getFirst().creditsEach,spent:q.getFirst().creditsSpent,remainder:q.getFirst().creditsSpentLeftover,progress:q.getFirst().progress}:null});
 const view=()=>({tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),bank:[blue.credits,amber.credits],
  power:blue.powerTrait.power,drain:blue.powerTrait.drain,low:blue.powerTrait.isLowPower(),modifier:blue.production.buildSpeedModifier,
  iq:state(iq),sq:state(sq),yard:obj(yard),barracks:obj(barracks),aux:obj(aux),plant:obj(find(blue,"PLANT")),worker:obj(find(blue,"WORKER"))});
 return {game,opts,blue,amber,yard,barracks,aux,enemy,iq,sq,find,view};
}
export function playLowPower(c:LowPowerCase={},externalGame?:ReturnType<typeof GameFactory.create>){
 const {game,opts,blue,amber,yard,barracks,aux,enemy,iq,sq,find,view}=setup(c,externalGame);
 const replay=new Replay();replay.gameOpts=opts;replay.gameTimestamp=game.startTimestamp;replay.name="Authored low power production";
 const rec=new ReplayRecorder(game,replay),f=new ActionFactory(),q=new ActionQueue(),ef=new ActionFactory(),eq=new ActionQueue();
 new ActionFactoryReg().register(f,game,blue.name);new ActionFactoryReg().register(ef,game,amber.name);
 const turn=new SoloPlayTurnManager(game,blue,q,undefined,rec),remote=new SoloPlayTurnManager(game,amber,eq,undefined,rec);turn.init();remote.init();
 const api=new ActionsApi(game as any,f,q,blue),enemyApi=new ActionsApi(game as any,ef,eq,amber),rows:ReturnType<typeof view>[]=[],births:any[]=[],hits:any[]=[],powers:any[]=[];
 game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.owner===blue&&e.target.name==="WORKER")births.push({tick:game.currentTick,id:e.target.id,paid:e.paid,cost:e.target.purchaseValue,hp:e.target.healthTrait.getHitPoints()});});
 game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(aux&&e.target===aux){const hit=readOwnedWeaponDamageEvidence(e,enemy,aux,enemy.primaryWeapon,"Probe");ensure(hit,"unattributed actual hostile generator shot");hits.push({tick:game.currentTick,actor:enemy.id,target:aux.id,...hit});}});
 game.events.subscribe(EventType.PowerChange,(e:any)=>{if(e.target===blue)powers.push({tick:game.currentTick,power:e.power,drain:e.drain});});
 const step=(mgr=turn)=>{ensure(mgr.doGameTurn(game.currentTick*mgr.getTurnMillis()),"actual turn refused");rows.push(view());};
 const until=(p:()=>boolean,label:string,mgr=turn,max=1300)=>{for(let i=0;i<max&&!p();i++)step(mgr);ensure(p(),label+" "+JSON.stringify({state:view(),births,hits,powers}));};
 const placePlant=()=>{
  until(()=>sq.status===QueueStatus.Ready,"normal paid structure ready");
  const paid=view(),tile=game.map.tiles.getByMapCoords(23,22)!;
  ensure(game.getConstructionWorker(blue).canPlaceAt("PLANT",tile,{normalizedTile:true,paidPlacement:true}),"ordinary paid legal placement unavailable");
  api.placeBuilding("PLANT",23,22);step();
  until(()=>find(blue,"PLANT")?.buildStatus===BuildStatus.Ready,"normal paid plant ready");
  const placed=view();ensure(placed.plant?.cost===400&&placed.plant.hp===200&&placed.plant.spawned&&sq.currentSize===0,"normal placed paid output absent");
  return {paid,placed};
 };
 try{
  until(()=>[...blue.buildings].every((b:any)=>b.buildStatus===BuildStatus.Ready),"natural preplaced readiness");
  ensure(blue.production.getPrimaryFactory(FactoryType.BuildingType)===yard&&blue.production.getPrimaryFactory(FactoryType.InfantryType)===barracks,"initial ordinary factory identities");
  const start=view();ensure(start.power===(c.power??75)+(c.kind==="dynamic"?25:0)&&start.drain===(c.drain??100)&&start.bank[0]===(c.underfunded?300:2000),"ordinary natural power ledger mismatch");
  const begin=game.currentTick;
  let paid:any,placed:any,beforeLoss:any,loss:any,beforePlant:any,restored:any,ready:any,firstProgress:any;
  if(c.kind==="structure"){
   api.queueForProduction(QueueType.Structures,ObjectType.Building,"PLANT",1);step();
   const result=placePlant();paid=result.paid;placed=result.placed;ready=paid;
  }else{
   api.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"WORKER",1);step();
   ensure(iq.currentSize===1,"normal first infantry queue refused");
   firstProgress=view();
   if(c.underfunded){
    const ticket=iq.getFirst();until(()=>blue.credits===0,"real insufficient funds");
    const exhausted=view();ensure(exhausted.iq.item?.spent===300&&iq.getFirst()===ticket,"real half-paid unaffordable ticket");
    for(let i=0;i<30;i++)step();
    const stalled=view();ensure(stalled.iq.item?.spent===300&&iq.getFirst()===ticket,"real no-income queue stall");
    api.unqueueFromProduction(QueueType.Infantry,ObjectType.Infantry,"WORKER",1);step();
    const final=view();ensure(final.bank[0]===300&&iq.currentSize===0&&!find(blue,"WORKER"),"actual cancellation refund");
    replay.finish(game.currentTick);return {start,begin,firstProgress,ready:exhausted,exhausted,stalled,final,births,hits,powers,rows,serial:replay.serialize()};
   }
   if(c.kind==="dynamic"){
    const ticket=iq.getFirst();
    for(let i=0;i<30;i++)step();
    beforeLoss=view();ensure(beforeLoss.iq.item!.spent>0&&!beforeLoss.low,"actual partly paid full-power build");
    const order=new AttackOrder(game).set(enemy,game.createTarget(aux,aux.tile));ensure(order.isValid()&&order.isAllowed(),"hostile generator attack refused");
    enemyApi.orderUnits([enemy.id],OrderType.Attack,aux.id);
    until(()=>aux.isDestroyed,"hostile generator destroyed",remote);
    loss=view();ensure(iq.getFirst()===ticket,"actual same ticket across generator loss");ensure(loss.power===75&&loss.drain===100&&loss.low&&loss.iq.item!.spent>beforeLoss.iq.item!.spent,"partial active queue persisted into low power");
    for(let i=0;i<30;i++)step();
    api.queueForProduction(QueueType.Structures,ObjectType.Building,"PLANT",1);step();beforePlant=view();
    const result=placePlant();paid=result.paid;placed=result.placed;restored=view();
    ensure(iq.getFirst()===ticket,"actual same ticket after paid power restoration");ensure(restored.power===100&&!restored.low&&restored.iq.item&&restored.iq.item.spent>loss.iq.item!.spent&&restored.iq.item.spent<600,"actual paid restoration must keep same partial infantry ticket "+JSON.stringify({restored,loss,placed,paid,births,powers}));
   }
   until(()=>iq.status===QueueStatus.Ready||!!find(blue,"WORKER"),"paid infantry ready");ready=view();
   until(()=>!!find(blue,"WORKER")&&iq.currentSize===0&&find(blue,"WORKER").unitOrderTrait.isIdle(),"normal infantry delivery and exit");
  }
  const final=view(),records=replay.actionRecords.map(r=>({tick:r.tick,player:r.playerId,type:r.actionType,data:Array.from(r.data)}));
  replay.finish(game.currentTick);return {start,begin,firstProgress,ready,paid,placed,beforeLoss,loss,beforePlant,restored,final,births,hits,powers,records,rows,serial:replay.serialize()};
 }finally{turn.dispose();remote.dispose();game.dispose();}
}
export function replayLowPower(c:LowPowerCase,serial:string,externalGame?:ReturnType<typeof GameFactory.create>){
 const {game,blue,view}=setup(c,externalGame),r=new Replay();r.unserialize(serial);
 const f=new ActionFactory();new ActionFactoryReg().register(f,game,blue.name);
 const turn=new ReplayTurnManager(game,r,f);turn.init();const rows:ReturnType<typeof view>[]=[];
 try{while(game.currentTick<r.finishedTick){ensure(turn.doGameTurn(game.currentTick*turn.getTurnMillis()),"viewer turn refused");rows.push(view());}turn.doGameTurn(game.currentTick*turn.getTurnMillis());ensure(turn.isFinished(),"viewer unfinished");return rows;}finally{turn.dispose();game.dispose();}
}
