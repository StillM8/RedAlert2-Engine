import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {CombatantSidebarModel} from "@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel";
import {resolveSidebarItemTooltipText} from "@/gui/screen/game/TooltipTextResolver";
import {startBranchingCampaign} from "./BranchingCampaign";

export type Item="SCOUT"|"WORKER"|"STEEL"|"ORGAN"|"LAB"|"WALL"|"PLANE";
export interface PlantFilterConfig {
    stock?:boolean; npatch?:boolean; allow?:string; deny?:string; multiplier?:string;
    plants?:number; ordinary?:boolean; enemy?:boolean; plantFlag?:string; secondaryAllow?:string; secondaryDeny?:string;
}
const itemTypes:Record<Item,[ObjectType,QueueType]> = {
    SCOUT:[ObjectType.Infantry,QueueType.Infantry],WORKER:[ObjectType.Infantry,QueueType.Infantry],
    STEEL:[ObjectType.Vehicle,QueueType.Vehicles],ORGAN:[ObjectType.Vehicle,QueueType.Vehicles],
    LAB:[ObjectType.Building,QueueType.Structures],WALL:[ObjectType.Building,QueueType.Armory],PLANE:[ObjectType.Aircraft,QueueType.Aircrafts]
};
export function factoryPlantFilterBattle(cfg:PlantFilterConfig={},resume?:Replay){
    const common="Strength=200\nCost=200\nSight=8\nTechLevel=1\nOwner=Indigo,Ochre";
    const modifier=cfg.multiplier===undefined?"":"FactoryPlant.Multiplier="+cfg.multiplier;
    const plant="Strength=200\nCost=100\nSight=6\nCapturable=yes\nNeedsEngineer=yes\nOwner=Indigo,Ochre";
    const infantry=`${common}
${modifier}
Speed=7
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no`;
    const vehicle=`${common}
${modifier}
Speed=8
ROT=8
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no`;
    const overlay=new IniFile(`[General]
BuildSpeed=0.15
MaximumQueuedObjects=5
RefundPercent=50%
[BuildingTypes]
1=YARD
2=WORKSHOP
3=FIELD
4=FILTER
5=NORMAL
6=LAB
7=WALL
[DEPOT]
Strength=4000
[YARD]
${common}
ConstructionYard=yes
Factory=BuildingType
Power=100
[WORKSHOP]
${common}
Factory=InfantryType
[FIELD]
${common}
Factory=UnitType
WeaponsFactory=yes
[FILTER]
${plant}
FactoryPlant=${cfg.plantFlag??"yes"}
InfantryCostBonus=0.5
UnitsCostBonus=0.5
AircraftCostBonus=0.5
BuildingsCostBonus=0.5
DefensesCostBonus=0.5
FactoryPlant.AllowTypes=${cfg.allow??"SCOUT,STEEL,ORGAN,LAB"}
FactoryPlant.DisallowTypes=${cfg.deny??""}
[NORMAL]
${plant}
FactoryPlant=yes
InfantryCostBonus=0.6
UnitsCostBonus=0.6
AircraftCostBonus=0.6
BuildingsCostBonus=0.6
DefensesCostBonus=0.6
FactoryPlant.AllowTypes=${cfg.secondaryAllow??""}
FactoryPlant.DisallowTypes=${cfg.secondaryDeny??""}
[LAB]
${common}
${modifier}
BuildCat=Tech
Adjacent=5
[WALL]
${common}
${modifier}
BuildCat=Combat
Adjacent=5
[InfantryTypes]
1=SCOUT
2=WORKER
[SCOUT]
UiName=SCOUT
${infantry}
[WORKER]
UiName=WORKER
${infantry}
[VehicleTypes]
1=STEEL
2=ORGAN
[STEEL]
UiName=STEEL
${vehicle}
[ORGAN]
UiName=ORGAN
${vehicle}
Organic=yes
[AircraftTypes]
0=PLANE
[PLANE]
${common}
${modifier}
AirportBound=no
MovementZone=Fly
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
[Clear]
Track=100%
Wheel=100%`);
    const structures:string[]=[];
    const put=(owner:string,name:string,x:number,y:number)=>structures.push(`${structures.length+1}=${owner},${name},256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`);
    put("Lead","YARD",18,21);put("Lead","WORKSHOP",18,18);put("Lead","FIELD",23,18);
    for(let i=0;i<(cfg.plants??1);i++)put("Lead","FILTER",18+i,23);
    if(cfg.ordinary)put("Lead","NORMAL",20,23);
    if(cfg.enemy)put("Guard","FILTER",24,25);
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("Credits=10","Credits=5000\nTechLevel=10")
        .replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,29,27")
        .replace("[Tags]","[Tags]\nPRODTAG=0,Start production,PROD")
        .replace("[Triggers]","[Triggers]\nPROD=Lead,<none>,Start production,0,1,1,1,0")
        .replace("[Events]","[Events]\nPROD=1,8,0,0")
        .replace("[Actions]","[Actions]\nPROD=1,3,0,Lead,0,0,0,0,0")
        .replace("[Structures]","[Structures]\n"+structures.join("\n"))
        .replace("20,22,1,Guard,0,PRIMARYTAG","23,25,1,Guard,0,None"),{
        edition:cfg.stock?"none":"0.4.0.2",npatchEdition:cfg.npatch?"extended-169":"none",rulesOverlay:overlay,
        artOverlay:new IniFile("[YARD]\nFoundation=1x1\n[WORKSHOP]\nFoundation=1x1\n[FIELD]\nFoundation=3x2\n[FILTER]\nFoundation=1x1\n[NORMAL]\nFoundation=1x1\n[LAB]\nFoundation=1x1\n[WALL]\nFoundation=1x1\n[SCOUT]\n[WORKER]\n[STEEL]\nVoxel=yes\n[ORGAN]\nVoxel=yes\n[PLANE]")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(a=>({...a}));
    const enemy=b.game.getPlayerByHouseName("Guard");
    const objects=()=>b.game.world.getAllObjects() as any[];
    const owned=(name:string,owner=b.local)=>objects().filter(o=>o.name===name&&o.owner===owner);
    const model=new CombatantSidebarModel(b.local,b.game),enemyModel=new CombatantSidebarModel(enemy,b.game);
    const ids=Object.keys(itemTypes) as Item[];
    const rule=(name:Item)=>b.game.rules.getObject(name,itemTypes[name][0]);
    const quotes=(m=model)=>Object.fromEntries(ids.map(name=>[name,m.computePurchaseCost(rule(name))])) as Record<Item,number>;
    const tooltip=(name:Item)=>resolveSidebarItemTooltipText({target:{rules:rule(name)}},model,{get:(name:string)=>name});
    const read=(hash=true)=>({tick:b.game.currentTick,hash:hash?b.game.getHash():0,credits:b.local.credits,
        quotes:quotes(),enemyQuotes:quotes(enemyModel),filters:owned("FILTER").map(o=>o.id),
        items:ids.flatMap(name=>owned(name).map(o=>({name,id:o.id,paid:o.purchaseValue,cell:[o.tile.rx,o.tile.ry]}))),
        queues:b.local.production.getAllQueues().map(q=>q.getAll().map(i=>({name:i.rules.name,price:i.creditsEach,spent:i.creditsSpent,progress:i.progress})))});
    const wait=(pred:()=>boolean,max=900)=>{for(let n=0;n<max&&!pred();n++)b.step();if(!pred())throw Error("Authored price scenario timed out "+JSON.stringify(read()));};
    return {...b,read,wait,tooltip,
        purchase(name:Item){const [type,queue]=itemTypes[name];b.actions.queueForProduction(queue,type,name,1);},
        place(name:"LAB"|"WALL"){const q=b.local.production.getQueue(itemTypes[name][1]);wait(()=>q.status===QueueStatus.Ready);b.actions.placeBuilding(name,19,21);},
        sell(type="FILTER"){const o=owned(type)[0];if(!o)throw Error("No sale subject");b.actions.sellBuilding(o.id);},
        refund(name:Item){return b.game.sellTrait.computeRefundValue(owned(name)[0]);},
        capture(){const e=owned("MECHANIC").find(o=>o.tile.ry===25),target=owned("FILTER",enemy)[0];if(!e||!target)throw Error("No capture subjects");b.actions.orderUnits([e.id],OrderType.Capture,target.id);},
        produced(name:Item,count=1){return owned(name).length===count;},
        waitDelivered(name:Item){const f=owned("FIELD")[0];wait(()=>owned(name).length===1&&!f.factoryTrait.deliveringUnit);},
        move(name:Item){const o=owned(name)[0];if(!o)throw Error("No move subject");b.actions.orderUnits([o.id],OrderType.Move,25,23);},
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
