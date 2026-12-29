import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { OrderType } from "@/game/order/OrderType";
import { QueueType } from "@/game/player/production/ProductionQueue";
import { OilDerrickTrait } from "@/game/gameobject/trait/OilDerrickTrait";
import { EventType } from "@/game/event/EventType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { captureWorldState,restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState,restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { rules,art,solidOverlayPack } from "./AuthoredRelayContent";

/** Independent authored economy map: an actual capture, rate-bearing source,
 * plant sale, and two otherwise-identical priced production tickets. */
export function paidCashCheckpoint(resume?:Replay) {
    const cfg=rules.clone(),ar=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.5
MaximumQueuedObjects=5
RefundPercent=50%
[DEPOT]
Factory=InfantryType
Power=100
[BuildingTypes]
1=WORKSHOP
2=INCOME
[WORKSHOP]
Strength=120
Cost=100
Owner=Indigo,Ochre
FactoryPlant=yes
InfantryCostBonus=0.6
[INCOME]
Strength=200
Cost=40
Owner=Indigo,Ochre
Capturable=yes
ProduceCashStartup=30
ProduceCashAmount=10
ProduceCashDelay=12
ProduceCashDisplay=yes
Powered=no
[InfantryTypes]
1=SCOUT
[SCOUT]
Strength=100
Cost=200
Speed=7
TechLevel=1
Owner=Indigo,Ochre
UiName=SCOUT
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Prerequisite=DEPOT`));
    ar.mergeWith(new IniFile("[WORKSHOP]\nFoundation=1x1\n[INCOME]\nFoundation=1x1\n[SCOUT]"));
    const map=new MapFile().fromString(`[Basic]
Name=Paid cash checkpoint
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
[Structures]
0=Blue,DEPOT,256,20,22,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,WORKSHOP,256,18,21,0,None,0,0,1,Guard,0,0,0,0,0
3=Civilian,INCOME,256,23,22,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,21,22,1,Guard,0,None,0,0,0,0`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Economy,fixture.ini,standard,yes"),()=>cfg);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const opts={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]};
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const local=game.getPlayerByName("Blue");game.init(local);game.start();
    const replay=new Replay();replay.gameOpts=opts;replay.name="Paid cash checkpoint";
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,new ReplayRecorder(game,replay),resume?{
        records:resume.actionRecords,untilTick:resume.finishedTick!,actionFactory:factory,extensionState:resume.extensionState,worldState:resume.worldState,
        restoreExtensionState:state=>restoreExtensionState(game,state,{strict:true,superWeaponWorld:game}),
        restoreWorldState:state=>restoreWorldState(game,state,{strict:true,createObject:(type,name)=>game.createObject(type,name),
            spawnObject:(obj,tile)=>game.restoreSpawnedObject(obj,tile),unspawnObject:obj=>game.restoreUnspawnedObject(obj)})
    }:undefined);turns.init();
    const api=new ActionsApi(game as any,factory,queue,local),production=local.production.getQueue(QueueType.Infantry);
    const source=game.world.getAllObjects().find(o=>o.name==="INCOME")!,plant=game.world.getAllObjects().find(o=>o.name==="WORKSHOP")!,engineer=game.world.getAllObjects().find(o=>o.name==="MECHANIC")!;
    const payouts:Array<{tick:number;amount:number}>=[];
    game.events.subscribe(EventType.AresProduceCash,(e:any)=>{if(e.building.name==="INCOME"&&e.building.owner===local)payouts.push({tick:game.currentTick,amount:e.amount});});
    const step=(n=1)=>{for(let i=0;i<n;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const state=()=>({tick:game.currentTick,credits:local.credits,sourceOwner:source.owner.name,source:source.id,
        income:source.traits.get(OilDerrickTrait).captureState(),plantPresent:game.world.hasObjectId(plant.id),
        prices:production.getAll().map(i=>i.creditsEach),queue:production.captureState(),
        scouts:local.getOwnedObjects().filter(o=>o.name==="SCOUT").map(o=>({id:o.id,paid:o.purchaseValue})),hash:game.getHash()});
    const snapshot=()=>{const r=new Replay();Object.assign(r,{gameOpts:opts,actionRecords:replay.actionRecords.map(r=>({...r})),worldState:captureWorldState(game),extensionState:captureExtensionState(game)});r.finish(game.currentTick);return r.serialize();};
    return {game,local,api,replay,payouts,state,step,snapshot,plant,source,engineer,
        captureIncome:()=>api.orderUnits([engineer.id],OrderType.Capture,source.id),
        orderScout:()=>api.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SCOUT",1),
        sellPlant:()=>api.sellBuilding(plant.id),refund:()=>game.sellTrait.computeRefundValue(plant),dispose(){turns.dispose();game.dispose();}};
}

/** Save at the one precise point where both separate-price tickets and a live
 * captured income timer coexist. No timer or queue internals are simulated. */
export function primePaidCashCheckpoint(g:ReturnType<typeof paidCashCheckpoint>) {
    g.step(40);g.captureIncome();for(let i=0;i<300&&g.state().sourceOwner!=="Blue";i++)g.step();
    if(g.state().sourceOwner!=="Blue")throw Error("Income capture failed");
    g.orderScout();g.step();if(g.state().prices[0]!==120)throw Error("Authored plant did not price first ticket");
    const refund=g.refund();g.sellPlant();for(let i=0;i<300&&g.state().plantPresent;i++)g.step();
    if(g.state().plantPresent)throw Error("Plant sale did not finish");
    g.orderScout();g.step();if(g.state().prices.join(",")!=="120,200")throw Error("Expected two separately priced tickets");
    return refund;
}
