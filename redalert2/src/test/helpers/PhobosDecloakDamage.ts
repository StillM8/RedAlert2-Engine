import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {startBranchingCampaign} from "./BranchingCampaign";

export interface DecloakDamageConfig {
    flag?:string;stock?:boolean;npatch?:boolean;delay?:boolean;damage?:number;verses?:number;shield?:boolean;
    silentFire?:boolean;sonar?:boolean;followup?:boolean;sensor?:boolean;sw?:boolean;
}
export function decloakDamageBattle(cfg:DecloakDamageConfig={},resume?:Replay) {
    const def=`Strength=500
Armor=steel
Speed=6
ROT=15
Sight=12
Owner=Indigo,Ochre
Organic=no
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Cloakable=yes`;
    const overlay=new IniFile(`[General]
CloakDelay=0.04
[VehicleTypes]
1=HIDDEN
2=ORDINARY
3=SENSOR
[VAN]
${def}
Primary=Strike
[HIDDEN]
${def}
${cfg.shield?"ShieldType=Pool":""}
[ORDINARY]
${def}
Primary=OrdinaryStrike
[SENSOR]
Strength=500
Armor=steel
Speed=6
ROT=15
Sight=12
Owner=Indigo,Ochre
Organic=no
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
Sensors=yes
SensorsSight=2
[DEPOT]
Strength=4000
Sight=10
${cfg.sw?"SuperWeapon=Pulse":""}
[SuperWeaponTypes]
1=Pulse
[Pulse]
Type=GenericWarhead
Action=Custom
IsPowered=no
RechargeTime=1
SW.InitialReady=yes
DisableableFromShell=no
SW.AffectsHouse=enemies
SW.AffectsTarget=all
SW.Warhead=HitWH
SW.Damage=${cfg.damage??40}
SW.Deferment=0
[Strike]
Range=10
ROF=100
Damage=${cfg.damage??40}
FireOnce=yes
DecloakToFire=${cfg.silentFire?"no":"yes"}
Speed=${cfg.delay?10:100}
Projectile=${cfg.delay?"Slow":"Flash"}
Warhead=HitWH
[OrdinaryStrike]
Range=10
ROF=100
Damage=40
FireOnce=yes
Speed=100
Projectile=Flash
Warhead=OrdinaryWH
[Flash]
Inviso=yes
AG=yes
[Slow]
Arcing=yes
AG=yes
[Warheads]
80=HitWH
81=OrdinaryWH
[HitWH]
Verses=100%,100%,100%,100%,100%,100%,100%,${cfg.verses??100}%,100%,100%,100%
Versus.steel.ForceFire=yes
CellSpread=1
PercentAtMax=1
PreventScatter=yes
AllowZeroDamage=yes
${cfg.flag===undefined?"":"DecloakDamagedTargets="+cfg.flag}
${cfg.sonar?"Sonar.Duration=1":""}
[OrdinaryWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=1
PercentAtMax=1
PreventScatter=yes
[ShieldTypes]
0=Pool
[Pool]
Strength=80
Armor=steel`);
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,28,26")
        .replace("[Structures]","[Structures]\n1=Lead,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0")
        +"\n[Units]\n0=Lead,VAN,256,19,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"
        +"\n1=Guard,HIDDEN,256,23,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"
        +(cfg.followup?"\n2=Lead,ORDINARY,256,19,23,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":"")
        +(cfg.sensor?"\n3=Lead,SENSOR,256,19,25,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":""),
        {edition:cfg.stock?"none":"0.4.0.2",npatchEdition:cfg.npatch?"extended-169":"none",rulesOverlay:overlay,
        artOverlay:new IniFile("[HIDDEN]\nVoxel=yes\n[ORDINARY]\nVoxel=yes\n[SENSOR]\nVoxel=yes")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const objs=b.game.world.getAllObjects() as any[],attacker=objs.find(o=>o.name==="VAN"),victim=objs.find(o=>o.name==="HIDDEN"),
        ordinary=objs.find(o=>o.name==="ORDINARY"),sensor=objs.find(o=>o.name==="SENSOR");
    if(!attacker||!victim)throw Error("Missing authored cloak subjects");
    const events:{shots:{tick:number;name:string}[];damage:{tick:number;amount:number}[];impacts:{tick:number;name:string}[];cloak:{tick:number;name:string;active:boolean}[]}=
        {shots:[],damage:[],impacts:[],cloak:[]};
    b.game.events.subscribe(EventType.WeaponFire,e=>{if(e.gameObject===attacker||e.gameObject===ordinary)events.shots.push({tick:b.game.currentTick,name:e.weapon.rules.name});});
    b.game.events.subscribe(EventType.InflictDamage,e=>{if(e.target===victim)events.damage.push({tick:b.game.currentTick,amount:e.damageHitPoints});});
    b.game.events.subscribe(EventType.WarheadDetonate,e=>{if(["HitWH","OrdinaryWH"].includes(e.target?.rules?.name))events.impacts.push({tick:b.game.currentTick,name:e.target.rules.name});});
    b.game.events.subscribe(EventType.ObjectCloakChange,e=>{if(e.target===attacker||e.target===victim||e.target===ordinary)
        events.cloak.push({tick:b.game.currentTick,name:e.target.name,active:e.target.cloakableTrait.isCloaked()});});
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),hp:victim.healthTrait.getHitPoints(),
        shield:victim.phobosShieldTrait?.getHitPoints()??null,cloak:victim.cloakableTrait.captureState(),
        firingCloak:attacker.cloakableTrait.captureState(),sensorPos:sensor?[sensor.tile.rx,sensor.tile.ry]:null,
        sonar:victim.aresWarheadEffectTrait?.isRevealedBySonar?.()??false,
        inFlight:b.game.world.getAllObjects().filter(o=>o.name==="Slow").map(o=>o.id)});
    const until=(predicate:()=>boolean,max=200)=>{for(let i=0;i<max&&!predicate();i++)b.step();if(!predicate())throw Error("Authored condition timeout "+JSON.stringify(read()));};
    return {...b,read,events,until,
        ready(){until(()=>victim.cloakableTrait.isCloaked()&&attacker.cloakableTrait.isCloaked());return read();},
        hit(){b.actions.orderUnits([attacker.id],OrderType.ForceAttack,23,22);},
        pulse(){b.actions.activateSuperWeapon("Pulse",{rx:23,ry:22});},
        ordinaryHit(){if(!ordinary)throw Error("Missing ordinary shooter");b.actions.orderUnits([ordinary.id],OrderType.ForceAttack,23,22);},
        detect(){if(!sensor)throw Error("Missing sensor");b.actions.orderUnits([sensor.id],OrderType.Move,23,24);},
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
