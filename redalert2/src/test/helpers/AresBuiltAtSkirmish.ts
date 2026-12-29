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
import { OrderType } from "@/game/order/OrderType";
import { FactoryType } from "@/game/rules/TechnoRules";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export function builtAtSkirmish(productTags="", facilities=["DEPOT","FIELD"], explicit=["FIELD"], primary="DEPOT",quantity=1, slowPrimary=false,category:"infantry"|"vehicle"="infantry",sellListed=false,lowPower=false) {
    const cfg=rules.clone(), ar=art.clone();
    const vehicle=category==="vehicle";
    const factoryType=vehicle?"UnitType":"InfantryType";
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.5
MaximumQueuedObjects=5
RefundPercent=50%
[BuildingTypes]
1=FIELD
2=ANNEX
[DEPOT]
Factory=${factoryType}
Cost=500
Power=100
${explicit.includes("DEPOT")?"Factory.ExplicitOnly=yes":""}
${slowPrimary&&primary==="DEPOT"?"DeployTime=1":""}
[FIELD]
Factory=${factoryType}
Owner=Indigo,Ochre
Strength=300
Power=${lowPower?-200:100}
Powered=${lowPower?"yes":"no"}
Cost=200
Capturable=yes
${explicit.includes("FIELD")?"Factory.ExplicitOnly=yes":""}
${slowPrimary&&primary==="FIELD"?"DeployTime=1":""}
[ANNEX]
Factory=${factoryType}
Owner=Indigo,Ochre
Strength=300
Power=100
Cost=200
${explicit.includes("ANNEX")?"Factory.ExplicitOnly=yes":""}
${slowPrimary&&primary==="ANNEX"?"DeployTime=1":""}
[${vehicle?"VehicleTypes":"InfantryTypes"}]
1=SCOUT
[SCOUT]
Strength=100
Cost=100
Speed=7
TechLevel=1
Owner=Indigo,Ochre
MovementZone=${vehicle?"Normal":"Infantry"}
Locomotor=${vehicle?"{4A582741-9839-11d1-B709-00A024DDAFD1}":"{4A582744-9839-11d1-B709-00A024DDAFD1}"}
${productTags}
[Clear]
Track=100%
Wheel=100%`));
    ar.mergeWith(new IniFile("[FIELD]\nFoundation=1x1\n[ANNEX]\nFoundation=1x1\n[SCOUT]"+(vehicle?"\nVoxel=yes":"")));
    const placed:{[name:string]:[number,number]}={DEPOT:[19,22],FIELD:[23,22],ANNEX:[25,23]};
    const objects=facilities.map(name=>`Blue,${name},256,${placed[name].join(",")},0,None,0,0,1,Guard,0,0,0,0,0`);
    const map=new MapFile().fromString(`[Basic]
Name=Factory routing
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
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Factory routing,fixture.ini,standard,yes"),()=>cfg);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const blue=game.getPlayerByName("Blue");game.init(blue);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});
    turns.init();const api=new ActionsApi(game as any,factory,queue,blue);
    const productType=vehicle?ObjectType.Vehicle:ObjectType.Infantry;
    const queueType=vehicle?QueueType.Vehicles:QueueType.Infantry;
    const expectedFactoryType=vehicle?FactoryType.UnitType:FactoryType.InfantryType;
    const queueState=blue.production.getQueue(queueType);
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    try {
        for(let i=0;i<50;i++)tick();
        const factories=[...blue.buildings] as any[];
        const selected=factories.find(b=>b.name===primary);
        if(selected && blue.production.getPrimaryFactory(expectedFactoryType)!==selected) {
            api.orderUnits([selected.id],OrderType.DeploySelected);tick();
        }
        const currentPrimary=blue.production.getPrimaryFactory(expectedFactoryType)?.name;
        const visible=blue.production.getAvailableObjects().some(o=>o.name==="SCOUT");
        const credits=blue.credits,idSet=new Set(),productions:{factory:string,at:[number,number],tick:number}[]=[];
        api.queueForProduction(queueType,productType,"SCOUT",quantity);
        tick(); const queued=queueState.currentSize;
        let saleRefund=0;
        if(sellListed) {
            for(let n=0;n<12;n++)tick();
            const listed=factories.find(b=>b.name==="FIELD");
            saleRefund=game.sellTrait.computeRefundValue(listed);
            api.sellBuilding(listed.id);
            for(let n=0;n<200 && game.world.hasObjectId(listed.id);n++)tick();
            if(game.world.hasObjectId(listed.id))throw Error("Ordinary sale did not remove the eligible factory");
        }
        for(let n=0;n<(lowPower?150:1800) && productions.length<quantity;n++) {
            tick();
            for(const unit of blue.getOwnedObjects().filter(o=>o.name==="SCOUT") as any[]) {
                if(idSet.has(unit.id))continue;idSet.add(unit.id);
                const source=factories.find(f=>f.factoryTrait?.deliveringUnit===unit);
                if(!source)throw Error("Fresh unit was not delivered by a factory");
                productions.push({factory:source.name,at:[unit.tile.rx,unit.tile.ry],tick:game.currentTick});
            }
        }
        return {visible,queued,currentPrimary,productions,paid:credits+saleRefund-blue.credits,remaining:queueState.currentSize,finalPrimary:blue.production.getPrimaryFactory(expectedFactoryType)?.name};
    } finally {turns.dispose();game.dispose();}
}
