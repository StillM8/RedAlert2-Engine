import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {OrderType} from "@/game/order/OrderType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
export type ExitScenarioMode="ordinary"|"blocker"|"wide"|"cloning";
export function paidExitScenario(kind:"infantry"|"vehicle"="infantry",resume?:Replay,mode:ExitScenarioMode="ordinary",healCap?:string,buildLimit?:number,bounty?:boolean){
 const n=kind==="vehicle"?"COURIER":"SCOUT",type=kind==="vehicle"?ObjectType.Vehicle:ObjectType.Infantry,qtype=kind==="vehicle"?QueueType.Vehicles:QueueType.Infantry;
 const cfg=rules.clone(),ar=art.clone();
 cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
[DEPOT]
Power=100
[BuildingTypes]
1=SHOP
${mode==="cloning"?"2=VAT\n[VAT]\nStrength=100\nOwner=Indigo,Ochre\nCloning=yes":""}
[SHOP]
Strength=200
Cost=100
Owner=Indigo,Ochre
Factory=${kind==="vehicle"?"UnitType":"InfantryType"}
Power=0
${kind==="vehicle"?"[VehicleTypes]":"[InfantryTypes]"}
1=${n}
[${n}]
Strength=${healCap?200:100}
${healCap?"SelfHealing=yes\nSelfHealing.Amount=8\nSelfHealing.Rate=0.1\nSelfHealing.CombatDelay=0\nSelfHealing.Max="+healCap:""}
Cost=75
${buildLimit===undefined?"":"BuildLimit="+buildLimit}
Speed=7
ROT=8
TechLevel=1
Owner=Indigo,Ochre
Prerequisite=SHOP
SpeedType=${kind==="vehicle"?"Track":"Foot"}
MovementZone=${kind==="vehicle"?"Normal":"Infantry"}
Locomotor={${kind==="vehicle"?"4A582741":"4A582744"}-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
 if(healCap)cfg.mergeWith(new IniFile("[Warheads]\n1=HE\n[HE]\nVerses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%\nCellSpread=1"));
 if(bounty!==undefined)cfg.mergeWith(new IniFile(`[SCOUT]
Primary=Ledger
Bounty=yes
CanRetaliate=no
Sight=8
[DEPOT]
Bounty.Value=75
[Ochre]
GivesBounty=${bounty?"yes":"no"}
[Ledger]
Range=8
ROF=500
Damage=300
Speed=12
Projectile=Slow
Warhead=Arrival
[Slow]
Arcing=yes
AG=yes
[Warheads]
80=Arrival
[Arrival]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0`));
 ar.mergeWith(new IniFile(`[SHOP]\nFoundation=${mode==="wide"?"2x2":"1x1"}\n[VAT]\nFoundation=1x1\n[${n}]\n${kind==="vehicle"?"Voxel=yes":""}`));
 const map=new MapFile().fromString(`[Basic]
Name=Paid exit baseline
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
${healCap?"2=23024\n[Tags]\nHIT=0,Authored damage sample,HIT\n[Triggers]\nHIT=Blue,<none>,Timed sample,0,1,1,1,0\n[Events]\nHIT=1,13,0,7\n[Actions]\nHIT=1,63,0,2,0,0,0,0,A":""}
[Structures]
0=Blue,DEPOT,256,18,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,SHOP,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0
${bounty!==undefined?"3=Amber,DEPOT,256,30,27,0,None,0,0,1,Guard,0,0,0,0,0":""}
${mode==="cloning"?"3=Blue,VAT,256,20,22,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Infantry]
${mode==="blocker"?`0=Blue,MECHANIC,256,${kind==="vehicle"?"25,22":"24,23"},1,Guard,0,None,0,0,0,0`:""}`);
 const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
 const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Exit,fixture.ini,standard,yes"),()=>cfg);
 const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
 const opts={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]};
 const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
 const local=game.getPlayerByName("Blue");game.init(local);game.start();
 const replay=new Replay();replay.gameOpts=opts;replay.name="Paid exit";
 const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
 const turns=new SoloPlayTurnManager(game,local,queue,undefined,new ReplayRecorder(game,replay),resume?{
 records:resume.actionRecords,untilTick:resume.finishedTick!,actionFactory:factory,extensionState:resume.extensionState,worldState:resume.worldState,
 restoreExtensionState:state=>restoreExtensionState(game,state,{strict:true,superWeaponWorld:game}),
 restoreWorldState:state=>restoreWorldState(game,state,{strict:true,createObject:(type,name)=>game.createObject(type,name),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t),unspawnObject:o=>game.restoreUnspawnedObject(o)})
 }:undefined);turns.init();
 if(resume)replay.actionRecords=resume.actionRecords.map(r=>({...r}));
 const api=new ActionsApi(game as any,factory,queue,local),host=local.getOwnedObjects().find(o=>o.name==="SHOP") as any,prod=local.production.getQueue(qtype);
 const births:any[]=[];game.events.subscribe(EventType.FactoryProduceUnit,e=>{if(e.target.owner===local&&e.target.name===n)births.push({tick:game.currentTick,id:e.target.id,value:e.target.purchaseValue});});
 const units=()=>local.getOwnedObjects().filter(o=>o.name===n) as any[];
 const step=(k=1)=>{for(let i=0;i<k;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
 const save=()=>{const r=new Replay();Object.assign(r,{gameOpts:opts,actionRecords:replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(game),extensionState:captureExtensionState(game)});r.finish(game.currentTick);return r.serialize();};
 const node=(t:any)=>t?[t.rx,t.ry]:null;
 const view=()=>{const unit=units().at(-1),task=unit?.unitOrderTrait?.getCurrentTask(),ft=host.factoryTrait;
 return {tick:game.currentTick,credits:local.credits,built:local.getUnitsBuilt(type),all:units().map(o=>({id:o.id,value:o.purchaseValue,at:node(o.tile)})),rng:game.prng.getHash(),rngIndex:game.prng.captureState().index,births:births.slice(),production:prod.captureState(),unit:unit&&{id:unit.id,purchaseValue:unit.purchaseValue,hp:unit.healthTrait.getHitPoints(),tile:node(unit.tile),inside:ft.unitIsInsideFactory(unit,host,game),task:task?.getDeterministicState(),waypoint:unit.moveTrait.currentWaypoint?(task?.path?.indexOf(unit.moveTrait.currentWaypoint)??-1):null,reservations:(unit.moveTrait.reservedPathNodes??[]).map((node:any)=>task?.path?.indexOf(node)??-1),concrete:task?.constructor.name,rally:node(task?.rallyPoint?.tile),ramp:task?.checkRampTiles?.map(node),pushed:task?.rampBlockersPushed,move:unit.moveTrait.captureState(),held:ft.deliveringUnit===unit},factory:{id:host.id,status:ft.status,delivering:ft.deliveringUnit?.id,exitRetryTicks:ft.exitRetryTicks,deliveryRally:{point:node(ft.deliveryRally?.rallyPoint),node:node(ft.deliveryRally?.rallyNode?.tile)},rally:node(host.rallyTrait.getRallyPoint())},hash:game.getHash()};};
 return {game,local,api,host,units,step,save,view,queue:prod,births,
     order:(quantity=1)=>api.queueForProduction(qtype,type,n,quantity),
     rally:(x:number,y:number)=>api.orderUnits([host.id],OrderType.Move,x,y),
     move:(id:number,x:number,y:number)=>api.orderUnits([id],OrderType.Move,x,y),
     advance(tick:number){const rows:ReturnType<typeof view>[]=[];while(game.currentTick<tick){step();rows.push(view());}return rows;},
     until(pred:()=>boolean,max=500){for(let i=0;i<max&&!pred();i++)step();if(!pred())throw Error("Paid exit condition timeout");},
     restore(s:unknown){restoreWorldState(game,s,{strict:true,spawnObject:(o,t)=>game.restoreSpawnedObject(o,t),unspawnObject:o=>game.restoreUnspawnedObject(o)});},
     repeat(s:unknown){const g=game as any,random=g.generateRandom,int=g.generateRandomInt;let draws=0;
         g.generateRandom=function(...args:any[]){draws++;return random.apply(this,args);};g.generateRandomInt=function(...args:any[]){draws++;return int.apply(this,args);};
         try{this.restore(s);this.restore(s);return draws;}finally{g.generateRandom=random;g.generateRandomInt=int;}},
     dispose(){turns.dispose();game.dispose();}};
}
