import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {startBranchingCampaign} from "./BranchingCampaign";

export interface DefaultDisguiseConfig {
    tag?:string;
    side?:boolean;
    stock?:boolean;
}
export function defaultDisguiseBattle(cfg:DefaultDisguiseConfig={},resume?:Replay) {
    const spyRules=`Strength=500
Armor=steel
CanDisguise=yes
PermaDisguise=yes
Primary=CopyLook
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Speed=6
Sight=5
Owner=Indigo,Ochre
Cost=160
TechLevel=1
Prerequisite=DEPOT
CanPassiveAquire=no`;
    const faceRules=`Strength=100
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Speed=4
Sight=4
Owner=Indigo,Ochre`;
    const overlay=new IniFile(`[General]
BuildSpeed=0.5
MaximumQueuedObjects=5
AlliedDisguise=FACE
SovietDisguise=FACE
InfantryBlinkDisguiseTime=12
DefaultMirageDisguises=PROP
${cfg.side?[ "[GDI]", "DefaultDisguise=SIDEFACE", "[Nod]", "DefaultDisguise=SIDENOD" ].join("\n"):""}
[InfantryTypes]
1=SPY
2=FACE
3=MODEL
4=TYPEFACE
5=SIDEFACE
6=SIDENOD
7=OTHERSPY
[SPY]
${spyRules}
${cfg.tag===undefined?"":"DefaultDisguise="+cfg.tag}
[OTHERSPY]
${spyRules}
DefaultDisguise=FACE
[FACE]
${faceRules}
[MODEL]
${faceRules}
[TYPEFACE]
${faceRules}
[SIDEFACE]
${faceRules}
[SIDENOD]
${faceRules}
[VehicleTypes]
1=MIRAGE
[MIRAGE]
Strength=500
CanDisguise=yes
DisguiseWhenStill=yes
DefaultDisguise=TYPEFACE
Speed=4
Sight=4
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Owner=Indigo,Ochre
[TerrainTypes]
0=PROP
[PROP]
Strength=100
Armor=wood
[VAN]
ROT=15
Primary=RevealLook
DetectDisguise=yes
CanPassiveAquire=no
Sight=9
[CopyLook]
Range=9
ROF=15
Damage=0
Speed=100
Projectile=Flash
Warhead=CopyWH
[RevealLook]
Range=9
ROF=600
Damage=0
Speed=100
Projectile=Flash
Warhead=RevealWH
[Flash]
Inviso=yes
AG=yes
[Warheads]
80=CopyWH
81=RevealWH
[CopyWH]
MakesDisguise=yes
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[RevealWH]
RemoveDisguise=yes
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=yes
EffectsRequireDamage=no
[DEPOT]
Factory=InfantryType
Strength=4000
Power=0
Cost=500`);
    const b=startBranchingCampaign(resume,undefined,1,s=>s
        .replace("Credits=10","Credits=1000\nTechLevel=10")
        .replace("[Tags]","[Tags]\nPRODTAG=0,Start production,PROD")
        .replace("[Triggers]","[Triggers]\nPROD=Lead,<none>,Enable production,0,1,1,1,0")
        .replace("[Events]","[Events]\nPROD=1,8,0,0")
        .replace("[Actions]","[Actions]\nPROD=1,3,0,Lead,0,0,0,0,0")
        .replace("[Structures]","[Structures]\n1=Lead,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0")
        .replace("[Infantry]","[Infantry]\n2=Guard,SPY,256,23,22,1,Guard,0,None,0,0,0,0\n3=Lead,SPY,256,23,21,1,Guard,0,None,0,0,0,0\n4=Lead,OTHERSPY,256,25,21,1,Guard,0,None,0,0,0,0\n5=Guard,MODEL,256,22,20,1,Guard,0,None,0,0,0,0")
        +"\n[Units]\n0=Lead,VAN,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n1=Guard,MIRAGE,256,24,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0",
        {edition:cfg.stock?"none":"0.4.0.2",rulesOverlay:overlay,artOverlay:new IniFile("[MIRAGE]\nVoxel=yes")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const objects=()=>b.game.world.getAllObjects() as any[];
    const ownStart=objects().find(o=>o.name==="SPY"&&o.owner===b.local);
    const enemy=objects().find(o=>o.name==="SPY"&&o.owner!==b.local),other=objects().find(o=>o.name==="OTHERSPY"),
        breaker=objects().find(o=>o.name==="VAN"),model=objects().find(o=>o.name==="MODEL"),
        mirage=objects().find(o=>o.name==="MIRAGE");
    if(!ownStart||!enemy||!other||!breaker||!model||!mirage)throw Error("Missing authored subjects");
    const queue=b.local.production.getQueue(QueueType.Infantry);
    const spies=()=>objects().filter(o=>o.name==="SPY"&&o.owner===b.local).sort((a,c)=>a.id-c.id);
    const startId=spies()[0].id;
    const events:{produced:number[];disguise:{id:number;name:string|null}[]}={produced:[],disguise:[]};
    b.game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target?.name==="SPY")events.produced.push(e.target.id);});
    b.game.events.subscribe(EventType.ObjectDisguiseChange,(e:any)=>{if(e.target.name==="SPY")events.disguise.push({id:e.target.id,name:e.target.disguiseTrait.getDisguise()?.rules.name??null});});
    function describe(o:any) {
        const d=o.disguiseTrait?.getDisguise(),state=o.disguiseTrait?.captureState();
        return {id:o.id,type:o.name,owner:o.owner.name,hp:o.healthTrait.getHitPoints(),
            disguise:d?.rules.name??null,disguiseOwner:d?.owner?.name??null,active:state?.active??false,
            cell:[o.tile.rx,o.tile.ry],cooldown:state?.cooldownTicks??null};
    }
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),credits:b.local.credits,
        queue:queue.getFirst()?{progress:queue.getFirst()!.progress,spent:queue.getFirst()!.creditsSpent,quantity:queue.getFirst()!.quantity}:null,
        owned:spies().map(describe),enemy:describe(enemy),other:describe(other),mirage:describe(mirage)});
    return {...b,read,events,startId,spies,
        produce(){if(!b.local.production.getAvailableObjects().some((o:any)=>o.name==="SPY"))throw Error("Authored spy unavailable: "+b.local.production.getAvailableObjects().map((o:any)=>o.name));b.actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SPY",1);},
        move(id:number,x:number,y:number){b.actions.orderUnits([id],OrderType.Move,x,y);},
        copy(id:number){b.actions.orderUnits([id],OrderType.ForceAttack,model.id);},
        reveal(id:number){b.actions.orderUnits([breaker.id],OrderType.ForceAttack,id);},
        until(predicate:()=>boolean,max=600){for(let i=0;i<max&&!predicate();i++)b.step();if(!predicate())throw Error("Authored condition timeout at "+b.game.currentTick+" "+JSON.stringify(read()));},
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
