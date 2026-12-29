import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {startBranchingCampaign} from "./BranchingCampaign";

export interface ControlRangeConfig {limit?:string; victimLimit?:string; stock?:boolean; permanent?:boolean; single?:boolean; foot?:boolean;}
export function controlRangeBattle(cfg:ControlRangeConfig={},resume?:Replay){
    const defs=new IniFile(`[VAN]
Primary=${cfg.single?"SingleCapture":"MultipleMindControlRange"}
Strength=500
Speed=7
ROT=15
Sight=12
CanPassiveAquire=no
${cfg.limit===undefined?"":"MindControlRangeLimit="+cfg.limit}
[InfantryTypes]
1=CONTROLLER
2=SUBJECTFOOT
[CONTROLLER]
Primary=${cfg.single?"SingleCapture":"MultipleMindControlRange"}
Strength=500
Speed=6
Sight=12
CanPassiveAquire=no
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Owner=Indigo,Ochre
${cfg.limit===undefined?"":"MindControlRangeLimit="+cfg.limit}
[SUBJECTFOOT]
Strength=500
Armor=steel
Speed=6
Sight=5
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Owner=Indigo,Ochre
CanPassiveAquire=no
${cfg.victimLimit===undefined?"":"MindControlRangeLimit="+cfg.victimLimit}
[VehicleTypes]
1=SUBJECT
[SUBJECT]
Strength=500
Armor=steel
Speed=7
ROT=15
Sight=5
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Owner=Indigo,Ochre
CanPassiveAquire=no
${cfg.victimLimit===undefined?"":"MindControlRangeLimit="+cfg.victimLimit}
[MultipleMindControlRange]
Range=12
ROF=8
Damage=1
Speed=100
Projectile=Flash
Warhead=ControlWH
[SingleCapture]
Range=12
ROF=8
Damage=1
Speed=100
Projectile=Flash
Warhead=ControlWH
[Flash]
Inviso=yes
AG=yes
[Warheads]
80=ControlWH
[ControlWH]
MindControl=yes
MindControl.Permanent=${cfg.permanent?"yes":"no"}
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[DEPOT]
Strength=4000`);
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,28,26")
        .replace("[Infantry]","[Infantry]"+(cfg.foot?
            "\n2=Lead,CONTROLLER,256,19,22,1,Guard,0,None,0,0,0,0"+
            "\n3=Guard,SUBJECTFOOT,256,22,22,1,Guard,0,None,0,0,0,0"+
            "\n4=Guard,SUBJECTFOOT,256,20,24,1,Guard,0,None,0,0,0,0"+
            "\n5=Guard,SUBJECTFOOT,256,28,22,1,Guard,0,None,0,0,0,0":""))+(cfg.foot?"":
        "\n[Units]\n0=Lead,VAN,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        "\n1=Guard,SUBJECT,256,22,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        "\n2=Guard,SUBJECT,256,20,24,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        "\n3=Guard,SUBJECT,256,28,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"),
        {edition:cfg.stock?"none":"0.4.0.2",rulesOverlay:defs,artOverlay:new IniFile("[SUBJECT]\nVoxel=yes\n[CONTROLLER]\n[SUBJECTFOOT]")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const objs=b.game.world.getAllObjects() as any[];
    const controller=objs.find(o=>o.name===(cfg.foot?"CONTROLLER":"VAN")),subjects=[22,20,28].map(x=>objs.find(o=>o.name===(cfg.foot?"SUBJECTFOOT":"SUBJECT")&&o.tile.rx===x));
    if(!controller||subjects.some(o=>!o))throw Error("Missing authored controller or victims");
    const distance=(o:any)=>{const a=controller.position.worldPosition,p=o.position.worldPosition;return Math.hypot(a.x-p.x,a.z-p.z);};
    const pos=(o:any)=>[o.position.worldPosition.x,o.position.worldPosition.z];
    const events:{captured:{id:number;tick:number;distance:number}[];released:{id:number;tick:number;distance:number;tile:number[]}[]}={captured:[],released:[]};
    b.game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{
        if(!subjects.includes(e.target))return;
        const obj=e.target,id=obj.id,tick=b.game.currentTick,d=distance(obj);
        if(obj.owner===b.local)events.captured.push({id,tick,distance:d});
        else if(e.prevOwner===b.local)events.released.push({id,tick,distance:d,tile:[obj.tile.rx,obj.tile.ry]});
    });
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),controlled:subjects.map(o=>o.owner===b.local),
        linked:subjects.map(o=>o.mindControllableTrait?.getController()===controller),
        permanent:subjects.map(o=>o.mindControllableTrait?.isPermanent()),
        ids:subjects.map(o=>o.id),roster:controller.mindControllerTrait.getTargets().map((o:any)=>o.id),
        distances:subjects.map(distance),positions:[controller,...subjects].map(pos),
        tiles:[controller,...subjects].map(o=>[o.tile.rx,o.tile.ry])});
    const capture=(i=0)=>b.actions.orderUnits([controller.id],OrderType.Attack,subjects[i].id);
    return {...b,controller,subjects,events,read,capture,
        moveSubject:(i:number,x:number,y:number)=>b.actions.orderUnits([subjects[i].id],OrderType.Move,x,y),
        moveController:(x:number,y:number)=>b.actions.orderUnits([controller.id],OrderType.Move,x,y),
        stopController:()=>b.actions.orderUnits([controller.id],OrderType.Stop),
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
