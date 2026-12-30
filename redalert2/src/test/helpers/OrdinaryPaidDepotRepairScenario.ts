// Entirely authored offline map; real queue, order, damage, docking and repair.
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
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export function ordinaryPaidDepotRepairScenario(resume?:Replay,mode:"ordinary"|"free"|"multidock"|"insufficient"|"custom-rally"|"preplaced"|"unaffordable-whole-hp"|"affordable-whole-hp"="ordinary",limit?:number){
    const cfg=rules.clone(),ar=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
RepairPercent=${mode==="free"?"0%":mode==="unaffordable-whole-hp"||mode==="affordable-whole-hp"?"250%":"25%"}
RepairRate=1
RepairStep=10
URepairRate=0.01
[DEPOT]
Power=100
[BuildingTypes]
1=SHOP
2=WORKSHOP
[SHOP]
Strength=200
Cost=100
Owner=Indigo,Ochre
Factory=UnitType
Power=0
[WORKSHOP]
Strength=500
Cost=750
Owner=Indigo,Ochre
UnitRepair=yes
NumberOfDocks=${mode==="multidock"?2:1}
Sight=12
[VehicleTypes]
1=MAINTVAN
[MAINTVAN]
Strength=300
Cost=240
${limit===undefined?"":"BuildLimit="+limit}
Armor=steel
TechLevel=1
Owner=Indigo,Ochre
Prerequisite=SHOP
Sight=12
Speed=10
ROT=8
Dock=WORKSHOP
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[VAN]
Strength=3000
Armor=steel
Sight=12
ROT=15
Primary=Probe
CanPassiveAquire=no
CanRetaliate=no
[Probe]
Range=12
Damage=100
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
Track=100%
Wheel=100%`));
    ar.mergeWith(new IniFile(`[SHOP]
Foundation=1x1
[WORKSHOP]
Foundation=4x3
DockingOffset0=-768,0,0
${mode==="multidock"?"DockingOffset1=0,0,0":""}
[MAINTVAN]
Voxel=yes`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary paid depot repair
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
0=Blue,WORKSHOP,256,25,28,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,35,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,DEPOT,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0
3=Blue,SHOP,256,30,23,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,25,23,64,Guard,None,0,0,0,0,0,0
${mode==="preplaced"?"1=Blue,MAINTVAN,128,31,23,0,Guard,None,0,0,0,0,0,0":""}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Repair,fixture.ini,standard,yes"),()=>cfg);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const opts={gameSpeed:5,gameMode:0,credits:mode==="insufficient"||mode==="unaffordable-whole-hp"?241:mode==="affordable-whole-hp"?242:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]};
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const local=game.getPlayerByName("Blue");game.init(local);game.start();
    const replay=new Replay();replay.gameOpts=opts;replay.name="Ordinary paid depot repair";
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const restoreWorld=(s:unknown)=>restoreWorldState(game,s,{strict:true,createObject:(type,name)=>game.createObject(type,name),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t),unspawnObject:o=>game.restoreUnspawnedObject(o)});
    const restoreExt=(s:unknown)=>restoreExtensionState(game,s,{strict:true,superWeaponWorld:game});
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,new ReplayRecorder(game,replay),resume?{
        records:resume.actionRecords,untilTick:resume.finishedTick!,actionFactory:factory,extensionState:resume.extensionState,worldState:resume.worldState,
        restoreExtensionState:restoreExt,restoreWorldState:restoreWorld}:undefined);turns.init();
    if(resume)replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const api=new ActionsApi(game as any,factory,queue,local),shop=local.getOwnedObjects().find(o=>o.name==="SHOP") as any,
        depot=local.getOwnedObjects().find(o=>o.name==="WORKSHOP") as any,donor=local.getOwnedObjects().find(o=>o.name==="VAN") as any,
        prod=local.production.getQueue(QueueType.Vehicles);
    const births:any[]=[],repairs:any[]=[],deliveryReceipts:any[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,e=>{if(e.target.owner===local&&e.target.name==="MAINTVAN")births.push({tick:game.currentTick,id:e.target.id,value:e.target.purchaseValue,paid:e.paid,spawned:e.target.isSpawned});});
    game.events.subscribe(EventType.UnitRepairStart,(e:any)=>repairs.push({tick:game.currentTick,type:"start",actor:e.target?.id??e.unit?.id??null}));
    game.events.subscribe(EventType.UnitRepairFinish,(e:any)=>repairs.push({tick:game.currentTick,type:"finish",actor:e.target?.id??e.unit?.id??null}));
    const units=()=>local.getOwnedObjects().filter(o=>o.name==="MAINTVAN") as any[];
    const step=(n=1)=>{for(let i=0;i<n;i++){
        turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        for(const u of units()){
            const task=u.unitOrderTrait.getCurrentTask() as any,receipt=task?.paidVehicleTailRelease;
            if(receipt&&!deliveryReceipts.some(r=>r.member===receipt.member))deliveryReceipts.push({...receipt,rally:{...receipt.rally}});
        }
    }};
    const until=(p:()=>boolean,max=700)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error("Actual paid depot condition timeout "+JSON.stringify(view()));};
    const save=()=>{const r=new Replay();Object.assign(r,{gameOpts:opts,actionRecords:replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(game),extensionState:captureExtensionState(game)});r.finish(game.currentTick);return r.serialize();};
    const node=(t:any)=>t?[t.rx,t.ry]:null;
    const view=()=>{const u=units().at(-1),task=u?.unitOrderTrait.getCurrentTask(),rt=depot.unitRepairTrait,link=u?.traits.get(DockableTrait);
        return {tick:game.currentTick,credits:local.credits,built:local.getUnitsBuilt(ObjectType.Vehicle),births:births.slice(),deliveryReceipts:deliveryReceipts.slice(),repairs:repairs.slice(),queue:prod.captureState(),
            actor:u?{id:u.id,price:u.purchaseValue,hp:u.healthTrait.getHitPoints(),tile:node(u.tile),task:task?.constructor.name??null,idle:u.unitOrderTrait.isIdle(),move:u.moveTrait.captureState(),dock:link?.dock?.id??null,reserved:link?.reservedDock?.id??null}:null,
            host:{id:depot.id,tile:node(depot.tile),berth:node(depot.dockTrait.getDockTile(0)),rally:node(depot.rallyTrait.getRallyPoint()),lease:depot.dockTrait.captureState(),status:rt.status,cooldown:rt.cooldownTicks,lastSuccess:rt.lastRepairTickSuccessful},
            shop:{id:shop.id,status:shop.factoryTrait.status,member:shop.factoryTrait.deliveringUnit?.id??null},hash:game.getHash(),rng:game.prng.getHash(),rngIndex:game.prng.captureState().index};};
    const order=()=>api.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"MAINTVAN",1),damage=()=>api.orderUnits([donor.id],OrderType.ForceAttack,units()[0].id),dock=()=>api.orderUnits([units()[0].id],OrderType.Dock,depot.id);
    function prepare(){step(10);order();until(()=>units().length===1);until(()=>units()[0].unitOrderTrait.isIdle()&&!shop.factoryTrait.deliveringUnit);damage();until(()=>units()[0].healthTrait.getHitPoints()===200);api.orderUnits([donor.id],OrderType.Stop);step(2);if(mode==="custom-rally"){api.orderUnits([depot.id],OrderType.Move,32,27);step();}dock();}
    return {game,local,shop,depot,donor,units,births,repairs,step,until,save,view,order,damage,dock,prepare,restore:restoreWorld,restoreExt,dispose(){turns.dispose();game.dispose();}};
}
