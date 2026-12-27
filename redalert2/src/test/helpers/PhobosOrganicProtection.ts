import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {startBranchingCampaign} from "./BranchingCampaign";

export interface OrganicProtectionConfig {
    kind?:"iron"|"force";target?:"infantry"|"organicVehicle"|"mechanical";
    ironGlobal?:string;forceGlobal?:string;ironType?:string;forceType?:string;
    ironKillGlobal?:string;forceKillGlobal?:string;ironKillType?:string;forceKillType?:string;
    stock?:boolean;npatch?:boolean;delay?:boolean;duration?:number;partial?:boolean;enemy?:boolean;buildingFilter?:boolean;shield?:boolean;
}
export function organicProtectionBattle(cfg:OrganicProtectionConfig={},resume?:Replay) {
    const kind=cfg.kind??"iron",type=cfg.target??"infantry",duration=cfg.duration??90;
    const optional=(key:string,v:string|undefined)=>v===undefined?"":key+"="+v;
    const effects=[optional("IronCurtain.Effect",cfg.ironType),optional("ForceShield.Effect",cfg.forceType),
        optional("IronCurtain.KillWarhead",cfg.ironKillType),optional("ForceShield.KillWarhead",cfg.forceKillType)].join("\n");
    const base=`Strength=500
Armor=steel
Speed=6
Owner=Indigo,Ochre
Sight=6
CanPassiveAquire=no
CanRetaliate=no
${cfg.shield?"ShieldType=Pool":""}`;
    const overlay=new IniFile(`[General]
ForceShieldDuration=${duration}
ForceShieldRadius=1
ForceShieldBlackoutDuration=0
[CombatDamage]
IronCurtainDuration=${duration}
C4Warhead=DefaultKill
${optional("IronCurtain.EffectOnOrganics",cfg.ironGlobal)}
${optional("ForceShield.EffectOnOrganics",cfg.forceGlobal)}
${optional("IronCurtain.KillOrganicsWarhead",cfg.ironKillGlobal)}
${optional("ForceShield.KillOrganicsWarhead",cfg.forceKillGlobal)}
[BuildingTypes]
1=SUPPORT
[SUPPORT]
Strength=4000
Armor=steel
Owner=Indigo,Ochre
SuperWeapon=Iron
SuperWeapon2=Force
Sight=12
[DEPOT]
Strength=4000
[InfantryTypes]
1=FOOT
[FOOT]
${base}
Organic=no
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
${effects}
[VehicleTypes]
1=BEAST
2=MACHINE
[BEAST]
${base}
Organic=yes
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
${effects}
[MACHINE]
${base}
Organic=no
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
${effects}
[VAN]
Strength=1000
Armor=steel
Speed=6
ROT=15
Sight=12
Primary=Strike
CanPassiveAquire=no
CanRetaliate=no
[Strike]
Range=12
ROF=100
Speed=${cfg.delay?10:100}
Damage=40
FireOnce=yes
Projectile=${cfg.delay?"Slow":"Flash"}
Warhead=HitWH
[Flash]
Inviso=yes
AG=yes
[Slow]
Arcing=yes
AG=yes
[Warheads]
80=HitWH
81=DefaultKill
82=GlobalKill
83=TypeKill
[HitWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=yes
AffectsAllies=yes
PreventScatter=yes
[DefaultKill]
Verses=0%,0%,0%,0%,0%,0%,0%,0%,0%,0%,0%
InfDeath=1
PreventScatter=yes
[GlobalKill]
Verses=0%,0%,0%,0%,0%,0%,0%,0%,0%,0%,0%
InfDeath=2
PreventScatter=yes
[TypeKill]
Verses=0%,0%,0%,0%,0%,0%,0%,0%,0%,0%,0%
InfDeath=3
PreventScatter=yes
[ShieldTypes]
0=Pool
[Pool]
Strength=80
Armor=steel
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
SW.AffectsTarget=${cfg.buildingFilter?"buildings":"infantry,units"}
SW.RequiresHouse=all
SW.RequiresTarget=all
Protect.Duration=${duration}
Protect.PowerOutage=0`);
    const house=cfg.enemy?"Guard":"Lead",health=cfg.partial?128:256;
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,28,26")
        .replace("[Structures]","[Structures]\n1=Lead,SUPPORT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0")
        .replace("[Infantry]",type==="infantry"?`[Infantry]\n2=${house},FOOT,${health},22,22,1,Guard,0,None,0,0,0,0`:"[Infantry]")
        +"\n[Units]\n0=Lead,VAN,256,19,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"
        +(type!=="infantry"?`\n1=${house},${type==="organicVehicle"?"BEAST":"MACHINE"},${health},22,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0`:""),
        {edition:cfg.stock?"none":"0.4.0.2",npatchEdition:cfg.npatch?"extended-169":"none",rulesOverlay:overlay,
        artOverlay:new IniFile("[SUPPORT]\nFoundation=1x1\n[FOOT]\n[BEAST]\nVoxel=yes\n[MACHINE]\nVoxel=yes")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const objs=b.game.world.getAllObjects() as any[],attacker=objs.find(o=>o.name==="VAN"),
        victim=objs.find(o=>o.name===(type==="infantry"?"FOOT":type==="organicVehicle"?"BEAST":"MACHINE"));
    if(!attacker||!victim)throw Error("Missing authored protection subjects");
    const events:{launches:number[];shots:number[];impacts:number[];damage:{tick:number;amount:number;source:string|null}[];deaths:{tick:number;death:number|null;source:string|null}[]}=
        {launches:[],shots:[],impacts:[],damage:[],deaths:[]};
    b.game.events.subscribe(EventType.SuperWeaponActivate,e=>{if(e.owner===b.local)events.launches.push(b.game.currentTick);});
    b.game.events.subscribe(EventType.WeaponFire,e=>{if(e.gameObject===attacker)events.shots.push(b.game.currentTick);});
    b.game.events.subscribe(EventType.WarheadDetonate,e=>{if(e.target?.rules?.name==="HitWH")events.impacts.push(b.game.currentTick);});
    b.game.events.subscribe(EventType.InflictDamage,e=>{if(e.target===victim)events.damage.push({tick:b.game.currentTick,amount:e.damageHitPoints,source:e.attacker?.player?.name??null});});
    b.game.events.subscribe(EventType.ObjectDestroy,e=>{if(e.target===victim)events.deaths.push({tick:b.game.currentTick,death:victim.infDeathType??null,source:e.attackerInfo?.player?.name??null});});
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),hp:victim.healthTrait.getHitPoints(),shield:victim.phobosShieldTrait?.getHitPoints()??null,active:victim.invulnerableTrait.isActive(),
        protection:victim.invulnerableTrait.captureState(),destroyed:victim.isDestroyed,present:b.game.world.hasObjectId(victim.id),
        death:victim.infDeathType??null,inFlight:b.game.world.getAllObjects().filter(o=>o.name==="Slow").map(o=>o.id)});
    const until=(predicate:()=>boolean,max=200)=>{for(let i=0;i<max&&!predicate();i++)b.step();if(!predicate())throw Error("Authored condition timeout "+JSON.stringify(read()));};
    return {...b,read,events,until,
        activate(){b.actions.activateSuperWeapon(kind==="iron"?"Iron":"Force",{rx:22,ry:22});},
        hit(){b.actions.orderUnits([attacker.id],OrderType.ForceAttack,victim.id);},
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
