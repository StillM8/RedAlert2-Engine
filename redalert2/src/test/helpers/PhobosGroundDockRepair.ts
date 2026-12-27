import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {startBranchingCampaign} from "./BranchingCampaign";

export interface DockRepairConfig {
    stock?:boolean;npatch?:boolean;discount?:boolean;credits?:number;authored?:boolean;secondary?:boolean;depotTags?:string;
    rate?:string;step?:string;percent?:string;useCost?:string;
}
export function groundDockRepairBattle(cfg:DockRepairConfig={}){
    const property=(key:string,value:string|undefined,otherwise:string)=>key+"="+(value??otherwise);
    const overlay=new IniFile(`[General]
BuildSpeed=0.15
MaximumQueuedObjects=5
RefundPercent=50%
URepairRate=0.02
RepairStep=10
RepairPercent=0.5
[BuildingTypes]
1=FIELD
2=PLANT
3=GUARDPOST
4=BASEDOCK
[DEPOT]
UnitRepair=yes
NumberOfDocks=1
Cost=750
Power=100
Sight=12
${cfg.authored===false?"":cfg.depotTags??[property("Units.RepairRate",cfg.rate,"0.01"),property("Units.RepairStep",cfg.step,"25"),property("Units.RepairPercent",cfg.percent,"0.6"),property("Units.UseRepairCost",cfg.useCost,"yes")].join("\n")}
[BASEDOCK]
UnitRepair=yes
NumberOfDocks=1
Cost=750
Power=100
Sight=12
Strength=200
Owner=Indigo,Ochre
[FIELD]
Factory=UnitType
WeaponsFactory=yes
Strength=300
Cost=200
Power=20
Sight=12
Owner=Indigo,Ochre
[PLANT]
FactoryPlant=yes
UnitsCostBonus=0.5
Strength=100
Cost=100
Owner=Indigo,Ochre
Sight=6
[GUARDPOST]
Strength=3000
Owner=Indigo,Ochre
Sight=4
[VehicleTypes]
1=MAINTVAN
[MAINTVAN]
Strength=300
Cost=240
Armor=steel
TechLevel=1
Owner=Indigo,Ochre
Speed=8
ROT=8
Dock=DEPOT,BASEDOCK
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[VAN]
Strength=3000
Armor=steel
Sight=12
ROT=15
Primary=Probe
CanPassiveAquire=no
CanRetaliate=no
[Probe]
Range=12
Damage=100
ROF=300
Projectile=Flash
Warhead=ProbeWH
FireOnce=yes
[Flash]
Inviso=yes
AG=yes
[Warheads]
80=ProbeWH
[ProbeWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=yes
AffectsAllies=yes
PreventScatter=yes
[Clear]
Track=100%
Wheel=100%`);
    const b=startBranchingCampaign(undefined,undefined,1,s=>s.replace("Credits=10",`Credits=${cfg.credits??1000}\nTechLevel=10`)
        .replace("0=Guard,DEPOT,256,22,22","0=Guard,GUARDPOST,256,29,27")
        .replace("[Tags]","[Tags]\nPRODTAG=0,Start production,PROD")
        .replace("[Triggers]","[Triggers]\nPROD=Lead,<none>,Start production,0,1,1,1,0")
        .replace("[Events]","[Events]\nPROD=1,8,0,0")
        .replace("[Actions]","[Actions]\nPROD=1,3,0,Lead,0,0,0,0,0")
        .replace("[Structures]","[Structures]\n1=Lead,"+(cfg.secondary?"BASEDOCK":"DEPOT")+",256,21,22,0,None,0,0,1,Guard,0,0,0,0,0\n2=Lead,FIELD,256,23,18,0,None,0,0,1,Guard,0,0,0,0,0"
            +(cfg.secondary?"\n4=Lead,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0":"")
            +(cfg.discount===false?"":"\n3=Lead,PLANT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0"))
        +"\n[Units]\n0=Lead,VAN,256,18,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0",{
        edition:cfg.stock?"none":"0.4.0.2",npatchEdition:cfg.npatch?"extended-169":"none",rulesOverlay:overlay,
        artOverlay:new IniFile("[DEPOT]\nFoundation=4x3\nDockingOffset0=-768,0,0\n[BASEDOCK]\nFoundation=4x3\nDockingOffset0=-768,0,0\n[FIELD]\nFoundation=3x2\n[GUARDPOST]\nFoundation=1x1\n[PLANT]\nFoundation=1x1\n[MAINTVAN]\nVoxel=yes")});
    const objects=()=>b.game.world.getAllObjects() as any[];
    const owned=(name:string)=>objects().find(x=>x.name===name&&x.owner===b.local);
    const vehicle=()=>owned("MAINTVAN"),depot=owned(cfg.secondary?"BASEDOCK":"DEPOT"),source=owned("VAN"),factory=owned("FIELD");
    const read=()=>({tick:b.game.currentTick,credits:b.local.credits,health:vehicle()?.healthTrait.getHitPoints()??null,
        price:vehicle()?.purchaseValue??null,docked:vehicle()?depot.dockTrait.isDocked(vehicle()):false,
        cell:vehicle()?[vehicle().tile.rx,vehicle().tile.ry]:null,dock:[depot.dockTrait.getDockTile(0).rx,depot.dockTrait.getDockTile(0).ry]});
    const wait=(p:()=>boolean,max=650)=>{for(let n=0;n<max&&!p();n++)b.step();if(!p())throw Error("Authored real dock condition failed "+JSON.stringify(read()));};
    return {...b,read,wait,
        buy(){b.actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"MAINTVAN",1);wait(()=>!!vehicle()&&!factory.factoryTrait.deliveringUnit);},
        damage(){b.actions.orderUnits([source.id],OrderType.ForceAttack,vehicle().id);wait(()=>vehicle().healthTrait.getHitPoints()===200);},
        dock(){b.actions.orderUnits([vehicle().id],OrderType.Dock,depot.id);wait(()=>depot.dockTrait.isDocked(vehicle()));},
        trace(n:number){const result=[];for(let i=0;i<n;i++){b.step();result.push(read());}return result;},
    };
}
