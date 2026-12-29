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
import { QueueType } from "@/game/player/production/ProductionQueue";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export function buildTimeSkirmish(tags="", factoryCount=1, power=100, drain=0, restorePower=false) {
    const cfg=rules.clone(), ar=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=1
MaximumQueuedObjects=5
RefundPercent=50%
LowPowerPenaltyModifier=1
MinLowPowerProductionSpeed=0.25
MaxLowPowerProductionSpeed=0.9
MultipleFactory=1
[DEPOT]
Factory=InfantryType
Cost=500
Power=0
[BuildingTypes]
1=GEN
2=LOAD
[GEN]
Strength=100
Cost=240
Owner=Indigo,Ochre
Power=${power}
[LOAD]
Strength=100
Cost=200
Owner=Indigo,Ochre
Power=-${drain}
[InfantryTypes]
1=WORKER
[WORKER]
Strength=100
Cost=200
Speed=7
TechLevel=1
Owner=Indigo,Ochre
BuildTimeMultiplier=1
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Prerequisite=DEPOT
${tags}`));
    ar.mergeWith(new IniFile("[GEN]\nFoundation=1x1\n[LOAD]\nFoundation=1x1\n[WORKER]"));
    const objects=["Blue,DEPOT,256,20,22,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,GEN,256,19,21,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,LOAD,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0"];
    if(factoryCount>1)objects.push("Blue,DEPOT,256,23,21,0,None,0,0,1,Guard,0,0,0,0,0");
    const map=new MapFile().fromString(`[Basic]
Name=Production timing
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
${objects.map((o,i)=>i+"="+o).join("\n")}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Production timing,fixture.ini,standard,yes"),()=>cfg);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const blue=game.getPlayerByName("Blue");game.init(blue);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});
    turns.init(); const api=new ActionsApi(game as any,factory,queue,blue);
    const queueState=blue.production.getQueue(QueueType.Infantry);
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const count=()=>blue.getOwnedObjects().filter(o=>o.name==="WORKER").length;
    const startPower=[blue.powerTrait.power,blue.powerTrait.drain];
    try {
        const credits=blue.credits;
        const requested=game.rules.getObject("WORKER",ObjectType.Infantry);
        if(!blue.production.getAvailableObjects().includes(requested))throw Error("Fixture product unavailable");
        api.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"WORKER",1);
        let ticks=0, costAt30=-1,costAt90=-1, atFinish=-1;
        const consumer=blue.getOwnedObjects().find(o=>o.name==="LOAD");
        const expectedRefund=restorePower ? game.sellTrait.computeRefundValue(consumer) : 0;
        let prevProgress=0,powerRestoredAt=-1;
        for(;ticks<2400;ticks++) {
            tick();
            const first=queueState.getFirst();
            if(ticks===29)costAt30=first?.creditsSpent??200;
            if(ticks===89)costAt90=first?.creditsSpent??200;
            if(first) {
                if(first.progress<prevProgress)throw Error("Production progress decreased");
                prevProgress=first.progress;
            }
            if(restorePower && ticks===39)api.sellBuilding(consumer.id as any);
            if(powerRestoredAt<0 && !blue.powerTrait.drain)powerRestoredAt=ticks+1;
            if(first?.progress===1 && atFinish<0) atFinish=ticks+1;
            if(count()>0)break;
        }
        return {startPower,endPower:[blue.powerTrait.power,blue.powerTrait.drain],ticks:ticks+1,
            atFinish,produced:count(),charged:credits+expectedRefund-blue.credits,
            costAt30,costAt90,powerRestoredAt,queueEmpty:queueState.currentSize===0};
    } finally {turns.dispose();game.dispose();}
}
