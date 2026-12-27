import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {FactoryType} from "@/game/rules/TechnoRules";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {DefaultActionHandler,ActionFilter} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
export interface FriendlySpyOptions {edition?:NpatchEdition;kind?:"own"|"allied"|"enemy"|"capture-race";}
/** Real group selection and default player click; engineer repairs a damaged
 * friendly factory, or captures it before the spy arrives. The positive
 * hostile spy case supplies the actual infantry-veterancy effect oracle. */
export function runFriendlySpy({edition="extended-169",kind="own"}:FriendlySpyOptions={}){
    const allied=kind==="allied",race=kind==="capture-race",enemy=kind==="enemy",owner=kind==="own"?"Blue":allied?"Azure":"Amber";
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[MultiplayerDialogSettings]
AlliesAllowed=yes
[General]
BuildSpeed=0.15
MaximumQueuedObjects=5
[BuildingTypes]
1=BARRACK
2=WORKS
[BARRACK]
Factory=InfantryType
Strength=300
Cost=200
Power=0
Owner=Indigo,Ochre
Sight=8
[WORKS]
Factory=InfantryType
Strength=400
Cost=200
Power=0
Storage=0
Spyable=yes
Capturable=yes
Repairable=yes
Owner=Indigo,Ochre
Sight=8
[MECHANIC]
Strength=100
Cost=100
Engineer=yes
CanPassiveAquire=no
[InfantryTypes]
1=OPERATIVE
2=SCOUT
[OPERATIVE]
Owner=Indigo,Ochre
Strength=100
Cost=120
Speed=6
Sight=10
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Agent=yes
Infiltrate=yes
CanPassiveAquire=no
CanRetaliate=no
Selectable=yes
[SCOUT]
Strength=100
Cost=160
TechLevel=1
Prerequisite=BARRACK
Trainable=yes
Owner=Indigo,Ochre
Speed=6
Sight=4
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[BARRACK]\nFoundation=2x2\n[WORKS]\nFoundation=1x1\n[OPERATIVE]\n[SCOUT]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored cooperative spy and engineer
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
${allied?"2=27028":""}
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,BARRACK,256,20,24,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
3=${owner},WORKS,128,25,22,0,None,0,0,1,Guard,0,0,0,0,0
${allied?"4=Azure,DEPOT,256,27,28,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Infantry]
0=Blue,OPERATIVE,256,${race?19:21},22,1,Guard,0,None,0,0,0,0,0
1=Blue,MECHANIC,256,24,22,1,Guard,0,None,0,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics,allied);
    const work=game.world.getAllObjects().find(o=>o.name==="WORKS")!,spy=local.getOwnedObjects().find(o=>o.name==="OPERATIVE")!,engineer=local.getOwnedObjects().find(o=>o.name==="MECHANIC")!;
    if(!work||!spy||!engineer)throw Error("Missing authored cooperative spy fixture");
    const events:any[]=[],spyInside:number[]=[];
    game.events.subscribe(EventType.EnterObject,(e:any)=>{if(e.target===work)events.push({kind:"entry",source:e.source.id,tick:game.currentTick});});
    game.events.subscribe(EventType.BuildingInfiltration,(e:any)=>{if(e.target===work)events.push({kind:"infiltration",source:e.source.id,tick:game.currentTick});});
    game.events.subscribe(EventType.BuildingRepairFull,(e:any)=>{if(e.target===work)events.push({kind:"repair",owner:e.source.name,tick:game.currentTick});});
    game.events.subscribe(EventType.BuildingCapture,(e:any)=>{if(e.target===work)events.push({kind:"capture",oldOwner:e.oldOwner?.name??null,owner:work.owner.name,tick:game.currentTick});});
    const produced:any[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.name==="SCOUT"&&e.target.owner===local)produced.push({id:e.target.id,rank:e.target.veteranLevel,value:e.target.purchaseValue,tick:game.currentTick});});
    const pos=(o:any)=>[o.tile.rx,o.tile.ry],subject=(o:any)=>({id:o.id,hp:o.healthTrait.getHitPoints(),owned:local.getOwnedObjects(true).includes(o),
        spawned:o.isSpawned,dead:o.isDestroyed,at:pos(o),task:o.unitOrderTrait.getCurrentTask()?.constructor.name??null});
    const read=()=>({tick:game.currentTick,owner:work.owner.name,friendly:game.areFriendly(spy,work),hp:work.healthTrait.getHitPoints(),
        work:work.id,spy:subject(spy),engineer:subject(engineer),bonus:local.production.hasVeteranType(FactoryType.InfantryType),
        credits:local.credits,events:events.slice(),spyInside:spyInside.slice()});
    const step=(n=1)=>{while(n-->0){
        turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        if(spy.isSpawned&&game.map.tileOccupation.isTileOccupiedBy(spy.tile,work))spyInside.push(game.currentTick);
    }};
    const wait=(p:()=>boolean,label:string,max=600)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error(label+" "+JSON.stringify(read()));};
    const selection=game.getUnitSelection(),selector=new UnitSelectionHandler(undefined,undefined,local,selection,undefined,2,edition,game);
    const mouse=DefaultActionHandler.factory({createTransientAnim:()=>{}},selection,selector,local,game.map,game,game.rules.audioVisual);
    try{
        step(45);const initial=read(),chosen=enemy?[spy]:[spy,engineer];
        selector.selectMultipleUnits(chosen);
        const selected=selector.getSelectedUnits(),ids=selected.map(o=>o.id).sort((a,b)=>a-b),clicked:any[]=[];
        mouse.onOrder.subscribe(({orderType,target}:any)=>{
            clicked.push({orderType,id:target.obj?.id??null});
            if(target.obj)actions.orderUnits(ids,orderType,target.obj.id);
            else actions.orderUnits(ids,orderType,target.tile.rx,target.tile.ry);
        });
        const hover={gameObject:work,tile:work.tile};
        mouse.update(hover,selected,false,{});const pointer=mouse.getPointerType(false);
        if(!mouse.execute(hover,selected,ActionFilter.All,false,false,{}))throw Error("Authored group click failed");
        step();
        const input={ids,clicked,pointer,early:read()};
        if(enemy)wait(()=>!spy.isSpawned&&local.production.hasVeteranType(FactoryType.InfantryType),"Hostile factory infiltration failed");
        else if(race)wait(()=>work.owner===local&&!engineer.isSpawned,"Approach race capture failed");
        else wait(()=>work.healthTrait.getHitPoints()===400&&!engineer.isSpawned,"Friendly engineer repair failed");
        const contact=read();step(150);const after=read();
        let raw:any=null;
        if(!enemy){
            // Attempt the actual raw Occupy command as well, independently of
            // the successful mixed-group engineer repair/capture.
            actions.orderUnits([spy.id],OrderType.Occupy,work.id);step(100);raw=read();
        }
        const bank=local.credits;
        actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SCOUT",1);
        wait(()=>local.getOwnedObjects().some(o=>o.name==="SCOUT"),"Actual paid infantry did not emerge");
        const scout=local.getOwnedObjects().find(o=>o.name==="SCOUT")!;
        step(40);
        return {kind,initial,input,contact,after,raw,paid:bank-local.credits,
            scout:{id:scout.id,rank:scout.veteranLevel,owner:scout.owner.name,hp:scout.healthTrait.getHitPoints(),value:scout.purchaseValue},produced};
    }finally{turns.dispose();game.dispose();}
}
