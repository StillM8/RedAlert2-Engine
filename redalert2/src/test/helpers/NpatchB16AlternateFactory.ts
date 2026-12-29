import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {FactoryType} from "@/game/rules/TechnoRules";
import {BuildStatus} from "@/game/gameobject/Building";
import {FactoryStatus} from "@/game/gameobject/trait/FactoryTrait";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
export type B16Mode="alternate-open"|"both-blocked"|"primary-only";

export function runB16AlternateFactory(edition:NpatchEdition,kind:B16Mode){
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
1=FIELD_A
2=FIELD_B
3=GATE
[FIELD_A]
Factory=UnitType
WeaponsFactory=yes
Owner=Indigo,Ochre
Strength=300
Cost=150
TechLevel=-1
Sight=7
[FIELD_B]
Factory=UnitType
WeaponsFactory=yes
Owner=Indigo,Ochre
Strength=300
Cost=170
TechLevel=-1
Sight=7
[GATE]
Strength=400
Cost=100
Owner=Indigo,Ochre
Crewed=no
TechLevel=-1
[VehicleTypes]
1=COURIER
[COURIER]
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
${kind==="primary-only"?"BuiltAt=FIELD_A":""}
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[FIELD_A]\nFoundation=1x1\n[FIELD_B]\nFoundation=1x1\n[GATE]\nFoundation=1x1\n[COURIER]\nVoxel=yes"));
    const ring=(x:number,y:number)=>Array.from({length:9},(_,i)=>[x+(i%3)-1,y+Math.floor(i/3)-1]).filter(([a,b])=>a!==x||b!==y);
    const structures=[
        ["Blue","DEPOT",19,19],["Blue","FIELD_A",23,22],["Blue","FIELD_B",28,25],["Amber","DEPOT",31,27],
        ...ring(23,22).map(([x,y])=>["Blue","GATE",x,y]),
        ...(kind==="both-blocked"?ring(28,25).map(([x,y])=>["Blue","GATE",x,y]):[]),
    ];
    const map=new MapFile().fromString(`[Basic]
Name=Authored crowded alternate field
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
${structures.map(([house,name,x,y],i)=>`${i}=${house},${name},256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`).join("\n")}
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const A=local.getOwnedObjects().find(o=>o.name==="FIELD_A")! as any,B=local.getOwnedObjects().find(o=>o.name==="FIELD_B")! as any;
    const fields=[A,B],q=local.production.getQueue(QueueType.Vehicles);
    const inside=(o:any,f:any)=>f.factoryTrait.unitIsInsideFactory(o,f,game);
    const readFactory=(f:any)=>({name:f.name,id:f.id,build:f.buildStatus,status:f.factoryTrait.status,
        delivering:f.factoryTrait.deliveringUnit?.id??null});
    const readQueue=()=>({status:q.status,size:q.currentSize,spent:q.getFirst()?.creditsSpent??null,progress:q.getFirst()?.progress??null});
    const births:any[]=[],units:any[]=[],primaryChanges:any[]=[];
    let primaryUnchanged=true;
    const positions=new Map<number,Set<string>>();
    game.events.subscribe(EventType.PrimaryFactoryChange,(e:any)=>{if(e.target.owner===local)primaryChanges.push({id:e.target.id,tick:game.currentTick});});
    const read=()=>({tick:game.currentTick,primary:local.production.getPrimaryFactory(FactoryType.UnitType)?.id??null,credits:local.credits,
        fields:fields.map(readFactory),queue:readQueue(),births:births.length,units:units.map(u=>({id:u.id,at:[u.tile.rx,u.tile.ry],inA:inside(u,A),inB:inside(u,B),hp:u.healthTrait.getHitPoints(),value:u.purchaseValue,owner:u.owner.name,live:u.isSpawned&&!u.isDestroyed}))});
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        const u=e.target;if(u.name!=="COURIER"||u.owner!==local)return;
        const f=fields.find(f=>inside(u,f));if(!f)throw Error("Paid unit outside authored factory at birth");
        births.push({id:u.id,tick:game.currentTick,facility:f.name,facilityId:f.id,build:f.buildStatus,credits:local.credits,paid:q.getFirst()?.creditsSpent??null,
            at:[u.tile.rx,u.tile.ry],hp:u.healthTrait.getHitPoints(),owner:u.owner.name,value:u.purchaseValue});
        units.push(u);positions.set(u.id,new Set([u.position.worldPosition.x+","+u.position.worldPosition.z]));
    });
    const tick=()=>{
        turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        primaryUnchanged&&=local.production.getPrimaryFactory(FactoryType.UnitType)?.id===A.id;
        for(const unit of units)positions.get(unit.id)?.add(unit.position.worldPosition.x+","+unit.position.worldPosition.z);
    };
    const step=(n:number)=>{while(n-->0)tick();};
    const wait=(condition:()=>boolean,why:string,max=1200)=>{for(let i=0;i<max&&!condition();i++)tick();if(!condition())throw Error(why+" "+JSON.stringify(read()));};
    const gate=(f:any)=>local.getOwnedObjects().find(o=>o.name==="GATE"&&o.tile.rx===f.tile.rx+1&&o.tile.ry===f.tile.ry);
    const sales:any[]=[];
    function open(f:any){
        const g=gate(f);if(!g)throw Error("Gate already missing");
        const before=local.credits;actions.sellBuilding(g.id);
        wait(()=>!game.world.hasObjectId(g.id),"Actual gate sale failed");
        sales.push({facility:f.name,refund:local.credits-before,at:[g.tile.rx,g.tile.ry],tick:game.currentTick});
    }
    try{
        step(45);
        const initial=read();
        if(fields.some(f=>f.buildStatus!==BuildStatus.Ready||f.factoryTrait.status!==FactoryStatus.Idle)||initial.primary!==A.id)throw Error("Invalid actual starting primary");
        actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"COURIER",kind==="both-blocked"?3:2);
        wait(()=>births.length===1,"First paid ticket never delivered");
        if(births[0].facility!=="FIELD_A")throw Error("First output did not emerge from selected primary");
        const first=units[0],firstDelivery=read();
        let held:any=null,holdTicks=0,holdConsistent=true,atBlockedSecond:any=null,routed:any=null;
        if(kind==="alternate-open"){
            wait(()=>births.length===2,"Alternate did not deliver next paid vehicle while primary crowded");
            routed=read();
            if(!inside(first,A))throw Error("Primary cleared despite closed ring");
            wait(()=>!inside(units[1],B)&&B.factoryTrait.status===FactoryStatus.Idle,"Alternate output failed physical exit");
            const second=units[1];actions.orderUnits([second.id],OrderType.Move,30,24);
            wait(()=>second.tile.rx===30&&second.tile.ry===24,"Alternate product couldn't move after exit");
            open(A);wait(()=>!inside(first,A)&&A.factoryTrait.status===FactoryStatus.Idle,"Primary failed recovery after real gate sale");
            actions.orderUnits([first.id],OrderType.Move,21,19);wait(()=>first.tile.rx===21&&first.tile.ry===19,"First paid product didn't move");
            actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"COURIER",1);
            wait(()=>births.length===3,"Recovered primary failed subsequent paid delivery");
            wait(()=>!inside(units[2],A)&&A.factoryTrait.status===FactoryStatus.Idle,"Third product failed exit");
        }else if(kind==="both-blocked"){
            wait(()=>births.length===2,"Blocked alternate still should accept second paid unit");atBlockedSecond=read();
            wait(()=>q.status===QueueStatus.Ready,"Both crowded did not hold fully paid third ticket");
            held=read();for(let i=0;i<180;i++){
                const s=read();holdConsistent&&=s.births===2&&s.credits===held.credits&&s.queue.size===1&&s.queue.spent===100&&s.queue.progress===1&&s.queue.status===QueueStatus.Ready&&inside(first,A)&&inside(units[1],B);
                holdTicks++;tick();
            }
            open(B);wait(()=>births.length===3,"Third paid ticket not delivered after alternate actually opens");routed=read();
            if(inside(units[1],B))throw Error("Third output emitted before prior alternate product left factory");
            actions.orderUnits([units[1].id],OrderType.Move,30,24);wait(()=>units[1].tile.rx===30&&units[1].tile.ry===24,"Alternate product couldn't move");
            wait(()=>!inside(units[2],B)&&B.factoryTrait.status===FactoryStatus.Idle,"Third output couldn't exit alternate");
            open(A);wait(()=>!inside(first,A)&&A.factoryTrait.status===FactoryStatus.Idle,"Primary failed recovery after opening");
        }else{
            wait(()=>q.status===QueueStatus.Ready,"BuiltAt primary-only paid ticket never ready");held=read();
            for(let i=0;i<180;i++){
                const s=read();holdConsistent&&=s.births===1&&s.credits===held.credits&&s.queue.size===1&&s.queue.spent===100&&s.queue.progress===1&&s.queue.status===QueueStatus.Ready&&inside(first,A);
                holdTicks++;tick();
            }
            open(A);wait(()=>births.length===2,"Primary-only paid next ticket not delivered after gate opening");routed=read();
            actions.orderUnits([first.id],OrderType.Move,21,19);wait(()=>first.tile.rx===21&&first.tile.ry===19,"First output didn't move");
            wait(()=>!inside(units[1],A)&&A.factoryTrait.status===FactoryStatus.Idle,"Primary-only second output didn't exit");
        }
        step(60);
        return {initial,firstDelivery,held,holdTicks,holdConsistent,atBlockedSecond,routed,births,sales,primaryUnchanged,primaryChanges,physicalPositions:units.map(u=>positions.get(u.id)?.size??0),settled:read()};
    }finally{turns.dispose();game.dispose();}
}
