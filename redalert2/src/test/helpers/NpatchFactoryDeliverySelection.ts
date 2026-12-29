import {Scene,Vector2} from "three";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {DefaultActionHandler,ActionFilter} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {SelectUnitsAction} from "@/game/action/SelectUnitsAction";
import {OrderActionContext} from "@/game/action/OrderActionContext";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

/** A real paid delivery and an existing free unit of the same authored type.
 * No direct spawn, artificial task, factory state write or manual ownership.
 * The viewport adapter uses authored pointer hit rectangles. */
export function runDeliverySelection(edition:NpatchEdition,slow=true,
    options:{foundation?:"1x1"|"2x2"|"3x2";earlyOrder?:boolean;blockedExit?:boolean}={}){
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.03
MaximumQueuedObjects=4
RefundPercent=50%
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
TechLevel=-1
Power=100
Sight=12
[BuildingTypes]
1=FIELD
2=GATE
[GATE]
Strength=400
Cost=100
Owner=Indigo,Ochre
Crewed=no
TechLevel=-1
[FIELD]
Factory=UnitType
WeaponsFactory=yes
Owner=Indigo,Ochre
Strength=300
Cost=150
TechLevel=-1
Sight=7
DeployTime=${slow?0.1:0}
[VehicleTypes]
1=SCOUT
[SCOUT]
Strength=100
Cost=100
Speed=7
ROT=8
TechLevel=1
Owner=Indigo,Ochre
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Selectable=yes
IsSelectableCombatant=yes
CanPassiveAquire=no
Primary=TESTPOKE
[TESTPOKE]
Damage=1
ROF=500
Range=1
Speed=100
Projectile=TESTINSTANT
Warhead=DAMAGE
[TESTINSTANT]
Inviso=yes
AG=yes
AA=no
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[FIELD]\nFoundation="+(options.foundation??"3x2")+"\n[GATE]\nFoundation=1x1\n[SCOUT]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored delivery selection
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
1=Blue,FIELD,256,23,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
${options.blockedExit?[[22,21],[23,21],[24,21],[22,22],[24,22],[22,23],[23,23],[24,23]].map(([x,y],i)=>(i+3)+"=Blue,GATE,256,"+x+","+y+",0,None,0,0,1,Guard,0,0,0,0,0").join("\n"):""}
[Units]
0=Blue,SCOUT,256,20,20,0,Guard,None,0,0,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const field=local.getOwnedObjects().find(o=>o.name==="FIELD")!,ordinary=local.getOwnedObjects().find(o=>o.name==="SCOUT")!;
    const produced:any[]=[],selectionEvents:number[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target?.name==="SCOUT")produced.push({tick:game.currentTick,id:e.target.id});});
    game.events.subscribe(EventType.ObjectSelected,(e:any)=>selectionEvents.push(e.target.id));
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const step=(n:number)=>{while(n-->0)tick();};
    const wait=(condition:()=>boolean,max=700)=>{for(let i=0;i<max&&!condition();i++)tick();if(!condition())throw Error("Factory delivery timed out");};
    const model=game.getUnitSelection(),ui=new Scene(),viewport={x:0,y:0,width:440,height:400};
    const project=(o:any)=>new Vector2(150+(o.tile.rx-22)*17,140+(o.tile.ry-22)*17+(o.isBuilding()?7:0));
    const hit={getEntitiesAtScreenBox:(box:any)=>game.world.getAllObjects().filter(o=>o.isSpawned&&o.isTechno()&&box.containsPoint(project(o))).map(gameObject=>({gameObject}))};
    const selector=new UnitSelectionHandler({viewport},{get3DObject:()=>ui},local,model,hit,2,edition,game);
    const pointer=DefaultActionHandler.factory({},model,selector,local,game.map,game,game.rules.audioVisual);
    const ids=()=>selector.getSelectedUnits().map(o=>o.id).sort((a,b)=>a-b);
    const click=(o:any)=>pointer.execute({gameObject:o,tile:o.tile},selector.getSelectedUnits(),ActionFilter.SelectOnly,false,false,{});
    const drag=(o:any)=>{const p=project(o);selector.startBoxSelect({x:p.x-3,y:p.y-3});selector.updateBoxSelect({x:p.x+3,y:p.y+3});
        return {accepted:selector.finishBoxSelect({x:p.x+3,y:p.y+3},true),ids:ids(),closed:ui.children.length===0};};
    const decoded=(unit:any)=>{
        const ctx=new OrderActionContext(),input=new SelectUnitsAction(game,ctx),read=new SelectUnitsAction(game,ctx);
        input.unitIds=[unit.id,ordinary.id];read.player=local;read.unserialize(input.serialize());read.process();
        return ctx.getOrCreateSelection(local).getSelectedUnits().map(o=>o.id).sort((a,b)=>a-b);
    };
    const inside=(unit:any)=>field.factoryTrait.unitIsInsideFactory(unit,field,game);
    const pos=(unit:any)=>[unit.tile.rx,unit.tile.ry];
    try {
        step(45);
        const credits=local.credits;
        actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"SCOUT",1);
        wait(()=>!!field.factoryTrait.deliveringUnit);
        const first=field.factoryTrait.deliveringUnit;
        if(!inside(first))throw Error("Expected paid vehicle on occupied factory cell");
        const before={tick:game.currentTick,at:pos(first),inside:inside(first),factory:field.id,deliveringId:first.id,paid:credits-local.credits};
        let blockedTicks=0,blockerRefund=0;
        if(options.blockedExit){
            const gate=local.getOwnedObjects().find(o=>o.name==="GATE"&&o.tile.rx===24&&o.tile.ry===22);
            if(!gate)throw Error("Missing authored east gate");
            for(let i=0;i<180;i++){tick();if(!inside(first)||!first.isSpawned||field.factoryTrait.deliveringUnit!==first)throw Error("Paid vehicle escaped a closed factory ring");blockedTicks++;}
            const saleBank=local.credits;actions.sellBuilding(gate.id);wait(()=>!game.world.hasObjectId(gate.id));blockerRefund=local.credits-saleBank;
        }
        const ordinaryAccepted=click(ordinary),insideAccepted=click(first),clicked=ids();
        selector.selectSingleUnit(ordinary);selector.toggleSelection(first);const toggled=ids();
        selector.selectSingleUnit(ordinary);const box=drag(first);
        selector.selectSingleUnit(ordinary);selector.selectByType();const type=ids();
        selector.selectMultipleUnits([ordinary,first]);selector.createGroup(1);selector.deselectAll();selector.selectGroup(1);const group=ids();
        selector.deselectAll();selector.selectCombatants();const combat=ids(),serialized=decoded(first);
        const inEvents=selectionEvents.filter(id=>id===first.id).length;
        // Exercise an ordinary raw selection-plus-move action while the
        // delivery is active; stock admits the ID, and #169 must reject it.
        if(options.earlyOrder!==false)actions.orderUnits([first.id],OrderType.Move,26,20);tick();
        const attempted={tick:game.currentTick,at:pos(first),inside:inside(first),orderCount:(first.unitOrderTrait.captureState().orders as any[]).length,task:first.unitOrderTrait.getCurrentTask()?.constructor.name};
        const positions=new Set<string>();
        const record=()=>{const p=first.position.worldPosition;positions.add(p.x+","+p.z);};record();
        for(let n=0;n<700&&inside(first);n++){tick();record();}
        if(inside(first))throw Error("Paid vehicle still occupies its own factory");
        const traversedPositions=positions.size;
        const exited={tick:game.currentTick,at:pos(first),present:first.isSpawned,factoryStillDelivering:field.factoryTrait.deliveringUnit===first,selected:ids()};
        selector.deselectAll();const afterAccepted=click(first),afterIds=ids();
        const postSerialized=decoded(first);
        actions.orderUnits([first.id],OrderType.Move,20,22);
        wait(()=>first.tile.rx===20&&first.tile.ry===22);
        step(25);const moved=pos(first);
        actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"SCOUT",1);
        wait(()=>!!field.factoryTrait.deliveringUnit);
        const second=field.factoryTrait.deliveringUnit;
        wait(()=>!inside(second)&&!field.factoryTrait.deliveringUnit);
        return {before,blockedTicks,blockerRefund,ordinaryId:ordinary.id,ordinaryAccepted,insideAccepted,clicked,toggled,box,type,group,combat,serialized,inEvents,attempted,
            traversedPositions,exited,afterAccepted,afterIds,postSerialized,moved,second:{id:second.id,at:pos(second),present:second.isSpawned},paid:credits-local.credits+blockerRefund,
            queue:local.production.getQueue(QueueType.Vehicles).currentSize,produced};
    }finally{turns.dispose();game.dispose();}
}
