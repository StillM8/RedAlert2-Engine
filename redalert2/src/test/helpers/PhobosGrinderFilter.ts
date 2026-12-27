import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {EnterRecyclerTask} from "@/game/gameobject/task/EnterRecyclerTask";
import {OccupyOrder} from "@/game/order/OccupyOrder";
import {PointerType} from "@/engine/type/PointerType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {startBranchingCampaign} from "./BranchingCampaign";

export interface GrinderConfig {
    stock?:boolean;npatch?:boolean;type?:"SCOUT"|"TRACK";allow?:string;deny?:string;owner?:string;reverse?:boolean;enemy?:boolean;transferDuringApproach?:boolean;transferOnEntry?:boolean;
}
export function grinderFilterBattle(cfg:GrinderConfig={}){
    const type=cfg.type??"SCOUT",vehicle=type==="TRACK",productType=vehicle?ObjectType.Vehicle:ObjectType.Infantry,queueType=vehicle?QueueType.Vehicles:QueueType.Infantry;
    const overlay=new IniFile(`[General]
BuildSpeed=0.15
MaximumQueuedObjects=5
RefundPercent=50%
[BuildingTypes]
1=FIELD
2=WORKSHOP
3=RECYCLER
[DEPOT]
Strength=3000
[FIELD]
Factory=UnitType
WeaponsFactory=yes
Strength=300
Power=100
Sight=10
Cost=100
Owner=Indigo,Ochre
[WORKSHOP]
Factory=InfantryType
Strength=300
Power=100
Sight=10
Cost=100
Owner=Indigo,Ochre
[RECYCLER]
Grinding=yes
Grinding.AllowOwner=${cfg.owner??"yes"}
Grinding.AllowTypes=${cfg.allow??""}
Grinding.DisallowTypes=${cfg.deny??""}
ReverseEngineersVictims=${cfg.reverse?"yes":"no"}
Strength=500
Sight=12
Power=100
Cost=100
Owner=Indigo,Ochre
Capturable=yes
[VehicleTypes]
1=TRACK
[TRACK]
Strength=300
Cost=240
TechLevel=1
Owner=Indigo,Ochre
Speed=8
ROT=8
Sight=6
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
CanBeReversed=yes
ReversedAs=TRACK
[InfantryTypes]
1=SCOUT
[SCOUT]
Strength=100
Cost=200
TechLevel=1
Owner=Indigo,Ochre
Speed=7
Sight=6
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
CanBeReversed=yes
ReversedAs=SCOUT
[Clear]
Track=100%
Wheel=100%`);
    const tag=cfg.transferDuringApproach?"GRINDTAG":"None";
    const b=startBranchingCampaign(undefined,undefined,1,s=>s.replace("Credits=10","Credits=1000\nTechLevel=10")
        .replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,29,27")
        .replace("[Tags]","[Tags]\nPRODTAG=0,Start production,PROD"+(cfg.transferDuringApproach?"\nGRINDTAG=0,Grinder handover,TRANSFER":""))
        .replace("[Triggers]","[Triggers]\nPROD=Lead,<none>,Start production,0,1,1,1,0"+(cfg.transferDuringApproach?"\nTRANSFER=Lead,<none>,Grinder handover,0,1,1,1,0":""))
        .replace("[Events]","[Events]\nPROD=1,8,0,0"+(cfg.transferDuringApproach?"\nTRANSFER=1,13,0,5":""))
        .replace("[Actions]","[Actions]\nPROD=1,3,0,Lead,0,0,0,0,0"+(cfg.transferDuringApproach?"\nTRANSFER=1,14,0,Guard,0,0,0,0,0":""))
        .replace("[Structures]","[Structures]\n1=Lead,FIELD,256,23,18,0,None,0,0,1,Guard,0,0,0,0,0\n2=Lead,WORKSHOP,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0\n3="+(cfg.enemy?"Guard":"Lead")+",RECYCLER,256,21,23,0,"+tag+",0,0,1,Guard,0,0,0,0,0"),{
        edition:cfg.stock?"none":"0.4.0.2",npatchEdition:cfg.npatch?"extended-169":"none",rulesOverlay:overlay,
        artOverlay:new IniFile("[FIELD]\nFoundation=3x2\n[WORKSHOP]\nFoundation=1x1\n[RECYCLER]\nFoundation=2x2\n[SCOUT]\n[TRACK]\nVoxel=yes")});
    const objects=()=>b.game.world.getAllObjects() as any[];
    const target=objects().find(o=>o.name==="RECYCLER"),factory=objects().find(o=>o.name==="FIELD"),victim=()=>objects().find(o=>o.name===type&&o.owner===b.local);
    let id:number|undefined,paid:number|undefined;
    const events:{sold:number[];recycle:number[];plans:string[];entry:number[];owner:{tick:number;house:string}[]}={sold:[],recycle:[],plans:[],entry:[],owner:[]};
    b.game.events.subscribe(EventType.EnterObject,e=>{
        if(e.target!==target||e.source.id!==id)return;
        events.entry.push(e.source.id);
        // Deliberately exercise a synchronous authorized game event change
        // between the existing entry eligibility test and its callback.
        if(cfg.transferOnEntry)b.game.changeObjectOwner(target,b.game.getPlayerByHouseName("Guard"));
    });
    b.game.events.subscribe(EventType.ObjectOwnerChange,e=>{if(e.target===target)events.owner.push({tick:b.game.currentTick,house:target.owner.name});});
    b.game.events.subscribe(EventType.ObjectSell,e=>{if(e.target.id===id)events.sold.push(e.target.id);});
    b.game.events.subscribe(EventType.UnitRecycle,e=>{if(e.target.id===id)events.recycle.push(e.target.id);});
    b.game.events.subscribe(EventType.AresReverseEngineering,e=>{events.plans.push(e.kind);});
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),credits:b.local.credits,id,paid,present:!!victim(),cell:victim()?[victim().tile.rx,victim().tile.ry]:null,
        targetPresent:!!target.isSpawned&&!target.isDestroyed,owner:target.owner.name,inside:!!victim()&&b.game.map.tileOccupation.isTileOccupiedBy(victim().tile,target),plan:b.local.production.hasReverseEngineeredPlan(type),events:{sold:[...events.sold],recycle:[...events.recycle],plans:[...events.plans],entry:[...events.entry],owner:[...events.owner]}});
    const wait=(p:()=>boolean,max=650)=>{for(let n=0;n<max&&!p();n++)b.step();if(!p())throw Error("Authored grinder condition failed "+JSON.stringify(read()));};
    return {...b,read,
        buy(){b.actions.queueForProduction(queueType,productType,type,1);wait(()=>!!victim()&&(!vehicle||!factory.factoryTrait.deliveringUnit));id=victim().id;paid=victim().purchaseValue;},
        cursor(){const order=new OccupyOrder(b.game);order.set(victim(),b.game.createTarget(target,target.tile));return {valid:order.isValid(),allowed:order.isAllowed(),pointer:PointerType[order.getPointerType(false)]};},
        enter(){b.actions.orderUnits([id!],OrderType.Occupy,target.id);},
        enterStale(){const task=new EnterRecyclerTask(b.game,target);const eligible=task.isAllowed(victim());victim().unitOrderTrait.addTask(task);return eligible;},
        finish(){let sawInside=false,moved=false;const first=victim()?.tile;
            for(let i=0;i<300;i++){b.step();const u=victim();if(u){moved ||= u.tile!==first;sawInside ||= b.game.map.tileOccupation.isTileOccupiedBy(u.tile,target);}}
            return {...read(),sawInside,moved};}
    };
}
