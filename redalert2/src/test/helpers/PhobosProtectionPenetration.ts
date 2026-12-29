import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {startBranchingCampaign} from "./BranchingCampaign";

export interface PenetrationConfig {
    iron?:string;force?:string;stock?:boolean;npatch?:boolean;protection?:"iron"|"force"|"both"|"none";
    area?:boolean;delay?:boolean;duration?:number;verses?:number;damage?:number;effects?:"blocked"|"allowed";mindControl?:boolean;shield?:boolean;aiControl?:boolean;
}
export function protectionPenetrationBattle(cfg:PenetrationConfig={},resume?:Replay) {
    const duration=cfg.duration??120;
    const verses=Array(11).fill("100%");verses[7]=(cfg.verses??100)+"%";
    const target=`Strength=500
Armor=steel
Speed=5
Sight=5
Owner=Indigo,Ochre
Organic=no
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no`;
    const overlay=new IniFile(`[General]
ForceShieldDuration=${duration}
ForceShieldRadius=1
ForceShieldBlackoutDuration=0
[AudioVisual]
WeaponNullifyAnim=NULLFX
[CombatDamage]
IronCurtainDuration=${duration}
[BuildingTypes]
1=SUPPORT
2=FORT
[SUPPORT]
Strength=4000
Armor=steel
Owner=Indigo,Ochre
SuperWeapon=Iron
SuperWeapon2=Force
Sight=12
[FORT]
Strength=500
Armor=steel
Owner=Indigo,Ochre
Organic=no
Sight=6
[VehicleTypes]
1=TARGET
2=PLAIN
3=MCUSER
[TARGET]
${target}
${cfg.shield?"ShieldType=Pool":""}
[PLAIN]
${target}
${cfg.aiControl?"Primary=Piercer\nCanPassiveAquire=yes\nSight=12\nROT=15":""}
[VAN]
${cfg.aiControl?"Strength=500\nArmor=steel\nThreatPosed=20\nOrganic=no":""}
Primary=Piercer
ROT=15
Sight=12
CanPassiveAquire=no
[MCUSER]
${target}
Primary=Control
ROT=15
Sight=12
[DEPOT]
Strength=4000
[SuperWeaponTypes]
1=Iron
2=Force
[Iron]
Type=IronCurtain
Action=IronCurtain
IsPowered=no
RechargeTime=1
SW.InitialReady=yes
DisableableFromShell=no
SW.RequiresHouse=all
SW.RequiresTarget=all
[Force]
Type=ForceShield
Action=ForceShield
IsPowered=no
RechargeTime=1
SW.InitialReady=yes
DisableableFromShell=no
SW.Range=1
SW.AffectsHouse=owner
SW.AffectsTarget=buildings
SW.RequiresHouse=owner
SW.RequiresTarget=buildings
Protect.Duration=${duration}
Protect.PowerOutage=0
[Piercer]
Range=12
ROF=4
Damage=${cfg.damage??40}
FireOnce=yes
Speed=${cfg.delay?10:100}
Projectile=${cfg.delay?"Slow":"Flash"}
Warhead=HitWH
[Control]
Range=12
ROF=10
Damage=1
FireOnce=yes
Speed=100
Projectile=Flash
Warhead=ControlWH
[Flash]
Inviso=yes
AG=yes
[Slow]
Arcing=yes
AG=yes
[Animations]
0=HITFX
1=NULLFX
[Warheads]
80=HitWH
81=ControlWH
[HitWH]
Verses=${verses.join(",")}
Versus.steel.ForceFire=yes
AnimList=HITFX
CellSpread=${cfg.area?2.5:0}
PercentAtMax=1
AffectsOwner=yes
AffectsEnemies=yes
PreventScatter=yes
${cfg.iron===undefined?"":"PenetratesIronCurtain="+cfg.iron}
${cfg.force===undefined?"":"PenetratesForceShield="+cfg.force}
${cfg.effects?"AttachEffect.AttachTypes=SeparateEffect":""}
[ControlWH]
MindControl=yes
PenetratesIronCurtain=yes
PenetratesForceShield=yes
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[AttachEffectTypes]
0=SeparateEffect
[SeparateEffect]
Duration=60
FirepowerMultiplier=0.5
PenetratesIronCurtain=${cfg.effects==="allowed"?"yes":"no"}
PenetratesForceShield=${cfg.effects==="allowed"?"yes":"no"}
[ShieldTypes]
0=Pool
[Pool]
Strength=80
Armor=steel`);
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,28,26")
        .replace("[Structures]","[Structures]\n1=Lead,SUPPORT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0\n2=Lead,FORT,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0")+
        "\n[Units]\n0=Lead,VAN,256,19,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        "\n1=Guard,TARGET,256,22,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        "\n2=Guard,PLAIN,256,23,24,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        "\n3=Lead,MCUSER,256,19,23,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0",
        {edition:cfg.stock?"none":"0.4.0.2",npatchEdition:cfg.npatch?"extended-169":"none",rulesOverlay:overlay,
        artOverlay:new IniFile("[SUPPORT]\nFoundation=1x1\n[FORT]\nFoundation=1x1\n[TARGET]\nVoxel=yes\n[PLAIN]\nVoxel=yes\n[MCUSER]\nVoxel=yes\n[HITFX]\nNormalized=no\n[NULLFX]\nNormalized=no")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const objs=b.game.world.getAllObjects() as any[];
    const attacker=objs.find(o=>o.name==="VAN"),targetVehicle=objs.find(o=>o.name==="TARGET"),
        fort=objs.find(o=>o.name==="FORT"),plain=objs.find(o=>o.name==="PLAIN"),mc=objs.find(o=>o.name==="MCUSER");
    if(!attacker||!targetVehicle||!fort||!plain||!mc)throw Error("Missing authored protection subjects");
    const victim=cfg.protection==="force"?fort:targetVehicle;
    const subjects=[targetVehicle,fort,plain];
    const events:{shots:{tick:number;name:string}[];impacts:{tick:number;animation:string|null;name:string}[]}={shots:[],impacts:[]};
    b.game.events.subscribe(EventType.WeaponFire,e=>{if(e.gameObject===attacker||e.gameObject===mc||(cfg.aiControl&&e.gameObject===plain))events.shots.push({tick:b.game.currentTick,name:e.weapon.rules.name});});
    b.game.events.subscribe(EventType.WarheadDetonate,e=>{if(e.target?.rules?.name==="HitWH")events.impacts.push({tick:b.game.currentTick,name:e.target.rules.name,animation:e.explodeAnim??null});});
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),
        hp:subjects.map(o=>o.healthTrait.getHitPoints()),owners:subjects.map(o=>o.owner.name),
        destroyed:subjects.map(o=>o.isDestroyed),present:subjects.map(o=>b.game.world.hasObjectId(o.id)),
        protection:subjects.map(o=>o.invulnerableTrait.captureState()),active:subjects.map(o=>o.invulnerableTrait.isActive()),
        effects:subjects.map(o=>o.phobosInnateEffectTrait?.captureState().times.length??0),
        shield:subjects.map(o=>o.phobosShieldTrait?.getHitPoints()??null),
        linked:subjects.map(o=>o.mindControllableTrait?.getController()===mc),
        inFlight:b.game.world.getAllObjects().filter(o=>o.name==="Slow").map(o=>o.id)});
    const until=(predicate:()=>boolean,max=300)=>{for(let i=0;i<max&&!predicate();i++)b.step();if(!predicate())throw Error("Authored condition timeout "+JSON.stringify(read()));};
    return {...b,read,events,until,
        protect(kind:"iron"|"force"=cfg.protection==="force"?"force":"iron"){
            b.actions.activateSuperWeapon(kind==="iron"?"Iron":"Force",kind==="iron"?{rx:22,ry:22}:{rx:24,ry:22});
            until(()=>kind==="iron"?targetVehicle.invulnerableTrait.isIronCurtained():fort.invulnerableTrait.isForceShielded());
        },
        hit(which:0|1|2=cfg.protection==="force"?1:0){
            b.actions.orderUnits([attacker.id],OrderType.ForceAttack,subjects[which].id);
        },
        hitWait(which:0|1|2=cfg.protection==="force"?1:0){const n=events.impacts.length;b.actions.orderUnits([attacker.id],OrderType.ForceAttack,subjects[which].id);until(()=>events.impacts.length>n);},
        control(){b.actions.orderUnits([mc.id],OrderType.Attack,targetVehicle.id);},
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
