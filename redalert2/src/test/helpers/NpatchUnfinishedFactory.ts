import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {FactoryType} from "@/game/rules/TechnoRules";
import {BuildStatus} from "@/game/gameobject/Building";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {DefaultActionHandler,ActionFilter} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
export interface UnfinishedFactoryOptions {edition?:NpatchEdition;shortBuildup?:boolean;kind?:"unfinished-primary"|"ready-primary"|"sole-unfinished"|"select-after-ready"|"routed-only";}
export function startUnfinishedFactory({edition="extended-169",kind="unfinished-primary",shortBuildup=false}:UnfinishedFactoryOptions={}){
    const sole=kind==="sole-unfinished",late=kind==="select-after-ready",select=kind==="unfinished-primary"||late;
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.08
BuildupTime=0.5
MaximumQueuedObjects=4
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Power=100
Sight=12
[BuildingTypes]
1=FIELD_A
2=FIELD_B
[FIELD_A]
WeaponsFactory=yes
Factory=UnitType
Owner=Indigo,Ochre
Strength=300
Cost=240
Power=0
Sight=8
TechLevel=1
[FIELD_B]
${shortBuildup?"BuildupTime=0.03":""}
WeaponsFactory=yes
Factory=UnitType
Owner=Indigo,Ochre
Strength=300
Cost=240
Power=0
Sight=8
TechLevel=1
BuildCat=Tech
Prerequisite=DEPOT
Adjacent=8
BaseNormal=yes
[VehicleTypes]
1=COURIER
[COURIER]
Strength=100
Cost=120
TechLevel=1
Prerequisite=DEPOT
${kind==="routed-only"?"BuiltAt=FIELD_B":""}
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
    graphics.mergeWith(new IniFile("[FIELD_A]\nFoundation=3x2\n[FIELD_B]\nFoundation=3x2\n[COURIER]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored unfinished primary factory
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
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
${sole?"":"2=Blue,FIELD_A,256,23,20,0,None,0,0,1,Guard,0,0,0,0,0"}
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const factory=(name:string)=>local.getOwnedObjects().find(o=>o.name===name);
    const old=factory("FIELD_A"),q=local.production.getQueue(QueueType.Vehicles),structures=local.production.getQueue(QueueType.Structures);
    const newFactory=()=>factory("FIELD_B");
    const primary=()=>local.production.getPrimaryFactory(FactoryType.UnitType);
    const pos=(o:any)=>[o.tile.rx,o.tile.ry],facState=(o:any)=>o?{id:o.id,name:o.name,status:o.buildStatus,at:pos(o),owner:o.owner.name,delivering:o.factoryTrait.deliveringUnit?.id??null}:null;
    const paidBirths:any[]=[],statuses:any[]=[],primaryEvents:any[]=[],placements:any[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        if(e.target.name!=="COURIER"||e.target.owner!==local)return;
        const source=[old,newFactory()].find(b=>b&&game.map.tileOccupation.isTileOccupiedBy(e.target.tile,b));
        paidBirths.push({id:e.target.id,owner:e.target.owner.name,hp:e.target.healthTrait.getHitPoints(),value:e.target.purchaseValue,
            tick:game.currentTick,at:pos(e.target),facility:facState(source),primary:primary()?.id??null,
            queueStatus:q.status,spent:q.getFirst()?.creditsSpent??null,credits:local.credits});
    });
    game.events.subscribe(EventType.BuildStatusChange,(e:any)=>{if(e.target.name==="FIELD_B")statuses.push({id:e.target.id,status:e.status,tick:game.currentTick});});
    game.events.subscribe(EventType.PrimaryFactoryChange,(e:any)=>{if(e.target.owner===local)primaryEvents.push({id:e.target.id,status:e.target.buildStatus,tick:game.currentTick});});
    game.events.subscribe(EventType.BuildingPlace,(e:any)=>{if(e.target.name==="FIELD_B")placements.push({id:e.target.id,tick:game.currentTick,at:pos(e.target),status:e.target.buildStatus});});
    const read=()=>({tick:game.currentTick,credits:local.credits,old:facState(old),fresh:facState(newFactory()),primary:primary()?.id??null,
        queue:{status:q.status,size:q.currentSize,spent:q.getFirst()?.creditsSpent??null,progress:q.getFirst()?.progress??null},
        paidBirths:paidBirths.slice(),statuses:statuses.slice(),primaryEvents:primaryEvents.slice(),placements:placements.slice(),
        couriers:local.getOwnedObjects().filter(o=>o.name==="COURIER").map(o=>({id:o.id,at:pos(o),owner:o.owner.name,spawned:o.isSpawned,hp:o.healthTrait.getHitPoints(),dead:o.isDestroyed,task:o.unitOrderTrait.getCurrentTask()?.constructor.name??null}))});
    let trace:string[]|undefined;
    const beginTrace=()=>trace=[];
    const getTrace=()=>trace??[];
    const step=(n=1)=>{while(n-->0){
        turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        if(trace)trace.push(JSON.stringify({state:read(),hash:game.getHash()}));
    }};
    const wait=(p:()=>boolean,label:string,max=1600)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error(label+" "+JSON.stringify(read()));};
    const model=game.getUnitSelection(),selector=new UnitSelectionHandler(undefined,undefined,local,model,undefined,2,edition,game);
    const pointer=DefaultActionHandler.factory({createTransientAnim:()=>{}},model,selector,local,game.map,game,game.rules.audioVisual);
    try{
        step(45);wait(()=>factory("DEPOT")?.buildStatus===BuildStatus.Ready&&(!old||old.buildStatus===BuildStatus.Ready),"Starting structures never finished");const initial=read();
        actions.queueForProduction(QueueType.Structures,ObjectType.Building,"FIELD_B",1);
        wait(()=>structures.status===QueueStatus.Ready,"Paid new factory ticket never ready");
        const paidPlacement={spent:structures.getFirst()?.creditsSpent,credits:local.credits};
        actions.placeBuilding("FIELD_B",26,22);wait(()=>!!newFactory(),"Paid new factory placement failed",50);
        const placed=read(),fresh=newFactory()!;
        if(fresh.buildStatus!==BuildStatus.BuildUp)throw Error("New factory did not enter actual BuildUp");
        if(late)wait(()=>fresh.buildStatus===BuildStatus.Ready,"New factory never finished");
        let input:any=null;
        if(select){
            selector.selectSingleUnit(fresh);
            const selected=selector.getSelectedUnits(),ids=selected.map(o=>o.id),clicked:any[]=[];
            pointer.onOrder.subscribe(({orderType,target}:any)=>{clicked.push({orderType,id:target.obj?.id??null});
                if(target.obj)actions.orderUnits(ids,orderType,target.obj.id);
                else actions.orderUnits(ids,orderType,target.tile.rx,target.tile.ry);
            });
            const hover={gameObject:fresh,tile:fresh.tile};
            pointer.update(hover,selected,false,{});const cursor=pointer.getPointerType(false);
            const clickedOk=pointer.execute(hover,selected,ActionFilter.All,false,false,{});
            step();input={ids,clicked,cursor,clickedOk,state:read()};
        }
        const beforeOrder=read();
        actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"COURIER",1);step();
        const queued=read();
        const awaitReady=()=>{
            wait(()=>q.status===QueueStatus.Ready,"Paid vehicle ticket never reached Ready");
            return read();
        };
        const finish=()=>{
            let firstPaidReady:any=null,heldPaidTicks=0,heldPaidConsistent=true;
            for(let i=0;i<1600&&!paidBirths.length;i++){
                if(q.status===QueueStatus.Ready){
                    if(firstPaidReady===null)firstPaidReady=read();
                    if(fresh.buildStatus===BuildStatus.BuildUp){
                        heldPaidTicks++;
                        heldPaidConsistent&&=q.currentSize===1&&q.getFirst()?.creditsSpent===120&&q.getFirst()?.progress===1&&local.credits===640;
                    }
                }
                step();
            }
            if(!paidBirths.length)throw Error("No actual paid vehicle delivery "+JSON.stringify(read()));
            const delivered=read();
            wait(()=>fresh.buildStatus===BuildStatus.Ready,"New factory never completed");
            step(100);const settled=read();
            return {kind,initial,paidPlacement,placed,input,beforeOrder,queued,firstPaidReady,heldPaidTicks,heldPaidConsistent,delivered,settled};
        };
        return {game,read,awaitReady,finish,beginTrace,getTrace,step,wait,
            destroyFactory(name:"FIELD_A"|"FIELD_B"){
                const b=factory(name);if(!b)throw Error("Missing test factory: "+name);
                game.destroyObject(b,undefined,true);
            },
            cancel(){actions.unqueueFromProduction(QueueType.Vehicles,ObjectType.Vehicle,"COURIER",1);step();},
            requeue(){actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"COURIER",1);step();},
            dispose(){turns.dispose();game.dispose();}};
    }catch(e){turns.dispose();game.dispose();throw e;}
}
export function runUnfinishedFactory(o:UnfinishedFactoryOptions={}){
    const g=startUnfinishedFactory(o);try{return g.finish();}finally{g.dispose();}
}
export function rebindUnfinishedFactory(){
    const a=startUnfinishedFactory({kind:"sole-unfinished"}),b=startUnfinishedFactory({kind:"sole-unfinished"});
    try{
        const pre=a.awaitReady();b.awaitReady();
        restoreExtensionState(b.game,JSON.parse(JSON.stringify(captureExtensionState(a.game))),{strict:true,superWeaponWorld:b.game});
        const initialEqual=a.game.getHash()===b.game.getHash()&&JSON.stringify(pre)===JSON.stringify(b.read());
        a.beginTrace();b.beginTrace();const first=a.finish(),second=b.finish();
        const left=a.getTrace(),right=b.getTrace();
        return {pre,first,compared:left.length,equal:initialEqual&&left.length===right.length&&left.every((s,i)=>s===right[i])&&JSON.stringify(first)===JSON.stringify(second)};
    }finally{a.dispose();b.dispose();}
}
