import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";

import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {FactoryType} from "@/game/rules/TechnoRules";
import {BuildStatus} from "@/game/gameobject/Building";
import {FactoryStatus} from "@/game/gameobject/trait/FactoryTrait";
import {EventType} from "@/game/event/EventType";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {DefaultActionHandler,ActionFilter} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export type AlternateKind="blocked-ring"|"mixed-id"|"same-id"|"other-category"|"other-owner"|"built-at";
export interface AlternateOptions {edition?:NpatchEdition;kind?:AlternateKind;reversePrimary?:boolean;}

/** Actual human paid queue with a long authored primary delivery time. No
 * mutation of queues or factories, no injected units. */
export function runAlternateFactory({edition="extended-169",kind="mixed-id",reversePrimary=false}:AlternateOptions={}){
    const cfg=rules.clone(),graphics=art.clone();
    const factory=`Factory=UnitType
WeaponsFactory=yes
Owner=Indigo,Ochre
Strength=300
Cost=240
Power=0
Sight=8
TechLevel=-1
DeployTime=0.4`;
    const secondName=kind==="same-id"?"FIELD_A":"FIELD_B";
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.03
BuildupTime=0.03
MaximumQueuedObjects=5
RefundPercent=50%
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Power=100
Sight=12
TechLevel=-1
[BuildingTypes]
1=FIELD_A
2=FIELD_B
3=SHIP
5=GATE
4=BARRACKS
[GATE]
Strength=400
Cost=100
Owner=Indigo,Ochre
Crewed=no
TechLevel=-1
[FIELD_A]
${kind==="blocked-ring"?factory.replace("DeployTime=0.4","DeployTime=0"):factory}
[FIELD_B]
${factory}
[SHIP]
Factory=UnitType
Naval=yes
Owner=Indigo,Ochre
Strength=300
Cost=240
TechLevel=-1
[BARRACKS]
Factory=InfantryType
Owner=Indigo,Ochre
Strength=300
Cost=240
TechLevel=-1
[VehicleTypes]
1=COURIER
[COURIER]
Strength=100
Cost=120
TechLevel=1
Prerequisite=DEPOT
${kind==="built-at"?"BuiltAt=FIELD_A":""}
Owner=Indigo,Ochre
Speed=7
ROT=8
Sight=4
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
    graphics.mergeWith(new IniFile("[FIELD_A]\nFoundation="+(kind==="blocked-ring"?"1x1":"3x2")+"\n[GATE]\nFoundation=1x1\n[FIELD_B]\nFoundation=3x2\n[SHIP]\nFoundation=1x1\n[BARRACKS]\nFoundation=1x1\n[COURIER]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored alternate factory under busy exit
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
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,FIELD_A,256,23,20,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
${kind==="other-category"?"3=Blue,SHIP,256,26,22,0,None,0,0,1,Guard,0,0,0,0,0\n4=Blue,BARRACKS,256,28,21,0,None,0,0,1,Guard,0,0,0,0,0":`3=${kind==="other-owner"?"Amber":"Blue"},${secondName},256,26,22,0,None,0,0,1,Guard,0,0,0,0,0`}
${kind==="blocked-ring"?[[22,19],[23,19],[24,19],[22,20],[24,20],[22,21],[23,21],[24,21]].map(([x,y],i)=>(i+4)+"=Blue,GATE,256,"+x+","+y+",0,None,0,0,1,Guard,0,0,0,0,0").join("\n"):""}
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const factories=game.getWorld().getAllObjects().filter((o:any)=>["FIELD_A","FIELD_B","SHIP","BARRACKS"].includes(o.name));
    const first=factories.find((b:any)=>b.tile.rx===23&&b.tile.ry===20)!;
    const alternate=factories.find((b:any)=>b.tile.rx===26&&b.tile.ry===22)!;
    const designated=reversePrimary?alternate:first;
    const getPrimary=()=>local.production.getPrimaryFactory(FactoryType.UnitType);
    const q=local.production.getQueue(QueueType.Vehicles);
    const born:any[]=[];
    const pos=(o:any)=>[o.tile.rx,o.tile.ry];
    const factoryState=(o:any)=>({id:o.id,name:o.name,type:o.factoryTrait.type,naval:!!o.rules.naval,owner:o.owner.name,status:o.buildStatus,at:pos(o)});
    game.events.subscribe(EventType.FactoryProduceUnit,(event:any)=>{
        const unit=event.target;if(unit.name!=="COURIER"||unit.owner!==local)return;
        const source=factories.find((b:any)=>game.map.tileOccupation.isTileOccupiedBy(unit.tile,b));
        const old=designated.factoryTrait.deliveringUnit;
        born.push({id:unit.id,tick:game.currentTick,source:source?factoryState(source):null,at:pos(unit),
            owner:unit.owner.name,value:unit.purchaseValue,
            selected:getPrimary()?.id??null,busyId:old?.id??null,busyStaysInside:!!old&&designated.factoryTrait.unitIsInsideFactory(old,designated,game),
            paid:q.getFirst()?.creditsSpent,credits:local.credits,queueStatus:q.status});
    });
    const step=(n=1)=>{while(n-->0)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const wait=(pred:()=>boolean,max=2000)=>{for(let i=0;i<max&&!pred();i++)step();if(!pred())throw Error("alternate scenario timeout "+JSON.stringify({born,status:q.status,size:q.currentSize,credits:local.credits}));};
    try{
        wait(()=>factories.every((b:any)=>b.buildStatus===BuildStatus.Ready));
        if(reversePrimary){
            // Use the same pointer/self-click path a human uses to choose a
            // designated production factory.
            const model=game.getUnitSelection(),selector=new UnitSelectionHandler(undefined,undefined,local,model,undefined,2,edition,game);
            const pointer=DefaultActionHandler.factory({createTransientAnim(){}},model,selector,local,game.map,game,game.rules.audioVisual);
            selector.selectSingleUnit(designated);const selected=selector.getSelectedUnits();
            pointer.onOrder.subscribe(({orderType,target}:any)=>actions.orderUnits(selected.map(o=>o.id),orderType,target.obj.id));
            const hover={gameObject:designated,tile:designated.tile};
            pointer.update(hover,selected,false,{});
            if(!pointer.execute(hover,selected,ActionFilter.All,false,false,{}))throw Error("primary click rejected");
            step();
        }
        if(getPrimary()!==designated)throw Error("unexpected primary");
        const initial={primary:designated.id,bank:local.credits,factories:factories.map(factoryState),available:local.production.getAvailableObjects().some((r:any)=>r.name==="COURIER")};
        actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"COURIER",2);
        step();
        const queued=q.currentSize;
        wait(()=>born.length>=1);
        wait(()=>q.status===QueueStatus.Ready);
        const firstUnit=designated.factoryTrait.deliveringUnit;
        const readySecond={tick:game.currentTick,credits:local.credits,count:q.currentSize,
            spent:q.getFirst()?.creditsSpent,primary:getPrimary()?.id,
            firstBusy:firstUnit?.id===born[0].id&&designated.factoryTrait.status===FactoryStatus.Delivering,
            inside:!!firstUnit&&designated.factoryTrait.unitIsInsideFactory(firstUnit,designated,game)};
        let heldReadyTicks=0;
        while(born.length<2 && heldReadyTicks<2000){
            if(q.status!==QueueStatus.Ready || q.currentSize!==1 || q.getFirst()?.creditsSpent!==120 || local.credits!==760)
                throw Error("Pending second ticket lost its settled debit/quantity");
            step(); heldReadyTicks++;
        }
        if(born.length!==2)throw Error("Second paid birth timed out");
        let ringRefund=0,blockedTicks=0;
        if(kind==="blocked-ring"){
            const gate=local.getOwnedObjects().find(o=>o.name==="GATE"&&o.tile.rx===24&&o.tile.ry===20);
            if(!gate)throw Error("Missing east gate");
            for(let i=0;i<180;i++){
                step();
                if(designated.factoryTrait.deliveringUnit!==firstUnit||!designated.factoryTrait.unitIsInsideFactory(firstUnit,designated,game))
                    throw Error("Primary unexpectedly escaped a fully closed ring");
                blockedTicks++;
            }
            const bank=local.credits;actions.sellBuilding(gate.id);
            wait(()=>!game.world.hasObjectId(gate.id));ringRefund=local.credits-bank;
        }
        wait(()=>factories.every((b:any)=>b.factoryTrait.status!==FactoryStatus.Delivering));
        step(50);
        const units=local.getOwnedObjects().filter(o=>o.name==="COURIER").map(o=>({id:o.id,at:pos(o),owner:o.owner.name,alive:!o.isDestroyed,spawned:o.isSpawned,
            inside:factories.some((f:any)=>game.map.tileOccupation.isTileOccupiedBy(o.tile,f))}));
        return {kind,initial,queued,readySecond,heldReadyTicks,blockedTicks,ringRefund,born,units,final:{credits:local.credits,primary:getPrimary()?.id,status:q.status,count:q.currentSize}};
    }finally{turns.dispose();game.dispose();}
}
