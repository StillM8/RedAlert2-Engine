import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {FactoryType} from "@/game/rules/TechnoRules";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {startBranchingCampaign} from "./BranchingCampaign";

export interface FactoryBonusConfig {
    factories?:("NORM"|"AUX")[];product?:"WORKER"|"TRACK";flag?:string|null;extraCategory?:boolean;stock?:boolean;npatch?:boolean;ares?:boolean;capture?:"AUX"|"NORM";
}
export function factoryBonusBattle(cfg:FactoryBonusConfig={},resume?:Replay) {
    const factories=cfg.factories??["NORM","AUX"],vehicle=cfg.product==="TRACK";
    const productName=vehicle?"TRACK":"WORKER",factoryType=vehicle?FactoryType.UnitType:FactoryType.InfantryType;
    const queueType=vehicle?QueueType.Vehicles:QueueType.Infantry,objectType=vehicle?ObjectType.Vehicle:ObjectType.Infantry;
    const definition=`Factory=${vehicle?"UnitType":"InfantryType"}
Strength=500
Armor=steel
Owner=Indigo,Ochre
Cost=200
Power=100
Sight=8
Capturable=yes
NeedsEngineer=yes`;
    const overlay=new IniFile(`[General]
BuildSpeed=1
MultipleFactory=0.5
MaximumQueuedObjects=5
RefundPercent=50%
[BuildingTypes]
1=NORM
2=AUX
3=MOTOR
[NORM]
${definition}
[AUX]
${definition}
${cfg.flag===undefined?"ExcludeFromMultipleFactoryBonus=yes":cfg.flag===null?"":"ExcludeFromMultipleFactoryBonus="+cfg.flag}
[MOTOR]
Factory=UnitType
Strength=500
Owner=Indigo,Ochre
Power=100
${vehicle?"Naval=yes":""}
ExcludeFromMultipleFactoryBonus=yes
[DEPOT]
Strength=4000
[InfantryTypes]
1=WORKER
2=PIONEER
[WORKER]
Strength=200
Armor=steel
Cost=500
Speed=7
Sight=5
TechLevel=1
Owner=Indigo,Ochre
BuildTimeMultiplier=1
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
${cfg.ares?"BuildTime.Speed=0.5\nBuildTime.Cost=1000\nBuildTime.MultipleFactory=0.5":""}
[VehicleTypes]
1=TRACK
[TRACK]
Strength=200
Armor=steel
Cost=500
Speed=7
Sight=5
TechLevel=1
Owner=Indigo,Ochre
BuildTimeMultiplier=1
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
${cfg.ares?"BuildTime.Speed=0.5\nBuildTime.Cost=1000\nBuildTime.MultipleFactory=0.5":""}
[PIONEER]
Strength=100
Speed=6
Sight=10
Engineer=yes
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}`);
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("Credits=10","Credits=2000\nTechLevel=10")
        .replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,28,26")
        .replace("[Tags]","[Tags]\nPRODTAG=0,Start production,PROD")
        .replace("[Triggers]","[Triggers]\nPROD=Lead,<none>,Enable production,0,1,1,1,0")
        .replace("[Events]","[Events]\nPROD=1,8,0,0")
        .replace("[Actions]","[Actions]\nPROD=1,3,0,Lead,0,0,0,0,0")
        .replace("[Structures]","[Structures]"+factories.map((f,i)=>`\n${i+1}=Lead,${f},256,${18+i*2},18,0,None,0,0,1,Guard,0,0,0,0,0`).join("")
            +(cfg.capture?`\n8=Guard,${cfg.capture},256,24,22,0,None,0,0,1,Guard,0,0,0,0,0`:"")
            +(cfg.extraCategory?"\n9=Lead,MOTOR,256,24,20,0,None,0,0,1,Guard,0,0,0,0,0":""))
        .replace("[Infantry]",cfg.capture?"[Infantry]\n2=Lead,PIONEER,256,23,22,1,Guard,0,None,0,0,0,0":"[Infantry]"),
        {edition:cfg.stock?"none":"0.4.0.2",npatchEdition:cfg.npatch?"extended-169":"none",rulesOverlay:overlay,
        artOverlay:new IniFile("[NORM]\nFoundation=1x1\n[AUX]\nFoundation=1x1\n[MOTOR]\nFoundation=1x1\n[WORKER]\n[PIONEER]\n[TRACK]\nVoxel=yes")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const objects=()=>b.game.world.getAllObjects() as any[];
    const owned=()=>objects().filter(o=>["NORM","AUX"].includes(o.name)&&o.owner===b.local).sort((a,c)=>a.id-c.id);
    const product=()=>objects().filter(o=>o.name===productName&&o.owner===b.local);
    const pioneer=objects().find(o=>o.name==="PIONEER"),capture=objects().find(o=>o.name===cfg.capture&&o.owner!==b.local);
    const queue=b.local.production.getQueue(queueType);
    const events:{produced:{tick:number;id:number;cell:number[]}[]}={produced:[]};
    b.game.events.subscribe(EventType.FactoryProduceUnit,e=>{if(e.target.name===productName&&e.target.owner===b.local)
        events.produced.push({tick:b.game.currentTick,id:e.target.id,cell:[e.target.tile.rx,e.target.tile.ry]});});
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),credits:b.local.credits,
        count:b.local.production.getFactoryCount(factoryType),otherCount:b.local.production.getFactoryCount(vehicle?FactoryType.NavalUnitType:FactoryType.UnitType),primary:b.local.production.getPrimaryFactory(factoryType)?.id??null,
        queue:queue.getFirst()?{progress:queue.getFirst()!.progress,spent:queue.getFirst()!.creditsSpent,price:queue.getFirst()!.creditsEach}:null,
        factories:owned().map(o=>({id:o.id,name:o.name,cell:[o.tile.rx,o.tile.ry]})),products:product().map(o=>({id:o.id,cell:[o.tile.rx,o.tile.ry]}))});
    const until=(predicate:()=>boolean,max=1400)=>{for(let i=0;i<max&&!predicate();i++)b.step();if(!predicate())throw Error("Authored condition timeout "+JSON.stringify(read()));};
    return {...b,read,events,until,
        ready(){b.step(3);if(!b.local.production.getAvailableObjects().some((o:any)=>o.name===productName))throw Error("Authored item unavailable");return read();},
        purchase(){b.actions.queueForProduction(queueType,objectType,productName,1);},
        setPrimary(name:"NORM"|"AUX"){const o=owned().find(c=>c.name===name);if(!o)throw Error("Missing primary subject");b.actions.orderUnits([o.id],OrderType.Deploy,o.id);},
        sell(name:"NORM"|"AUX"){const o=owned().find(c=>c.name===name);if(!o)throw Error("Missing sale subject");b.actions.sellBuilding(o.id);},
        capture(){if(!pioneer||!capture)throw Error("Missing capture subjects");b.actions.orderUnits([pioneer.id],OrderType.Capture,capture.id);},
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
