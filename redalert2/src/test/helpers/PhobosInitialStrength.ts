import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {startBranchingCampaign} from "./BranchingCampaign";

export type InitialProduct="SCOUT"|"TRACK"|"FORT";
export interface InitialStrengthConfig {product?:InitialProduct;strength?:string;stock?:boolean;npatch?:boolean;}
export function initialStrengthBattle(cfg:InitialStrengthConfig={},resume?:Replay) {
    const product=cfg.product??"SCOUT";
    const init=(name:InitialProduct)=>name===product&&cfg.strength!==undefined?"InitialStrength="+cfg.strength:"";
    const overlay=new IniFile(`[General]
BuildSpeed=0.5
MaximumQueuedObjects=5
[InfantryTypes]
1=SCOUT
[SCOUT]
Strength=500
${init("SCOUT")}
Armor=steel
Owner=Indigo,Ochre
Cost=160
TechLevel=1
Prerequisite=DEPOT
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Speed=6
Sight=5
CanPassiveAquire=no
[VehicleTypes]
1=TRACK
[TRACK]
Strength=500
${init("TRACK")}
Armor=steel
Owner=Indigo,Ochre
Cost=160
TechLevel=1
Prerequisite=MOTOR
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Speed=6
Sight=5
CanPassiveAquire=no
[VAN]
Strength=4000
Armor=steel
Primary=Probe
CanPassiveAquire=no
CanRetaliate=no
Sight=12
ROT=15
[Probe]
Range=12
ROF=100
Speed=100
Damage=25
FireOnce=yes
Projectile=Flash
Warhead=ProbeWH
[Flash]
Inviso=yes
AG=yes
[Warheads]
80=ProbeWH
[Clear]
Track=100%
Wheel=100%
[ProbeWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=yes
AffectsAllies=yes
PreventScatter=yes
[BuildingTypes]
1=MOTOR
2=YARD
3=FORT
[DEPOT]
Factory=InfantryType
Strength=4000
Power=0
Cost=500
[MOTOR]
Factory=UnitType
WeaponsFactory=yes
Strength=4000
Armor=steel
Owner=Indigo,Ochre
Power=0
Cost=500
Sight=5
[YARD]
Factory=BuildingType
ConstructionYard=yes
BaseNormal=yes
Strength=4000
Armor=steel
Owner=Indigo,Ochre
Cost=500
Power=0
Sight=12
[FORT]
Strength=500
${init("FORT")}
Armor=steel
Owner=Indigo,Ochre
Cost=160
TechLevel=1
Prerequisite=YARD
BuildCat=Tech
Adjacent=5
Power=0
Sight=5`);
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("Credits=10","Credits=1000\nTechLevel=10")
        .replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,28,27")
        .replace("[Tags]","[Tags]\nPRODTAG=0,Start production,PROD")
        .replace("[Triggers]","[Triggers]\nPROD=Lead,<none>,Enable production,0,1,1,1,0")
        .replace("[Events]","[Events]\nPROD=1,8,0,0")
        .replace("[Actions]","[Actions]\nPROD=1,3,0,Lead,0,0,0,0,0")
        .replace("[Structures]","[Structures]\n1=Lead,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0"
            +"\n2=Lead,MOTOR,256,21,18,0,None,0,0,1,Guard,0,0,0,0,0"
            +"\n3=Lead,YARD,256,18,21,0,None,0,0,1,Guard,0,0,0,0,0"
            +"\n4=Guard,FORT,128,26,24,0,None,0,0,1,Guard,0,0,0,0,0"
            +"\n5=Guard,FORT,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0")
        .replace("[Infantry]","[Infantry]\n2=Guard,SCOUT,128,26,23,1,Guard,0,None,0,0,0,0\n3=Guard,SCOUT,256,27,23,1,Guard,0,None,0,0,0,0")
        +"\n[Units]\n0=Lead,VAN,256,19,23,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"
        +"\n1=Guard,TRACK,128,26,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"
        +"\n2=Guard,TRACK,256,27,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0",
        {edition:cfg.stock?"none":"0.4.0.2",npatchEdition:cfg.npatch?"extended-169":"none",rulesOverlay:overlay,
        artOverlay:new IniFile("[MOTOR]\nFoundation=3x3\n[YARD]\nFoundation=1x1\n[FORT]\nFoundation=1x1\n[SCOUT]\n[TRACK]\nVoxel=yes")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const objects=()=>b.game.world.getAllObjects() as any[];
    const owned=()=>objects().filter(o=>o.name===product&&o.owner===b.local).sort((a,c)=>a.id-c.id);
    const mapSubjects=objects().filter(o=>o.name===product&&o.owner!==b.local).sort((a,c)=>a.tile.rx-c.tile.rx);
    const shooter=objects().find(o=>o.name==="VAN"&&o.owner===b.local);
    if(!shooter||mapSubjects.length!==2)throw Error("Missing authored map strength subjects");
    const queueType=product==="SCOUT"?QueueType.Infantry:product==="TRACK"?QueueType.Vehicles:QueueType.Structures;
    const objectType=product==="SCOUT"?ObjectType.Infantry:product==="TRACK"?ObjectType.Vehicle:ObjectType.Building;
    const queue=b.local.production.getQueue(queueType);
    const describe=(o:any)=>({id:o.id,hp:o.healthTrait.getHitPoints(),max:o.healthTrait.getMaxHitPoints(),projected:o.healthTrait.getProjectedHitPoints(),
        owner:o.owner.name,cell:[o.tile.rx,o.tile.ry],destroyed:o.isDestroyed});
    const events:{produced:{id:number;hp:number;max:number;projected:number}[];hits:{tick:number;amount:number}[]}={produced:[],hits:[]};
    b.game.events.subscribe(EventType.FactoryProduceUnit,e=>{if(e.target.name===product&&e.target.owner===b.local)events.produced.push({id:e.target.id,hp:e.target.healthTrait.getHitPoints(),max:e.target.healthTrait.getMaxHitPoints(),projected:e.target.healthTrait.getProjectedHitPoints()});});
    b.game.events.subscribe(EventType.BuildingPlace,e=>{if(e.target.name===product&&e.target.owner===b.local)events.produced.push({id:e.target.id,hp:e.target.healthTrait.getHitPoints(),max:e.target.healthTrait.getMaxHitPoints(),projected:e.target.healthTrait.getProjectedHitPoints()});});
    b.game.events.subscribe(EventType.InflictDamage,e=>{if(e.target.name===product&&e.target.owner===b.local)events.hits.push({tick:b.game.currentTick,amount:e.damageHitPoints});});
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),credits:b.local.credits,
        queue:queue.getFirst()?{status:queue.status,progress:queue.getFirst()!.progress,spent:queue.getFirst()!.creditsSpent,quantity:queue.getFirst()!.quantity}:null,
        placed:owned().map(describe),map:mapSubjects.map(describe)});
    const until=(predicate:()=>boolean,max=600)=>{for(let i=0;i<max&&!predicate();i++)b.step();if(!predicate())throw Error("Authored condition timeout "+JSON.stringify(read()));};
    return {...b,read,events,until,
        ready(){b.step(3);if(!b.local.production.getAvailableObjects().some((o:any)=>o.name===product))throw Error("Authored paid item not available: "+product);},
        purchase(){b.actions.queueForProduction(queueType,objectType,product,1);},
        waitReady(){if(product==="FORT")until(()=>queue.status===QueueStatus.Ready);else until(()=>owned().length===1);return read();},
        place(){if(product!=="FORT")throw Error("Wrong product");b.actions.placeBuilding(product,20,20);},
        damage(){const o=owned()[0];if(!o)throw Error("No paid object");b.actions.orderUnits([shooter.id],OrderType.ForceAttack,o.id);},
        move(x=23,y=21){const o=owned()[0];if(!o||product==="FORT")throw Error("No mobile paid object");b.actions.orderUnits([o.id],OrderType.Move,x,y);},
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
