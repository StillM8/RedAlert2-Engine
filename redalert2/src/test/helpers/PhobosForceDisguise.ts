import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {startBranchingCampaign} from "./BranchingCampaign";

export interface ForceDisguiseConfig {
    slot?:string;stock?:boolean;npatch?:boolean;plain?:boolean;blocked?:boolean;blockedPrimary?:boolean;delay?:boolean;
}
export function forceDisguiseBattle(cfg:ForceDisguiseConfig={},resume?:Replay) {
    const overlay=new IniFile(`[General]
AlliedDisguise=FACE
SovietDisguise=FACE
[InfantryTypes]
1=SPY
2=FACE
[SPY]
Strength=500
Armor=steel
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Speed=6
Sight=5
CanDisguise=${cfg.plain?"no":"yes"}
PermaDisguise=${cfg.plain?"no":"yes"}
DefaultDisguise=FACE
CanPassiveAquire=no
[FACE]
Strength=100
Armor=steel
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Speed=6
Sight=5
[VehicleTypes]
1=BREAKER
[VAN]
Strength=1000
Armor=steel
Speed=6
ROT=15
Sight=12
DetectDisguise=yes
DetectDisguiseRange=8
Primary=Main
Secondary=Alternate
CanPassiveAquire=no
CanRetaliate=no
${cfg.slot===undefined?"":"ForceWeapon.Disguised="+cfg.slot}
[BREAKER]
Strength=1000
Armor=steel
Speed=6
ROT=15
Sight=12
DetectDisguise=yes
Owner=Indigo,Ochre
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Primary=RemoveLook
CanPassiveAquire=no
CanRetaliate=no
[Main]
Range=10
ROF=4
Damage=10
Speed=${cfg.delay?10:100}
FireOnce=yes
Projectile=${cfg.delay?"ShotA":"Flash"}
Warhead=MainWH
[Alternate]
Range=10
ROF=4
Damage=40
Speed=${cfg.delay?10:100}
FireOnce=yes
Projectile=${cfg.delay?"ShotB":"Flash"}
Warhead=AlternateWH
[RemoveLook]
Range=10
ROF=20
Damage=0
Speed=100
Projectile=Flash
FireOnce=yes
Warhead=RemoveWH
[Flash]
Inviso=yes
AG=yes
[ShotA]
Arcing=yes
AG=yes
[ShotB]
Arcing=yes
AG=yes
[Warheads]
80=MainWH
81=AlternateWH
82=RemoveWH
[MainWH]
Verses=100%,100%,100%,100%,100%,100%,100%,${cfg.blockedPrimary?0:100}%,100%,100%,100%
PreventScatter=yes
[AlternateWH]
Verses=100%,100%,100%,100%,100%,100%,100%,${cfg.blocked?0:100}%,100%,100%,100%
PreventScatter=yes
[RemoveWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
RemoveDisguise=yes
AllowZeroDamage=yes
PreventScatter=yes
[DEPOT]
Strength=4000`);
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,28,26")
        .replace("[Infantry]","[Infantry]\n2=Guard,SPY,256,23,22,1,Guard,0,None,0,0,0,0")
        +"\n[Units]\n0=Lead,VAN,256,19,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"
        +"\n1=Lead,BREAKER,256,19,23,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0",
        {edition:cfg.stock?"none":"0.4.0.2",npatchEdition:cfg.npatch?"extended-169":"none",rulesOverlay:overlay,
        artOverlay:new IniFile("[SPY]\n[FACE]\n[BREAKER]\nVoxel=yes")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const objs=b.game.world.getAllObjects() as any[],shooter=objs.find(o=>o.name==="VAN"),target=objs.find(o=>o.name==="SPY"),breaker=objs.find(o=>o.name==="BREAKER");
    if(!shooter||!target||!breaker)throw Error("Missing authored forced weapon subjects");
    const events:{shots:{tick:number;name:string}[];damage:{tick:number;amount:number}[];impacts:string[]}={shots:[],damage:[],impacts:[]};
    b.game.events.subscribe(EventType.WeaponFire,e=>{if(e.gameObject===shooter||e.gameObject===breaker)events.shots.push({tick:b.game.currentTick,name:e.weapon.rules.name});});
    b.game.events.subscribe(EventType.InflictDamage,e=>{if(e.target===target)events.damage.push({tick:b.game.currentTick,amount:e.damageHitPoints});});
    b.game.events.subscribe(EventType.WarheadDetonate,e=>{if(["MainWH","AlternateWH","RemoveWH"].includes(e.target?.rules?.name))events.impacts.push(e.target.rules.name);});
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),hp:target.healthTrait.getHitPoints(),
        disguise:target.disguiseTrait?.isDisguised()??false,detected:!!b.local.sharedDetectDisguiseTrait?.has(target),
        appearance:target.disguiseTrait?.getDisguise()?.rules?.name??null,shooterState:shooter.attackTrait.captureState(),
        projectiles:b.game.world.getAllObjects().filter(o=>o.name==="ShotA"||o.name==="ShotB").map(o=>({id:o.id,name:o.name}))});
    const until=(predicate:()=>boolean,max=180)=>{for(let i=0;i<max&&!predicate();i++)b.step();if(!predicate())throw Error("Authored condition timeout "+JSON.stringify(read()));};
    return {...b,read,events,until,
        hit(){b.actions.orderUnits([shooter.id],OrderType.Attack,target.id);},
        remove(){b.actions.orderUnits([breaker.id],OrderType.ForceAttack,target.id);},
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
