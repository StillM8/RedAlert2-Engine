import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { OrderType } from "@/game/order/OrderType";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ProductionQueue, QueueStatus, QueueType } from "@/game/player/production/ProductionQueue";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { CombatantSidebarModel } from "@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel";
import { resolveSidebarItemTooltipText } from "@/gui/screen/game/TooltipTextResolver";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export function factoryPlantSkirmish(multiplier:string|undefined=undefined,plantCount=1,operation:"repeat"|"sell"|"single"|"capture"="single",plantTag="FactoryPlant=yes",product:"SCOUT"|"TECHLAB"="SCOUT") {
    const cfg=rules.clone(), ar=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.5
MaximumQueuedObjects=5
RefundPercent=50%
[DEPOT]
Factory=${product==="SCOUT"?"InfantryType":"BuildingType"}
ConstructionYard=${product==="TECHLAB"?"yes":"no"}
Power=100
[BuildingTypes]
1=WORKSHOP
2=DEFENCE
3=TECHLAB
[WORKSHOP]
Strength=120
Capturable=yes
Cost=100
Owner=Indigo,Ochre
InfantryCostBonus=0.6
UnitsCostBonus=0.5
AircraftCostBonus=0.75
BuildingsCostBonus=0.8
DefensesCostBonus=0.9
${plantTag}
[DEFENCE]
Cost=1000
BuildCat=Combat
Owner=Indigo,Ochre
[TECHLAB]
Cost=1000
TechLevel=1
Prerequisite=DEPOT
Strength=100
Adjacent=3
BuildCat=Tech
Owner=Indigo,Ochre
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
Prerequisite=DEPOT
${multiplier===undefined?"":"FactoryPlant.Multiplier="+multiplier}
[AircraftTypes]
0=TESTPLANE
[TESTPLANE]
Strength=100
Cost=1000
AirportBound=no
Owner=Indigo,Ochre
MovementZone=Fly
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
[VAN]
Cost=1000`));
    ar.mergeWith(new IniFile("[WORKSHOP]\nFoundation=1x1\n[DEFENCE]\nFoundation=1x1\n[TECHLAB]\nFoundation=1x1\n[SCOUT]\n[TESTPLANE]"));
    const objects=["Blue,DEPOT,256,20,22,0,None,0,0,1,Guard,0,0,0,0,0","Amber,DEPOT,256,25,24,0,None,0,0,1,Guard,0,0,0,0,0",
        "Amber,WORKSHOP,256,26,22,0,None,0,0,1,Guard,0,0,0,0,0"];
    for(let n=0;n<plantCount;n++)objects.push(`Blue,WORKSHOP,256,${18+n},21,0,None,0,0,1,Guard,0,0,0,0,0`);
    const map=new MapFile().fromString(`[Basic]
Name=Factory economy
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
${objects.map((o,i)=>i+"="+o).join("\n")}
${operation==="capture"?"[Infantry]\n0=Blue,MECHANIC,256,24,22,1,Guard,0,None,0,0,0,0":""}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Factory economy,fixture.ini,standard,yes"),()=>cfg);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:operation!=="capture",cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const blue=game.getPlayerByName("Blue");game.init(blue);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});
    turns.init(); const api=new ActionsApi(game as any,factory,queue,blue), sidebar=new CombatantSidebarModel(blue,game);
    const queueType=product==="SCOUT"?QueueType.Infantry:QueueType.Structures;
    const productType=product==="SCOUT"?ObjectType.Infantry:ObjectType.Building;
    const queueState=blue.production.getQueue(queueType);
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const requested=game.rules.getObject(product,productType);
    const units=()=>blue.getOwnedObjects().filter(o=>o.name===product) as any[];
    const queuePrices=()=>queueState.getAll().map(i=>i.creditsEach);
    const tooltip=()=>resolveSidebarItemTooltipText({target:{rules:requested}},sidebar,{get:(name:string)=>name});
    const categories=()=>[
        ["VAN",ObjectType.Vehicle],["TESTPLANE",ObjectType.Aircraft],["TECHLAB",ObjectType.Building],["DEFENCE",ObjectType.Building],
    ].map(([name,type])=>sidebar.computePurchaseCost(game.rules.getObject(name as string,type as ObjectType)));
    const quote=()=>sidebar.computePurchaseCost(requested);
    const build=()=>{api.queueForProduction(queueType,productType,product,1);tick();};
    const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
    try {
        step(50);
        const before=blue.credits, initialQuote=quote(), initialTooltip=tooltip(), otherCategoryQuotes=categories();
        const other=game.getPlayerByName("Amber");
        const enemyQuote=new CombatantSidebarModel(other,game).computePurchaseCost(requested);
        let laterQuote=initialQuote, laterTooltip=initialTooltip, saleRefund=0, separatePrices:number[]=[],restoredPrices:number[]=[];
        if(operation==="capture") {
            const mechanic=blue.getOwnedObjects().find(o=>o.name==="MECHANIC");
            const target=other.getOwnedObjects().find(o=>o.name==="WORKSHOP");
            api.orderUnits([mechanic.id],OrderType.Capture,target.id);
            for(let i=0;i<400 && target.owner!==blue;i++)tick();
            if(target.owner!==blue)throw Error("Normal engineer command failed to capture the cost-bonus provider");
            laterQuote=quote();laterTooltip=tooltip();
        }
        build();const firstPrice=queuePrices()[0];
        if(operation==="repeat" || operation==="sell") {
            const plant=blue.getOwnedObjects().find(o=>o.name==="WORKSHOP");
            if(!plant)throw Error("No authored discount plant");
            const refund=game.sellTrait.computeRefundValue(plant);api.sellBuilding(plant.id as any);
            for(let n=0;n<300&&game.world.hasObjectId(plant.id as any);n++)tick();
            if(game.world.hasObjectId(plant.id as any))throw Error("Plant sale did not complete");
            saleRefund=refund;laterQuote=quote();laterTooltip=tooltip();
            if(operation==="repeat") {
                build();separatePrices=queuePrices();
                const restored=new ProductionQueue(queueType,queueState.maxSize,queueState.maxItemQuantity);
                restored.restoreState(JSON.parse(JSON.stringify(queueState.captureState())),{
                    strict:true,resolveRules:()=>requested
                });
                restoredPrices=restored.getAll().map(i=>i.creditsEach);
            }
        }
        if(product==="TECHLAB") {
            for(let i=0;i<1500 && queueState.status!==QueueStatus.Ready;i++)tick();
            if(queueState.status!==QueueStatus.Ready)throw Error("Construction queue never reached Ready");
            api.placeBuilding(product,21,23);tick();
        }
        const expectedCount=operation==="repeat"?2:1;
        for(let n=0;n<1600&&units().length<expectedCount;n++)tick();
        step(3);
        const result={initialQuote,initialTooltip,enemyQuote,finalEnemyQuote:new CombatantSidebarModel(other,game).computePurchaseCost(requested),otherCategoryQuotes,firstPrice,laterQuote,laterTooltip,separatePrices,restoredPrices,
            paid:before+saleRefund-blue.credits,purchaseValues:units().map(o=>o.purchaseValue).sort((a,b)=>a-b),
            produced:units().length,queueEmpty:queueState.currentSize===0,refundOnProduced:0};
        if(product==="TECHLAB" && units().length===1) {
            step(50);const built=units()[0], credits=blue.credits;
            api.sellBuilding(built.id);
            for(let i=0;i<200&&game.world.hasObjectId(built.id);i++)tick();
            result.refundOnProduced=blue.credits-credits;
        }
        return result;
    } finally {turns.dispose();game.dispose();}
}
