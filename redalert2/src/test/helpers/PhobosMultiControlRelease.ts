import {IniFile} from "@/data/IniFile";
import {OrderFactory} from "@/game/order/OrderFactory";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {startBranchingCampaign} from "./BranchingCampaign";

export interface MultiReleaseConfig {release?:string;stock?:boolean;single?:boolean;infinite?:boolean;permanent?:boolean;delay?:boolean;immune?:boolean;npatch?:boolean}
export function multiReleaseBattle(cfg:MultiReleaseConfig={},resume?:Replay){
    const weapon=cfg.single?"SingleControlAuthored":"MultipleMindControlAuthored";
    const ctrl=`Primary=${weapon}
Strength=500
ROT=15
Sight=12
Owner=Indigo,Ochre
CanPassiveAquire=no
CanRetaliate=no
${cfg.release===undefined?"":"MultiMindControl.ReleaseVictim="+cfg.release}`;
    const target=`Strength=500
Armor=steel
Speed=6
Sight=4
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Owner=Indigo,Ochre
CanPassiveAquire=no`;
    const overlay=new IniFile(`[BuildingTypes]
1=TOWER
[TOWER]
${ctrl}
[VAN]
${ctrl}
Speed=7
[VehicleTypes]
1=SUBJECT
2=IMMUNE
3=CLEANSER
[SUBJECT]
${target}
[IMMUNE]
${target}
ImmuneToPsionics=yes
[CLEANSER]
${target}
Primary=CleanPulse
ROT=15
Sight=12
[CleanPulse]
Range=12
ROF=1000
Damage=0
Speed=100
Projectile=Flash
Warhead=CleanWH
[${weapon}]
Range=12
ROF=8
Damage=3
FireOnce=yes
Speed=${cfg.delay?10:100}
Projectile=${cfg.delay?"Slow":"Flash"}
Warhead=ControlWH
[Flash]
Inviso=yes
AG=yes
[Slow]
Arcing=yes
AG=yes
[Warheads]
80=ControlWH
81=CleanWH
[CleanWH]
RemoveMindControl=yes
EffectsRequireDamage=no
AffectsOwner=yes
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[ControlWH]
MindControl=yes
MindControl.Permanent=${cfg.permanent?"yes":"no"}
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[DEPOT]
Strength=4000`);
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,28,26")
        .replace("[Structures]","[Structures]"+(cfg.infinite?"":"\n1=Lead,TOWER,256,18,20,0,None,0,0,1,Guard,0,0,0,0,0"))+
        "\n[Units]\n"+(cfg.infinite?"0=Lead,VAN,256,18,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n":"")+
        "1=Guard,SUBJECT,256,22,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n"+
        "2=Guard,SUBJECT,256,22,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n"+
        "3=Guard,SUBJECT,256,23,19,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n"+
        "4=Guard,SUBJECT,256,24,21,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n"+
        "5=Guard,"+(cfg.immune?"IMMUNE":"SUBJECT")+",256,26,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n"+
        "6=Lead,CLEANSER,256,19,23,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0",
        {edition:cfg.stock?"none":"0.4.0.2",npatchEdition:cfg.npatch?"extended-169":"none",rulesOverlay:overlay,artOverlay:new IniFile("[TOWER]\nFoundation=1x1\n[SUBJECT]\nVoxel=yes\n[IMMUNE]\nVoxel=yes\n[CLEANSER]\nVoxel=yes")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const objs=b.game.world.getAllObjects() as any[];
    const controller=objs.find(o=>o.name===(cfg.infinite?"VAN":"TOWER")),cleaner=objs.find(o=>o.name==="CLEANSER");
    const subjects=[[22,20],[22,22],[23,19],[24,21],[26,20]].map(([x,y])=>objs.find(o=>(o.name==="SUBJECT"||o.name==="IMMUNE")&&o.tile.rx===x&&o.tile.ry===y));
    if(!controller||!cleaner||subjects.some(o=>!o))throw Error("Missing authored finite controller subjects");
    const events:{changes:{index:number;owned:boolean;tick:number}[];shots:number[]}={changes:[],shots:[]};
    b.game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{
        const index=subjects.indexOf(e.target);
        if(index>=0)events.changes.push({index,owned:e.target.owner===b.local,tick:b.game.currentTick});
    });
    b.game.events.subscribe(EventType.WeaponFire,e=>{if(e.gameObject===controller)events.shots.push(b.game.currentTick);});
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),capacity:controller.mindControllerTrait.captureState().maxCapacity,
        roster:controller.mindControllerTrait.getTargets().map((o:any)=>subjects.indexOf(o)),controlled:subjects.map(o=>o.owner===b.local),
        linked:subjects.map(o=>o.mindControllableTrait?.getController()===controller),
        permanent:subjects.map(o=>o.mindControllableTrait?.isPermanent()??false),
        hp:subjects.map(o=>o.healthTrait.getHitPoints()),
        incoming:b.game.world.getAllObjects().filter(o=>o.name==="Slow").map((o:any)=>({id:o.id,state:o.state,target:subjects.indexOf(o.target?.obj)})).sort((a,c)=>a.id-c.id)});
    const capture=(index:number)=>b.actions.orderUnits([controller.id],OrderType.Attack,subjects[index].id);
    const until=(predicate:()=>boolean,max=300)=>{for(let i=0;i<max&&!predicate();i++)b.step();if(!predicate())throw Error("Authored condition timeout "+JSON.stringify(read()));};
    return {...b,read,events,capture,until,
        cleanse(index:number){b.actions.orderUnits([cleaner.id],OrderType.ForceAttack,subjects[index].id);},
        captureWait(index:number){capture(index);until(()=>subjects[index].owner===b.local);b.step(12);},
        canAttack(index:number){const order=new OrderFactory(b.game,b.game.map).create(OrderType.Attack).set(controller,b.game.createTarget(subjects[index],subjects[index].tile));return order.isValid()&&order.isAllowed();},
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
