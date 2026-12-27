import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {ProductionQueue,QueueType} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {resolveSidebarItemTooltipText} from "@/gui/screen/game/TooltipTextResolver";
import {CombatantSidebarModel} from "@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export interface OrganicCostOptions {
    edition?:NpatchEdition;
    plants?:number;
    sellPlant?:boolean;
    multiplier?:number;
}
export function runOrganicFactoryCost({edition="extended-169",plants=1,sellPlant=false,multiplier}:OrganicCostOptions={}){
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.15
MaximumQueuedObjects=5
RefundPercent=50%
RepairRate=1
RepairStep=1
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
TechLevel=-1
Sight=10
Power=100
[BuildingTypes]
1=FIELD
2=PLANT
3=DOCKSHOP
[FIELD]
Factory=UnitType
WeaponsFactory=yes
Strength=200
Cost=200
Owner=Indigo,Ochre
Power=20
Sight=10
[PLANT]
FactoryPlant=yes
UnitsCostBonus=0.5
InfantryCostBonus=0.6
Strength=100
Cost=100
Owner=Indigo,Ochre
[DOCKSHOP]
UnitRepair=yes
NumberOfDocks=1
Cost=750
Strength=300
Owner=Indigo,Ochre
[VehicleTypes]
1=ORGAN
2=STEEL
[ORGAN]
Organic=yes
Strength=200
Cost=240
UiName=ORGAN
TechLevel=1
Owner=Indigo,Ochre
Speed=10
ROT=8
Dock=DOCKSHOP
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
${multiplier===undefined?"":"FactoryPlant.Multiplier="+multiplier}
[STEEL]
Organic=no
Strength=200
Cost=240
UiName=STEEL
TechLevel=1
Owner=Indigo,Ochre
Speed=10
ROT=8
Dock=DOCKSHOP
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
${multiplier===undefined?"":"FactoryPlant.Multiplier="+multiplier}
[MECHANIC]
Cost=200
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[FIELD]\nFoundation=3x2\n[PLANT]\nFoundation=1x1\n[DOCKSHOP]\nFoundation=4x3\nDockingOffset0=-768,0,0\n[ORGAN]\nVoxel=yes\n[STEEL]\nVoxel=yes"));
    const objects=["Blue,DEPOT,256,18,19,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,FIELD,256,26,19,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,DOCKSHOP,256,21,22,0,None,0,0,1,Guard,0,0,0,0,0",
        "Amber,DEPOT,256,31,26,0,None,0,0,1,Guard,0,0,0,0,0"];
    for(let i=0;i<plants;i++)objects.push(`Blue,PLANT,256,${19+i},19,0,None,0,0,1,Guard,0,0,0,0,0`);
    const map=new MapFile().fromString(`[Basic]
Name=Authored organic production economy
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
1=30026
[Structures]
${objects.map((o,i)=>i+"="+o).join("\n")}
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const sidebar=new CombatantSidebarModel(local,game),q=local.production.getQueue(QueueType.Vehicles);
    const quote=()=>["ORGAN","STEEL"].map(n=>sidebar.computePurchaseCost(game.rules.getObject(n,ObjectType.Vehicle)));
    const tooltip=()=>["ORGAN","STEEL"].map(n=>resolveSidebarItemTooltipText({target:{rules:game.rules.getObject(n,ObjectType.Vehicle)}},sidebar,{get:(n:string)=>n}));
    const infantry=()=>sidebar.computePurchaseCost(game.rules.getObject("MECHANIC",ObjectType.Infantry));
    const depot=local.getOwnedObjects().find(o=>o.name==="DOCKSHOP")!,field=local.getOwnedObjects().find(o=>o.name==="FIELD")!;
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const step=(n:number)=>{while(n-->0)tick();};
    const wait=(p:()=>boolean,max=1800)=>{for(let i=0;i<max&&!p();i++)tick();if(!p())throw Error("Organic scenario did not complete");};
    const produced:any[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        if(e.target.owner===local)produced.push({name:e.target.name,tick:game.currentTick,id:e.target.id,value:e.target.purchaseValue});
    });
    const queuePrices=()=>q.getAll().map(i=>({name:i.rules.name,cost:i.creditsEach}));
    const unit=(name:string)=>local.getOwnedObjects().find(o=>o.name===name);
    try {
        step(45);const startCredits=local.credits,initialQuote=quote(),initialTooltip=tooltip(),initialInfantry=infantry();
        actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"ORGAN",1);
        actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"STEEL",1);tick();
        const prices=queuePrices();
        let plantRefund=0;
        if(sellPlant){
            const plant=unit("PLANT")!;plantRefund=game.sellTrait.computeRefundValue(plant);
            actions.sellBuilding(plant.id);wait(()=>!game.world.hasObjectId(plant.id));
        }
        const laterQuote=quote(),laterTooltip=tooltip(),laterInfantry=infantry(),committedPrices=queuePrices();
        const restored=new ProductionQueue(QueueType.Vehicles,q.maxSize,q.maxItemQuantity);
        restored.restoreState(JSON.parse(JSON.stringify(q.captureState())),{strict:true,
            resolveRules:(name:string)=>game.rules.getObject(name,ObjectType.Vehicle)});
        const restoredPrices=restored.getAll().map(i=>({name:i.rules.name,cost:i.creditsEach}));
        wait(()=>!!unit("ORGAN")&&!field.factoryTrait.deliveringUnit);
        const first=unit("ORGAN")!;
        actions.orderUnits([first.id],OrderType.Move,27,24);
        wait(()=>first.tile.rx===27&&first.tile.ry===24);
        wait(()=>!!unit("STEEL")&&!field.factoryTrait.deliveringUnit);
        const paid=startCredits+plantRefund-local.credits,purchaseValues=["ORGAN","STEEL"].map(n=>unit(n)!.purchaseValue);
        const refundable=["ORGAN","STEEL"].map(n=>game.sellTrait.computeRefundValue(unit(n)!));
        const sales=[];
        for(const name of ["ORGAN","STEEL"]){
            const car=unit(name)!;
            actions.orderUnits([car.id],OrderType.Dock,depot.id);
            wait(()=>depot.dockTrait.isDocked(car),1000);
            const dock=depot.dockTrait.getDockTile(0),dockPosition=[dock.rx,dock.ry];
            const pre=local.credits,at=[car.tile.rx,car.tile.ry];
            actions.sellObject(car.id);wait(()=>!game.world.hasObjectId(car.id));
            sales.push({name,id:car.id,at,dockPosition,refund:local.credits-pre,slotFree:!depot.dockTrait.isDocked(car)});
        }
        return {initialQuote,initialTooltip,initialInfantry,prices,laterQuote,laterTooltip,laterInfantry,committedPrices,restoredPrices,paid,plantRefund,purchaseValues,refundable,sales,produced,
            queueEmpty:q.currentSize===0,depotRemains:game.world.hasObjectId(depot.id)};
    } finally{turns.dispose();game.dispose();}
}
