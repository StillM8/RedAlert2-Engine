import {EventType} from "@/game/event/EventType";
import { IniFile } from "@/data/IniFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { OrderType } from "@/game/order/OrderType";
import { QueueType, QueueStatus } from "@/game/player/production/ProductionQueue";
import { Replay } from "@/network/gamestate/Replay";
import { captureWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { startBranchingCampaign } from "./BranchingCampaign";

export interface PlantConfig {
    stock?:boolean; npatch?:boolean; local?:number; different?:boolean; enemy?:boolean;
    amount?:string; factor?:string; targets?:string; secondPlant?:boolean; damaged?:boolean; demolition?:boolean;
}
export function plantEnhancerBattle(cfg: PlantConfig = {}, resume?:Replay) {
    const common = "Strength=500\nCost=100\nArmor=steel\nSight=8\nTechLevel=1\nOwner=Indigo,Ochre\nCapturable=yes";
    const overlay = new IniFile(`[General]
BuildSpeed=0.5
MaximumQueuedObjects=5
RefundPercent=50%
MinLowPowerProductionSpeed=0.5
MaxLowPowerProductionSpeed=0.5
[BuildingTypes]
1=PLANT
2=OTHER
3=AMPLIFIER
4=BOOSTER
5=WORKSHOP
6=YARD
[PLANT]
${common}
Power=101
[OTHER]
${common}
Power=21
[AMPLIFIER]
${common}
NeedsEngineer=yes
Adjacent=8
BuildCat=Power
PowerPlantEnhancer.PowerPlants=${cfg.targets??"PLANT"}
PowerPlantEnhancer.Factor=${cfg.factor??"1.5"}
PowerPlantEnhancer.Amount=${cfg.amount??"7"}
[BOOSTER]
${common}
PowerPlantEnhancer.PowerPlants=PLANT
PowerPlantEnhancer.Factor=2
PowerPlantEnhancer.Amount=10
[WORKSHOP]
${common}
Factory=InfantryType
Power=-150
[YARD]
${common}
Factory=BuildingType
ConstructionYard=yes
[VAN]
Primary=TestPulse
CanPassiveAquire=no
CanRetaliate=no
ROT=15
[TestPulse]
Range=12
Damage=1000
ROF=200
Projectile=Flash
Warhead=TestPulseWH
FireOnce=yes
[Flash]
Inviso=yes
AG=yes
[Warheads]
80=TestPulseWH
[TestPulseWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=yes
AffectsAllies=yes
[InfantryTypes]
1=WORKER
[WORKER]
Strength=70
Cost=500
Speed=6
Sight=5
TechLevel=1
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}`);
    const structures: string[]=[];
    const put=(owner:string,name:string,x:number,y:number,hp=256)=>structures.push(`${structures.length+1}=${owner},${name},${hp},${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`);
    put("Lead","PLANT",18,18,cfg.damaged?128:256);put("Lead","OTHER",18,20);put("Lead","WORKSHOP",20,18);put("Lead","YARD",20,20);
    if(cfg.secondPlant)put("Lead","PLANT",22,18);
    for(let n=0;n<(cfg.local??1);n++)put("Lead","AMPLIFIER",22+n,20);
    if(cfg.different)put("Lead","BOOSTER",24,20);
    put("Guard","PLANT",26,23);if(cfg.enemy)put("Guard","AMPLIFIER",23,22);
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("Credits=10","Credits=2000\nTechLevel=10")
        .replace("[Tags]","[Tags]\nPRODTAG=0,Start production,PROD")
        .replace("[Triggers]","[Triggers]\nPROD=Lead,<none>,Start production,0,1,1,1,0")
        .replace("[Events]","[Events]\nPROD=1,8,0,0")
        .replace("[Actions]","[Actions]\nPROD=1,3,0,Lead,0,0,0,0,0")
        .replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,28,26")
        .replace("[Structures]","[Structures]\n"+structures.join("\n"))
        .replace("20,22,1,Guard,0,PRIMARYTAG","22,22,1,Guard,0,None")
        +(cfg.demolition?"\n[Units]\n0=Lead,VAN,256,21,23,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":""),{
        edition:cfg.stock?"none":"0.4.0.2",npatchEdition:cfg.npatch?"extended-169":"none",rulesOverlay:overlay,
        artOverlay:new IniFile(["PLANT","OTHER","AMPLIFIER","BOOSTER","WORKSHOP","YARD"].map(x=>`[${x}]\nFoundation=1x1`).join("\n")+"\n[WORKER]")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(a=>({...a}));
    const enemy=b.game.getPlayerByHouseName("Guard");
    const objects=()=>b.game.world.getAllObjects() as any[];
    const owned=(name:string,owner=b.local)=>objects().filter(o=>o.name===name&&o.owner===owner);
    const workshop=b.local.production.getQueue(QueueType.Infantry),yard=b.local.production.getQueue(QueueType.Structures);
    const queue=(q:typeof workshop)=>q.getFirst()?{name:q.getFirst()!.rules.name,spent:q.getFirst()!.creditsSpent,
        progress:q.getFirst()!.progress,ready:q.status===QueueStatus.Ready}:null;
    const read=(withHash=true)=>({tick:b.game.currentTick,hash:withHash?b.game.getHash():0,credits:b.local.credits,
        power:b.local.powerTrait.debugGetState().power,drain:b.local.powerTrait.debugGetState().drain,low:b.local.powerTrait.isLowPower(),
        enemy:enemy.powerTrait.debugGetState().power,amps:owned("AMPLIFIER").map(o=>o.id),workers:owned("WORKER").map(o=>o.id),
        infantry:queue(workshop),structure:queue(yard)});
    const ownershipEvents:{what:string;power:number;enemy:number}[]=[];
    const observed=(what:string,o:any)=>{if(o.name==="AMPLIFIER")ownershipEvents.push({what,power:b.local.powerTrait.debugGetState().power,enemy:enemy.powerTrait.debugGetState().power});};
    b.game.events.subscribe(EventType.ObjectSpawn,e=>observed("appear",e.gameObject));
    b.game.events.subscribe(EventType.ObjectUnspawn,e=>observed("leave",e.gameObject));
    b.game.events.subscribe(EventType.ObjectOwnerChange,e=>observed("capture",e.target));
    const wait=(pred:()=>boolean)=>{for(let n=0;n<1200&&!pred();n++)b.step();if(!pred())throw Error("Authored power scenario timed out "+JSON.stringify(read()));};
    return {...b,read,wait,ownershipEvents,
        purchase(){b.actions.queueForProduction(QueueType.Structures,ObjectType.Building,"AMPLIFIER",1);},
        place(){b.actions.placeBuilding("AMPLIFIER",20,19);},
        train(){b.actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"WORKER",1);},
        sell(type="AMPLIFIER"){const obj=owned(type)[0];if(!obj)throw Error("No sale subject");b.actions.sellBuilding(obj.id);},
        demolish(type="AMPLIFIER"){
            const source=owned("VAN")[0],target=owned(type)[0];if(!source||!target)throw Error("Missing demolition subjects");
            b.actions.orderUnits([source.id],OrderType.ForceAttack,target.id);
        },
        capture(){const e=owned("MECHANIC").find(o=>o.tile.ry===22),target=owned("AMPLIFIER",enemy)[0];if(!e||!target)throw Error("No capture subjects");
            b.actions.orderUnits([e.id],OrderType.Capture,target.id);},
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
