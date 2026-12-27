import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {startBranchingCampaign} from "./BranchingCampaign";

export interface PenetrationConfig {
    blocked?:boolean;extraCarrier?:boolean;oneSeat?:boolean;twoRiders?:boolean;second?:boolean;lift?:boolean;iron?:string;force?:string;stock?:boolean;npatch?:boolean;protection?:"iron"|"force"|"both"|"none";
    area?:boolean;delay?:boolean;duration?:number;verses?:number;damage?:number;effects?:"blocked"|"allowed";mindControl?:boolean;shield?:boolean;
}
export function hiddenAreaBattle(cfg:PenetrationConfig={},resume?:Replay) {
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
[VAN]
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
    overlay.mergeWith(new IniFile(`[General]
FlightLevel=256
[Clear]
Foot=100%
Track=100%
Wheel=100%
Winged=100%
[AircraftTypes]
0=SKYLIFT
[SKYLIFT]
Strength=200
Armor=steel
Sight=12
Speed=16
ROT=10
Cost=800
Owner=Indigo,Ochre
Landable=yes
AirportBound=no
Carryall=yes
MovementZone=Fly
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
IsSelectableCombatant=yes
[TunnelTypes]
0=SharedNetwork
[SharedNetwork]
Passengers=2
MaxSize=2
[BuildingTypes]
3=EXIT
[FORT]
Tunnel=SharedNetwork
SizeLimit=2
[EXIT]
Tunnel=SharedNetwork
SizeLimit=2
Strength=500
Armor=steel
Owner=Indigo,Ochre
[VehicleTypes]
4=CARGO
5=CARRIER
[InfantryTypes]
1=RIDER
[RIDER]
Strength=100
Armor=steel
Owner=Indigo,Ochre
Size=1
Sight=4
Speed=6
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
[CARRIER]
${target}
Passengers=${cfg.oneSeat?1:2}
SizeLimit=2
Size=3
ROT=10
[CARGO]
${target}
Size=1
ROT=9`));
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("[Infantry]","[Infantry]\n2=Lead,RIDER,256,24,25,1,Guard,0,None,0,0,0,0"+(cfg.twoRiders?"\n3=Lead,RIDER,256,23,26,1,Guard,0,None,0,0,0,0":"")).replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,28,26")
        .replace("[Structures]","[Structures]\n1=Lead,SUPPORT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0\n2=Lead,FORT,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0"+(cfg.second?"\n3=Lead,EXIT,256,19,25,0,None,0,0,1,Guard,0,0,0,0,0":"")+(cfg.blocked?[-1,0,1].flatMap(dx=>[-1,0,1].filter(dy=>dx||dy).map(dy=>[25+dx,23+dy])).map(([x,y],i)=>"\n"+(10+i)+"=Guard,FORT,256,"+x+","+y+",0,None,0,0,1,Guard,0,0,0,0,0").join(""):""))+
        "\n[Units]\n0=Lead,VAN,256,19,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        "\n1=Guard,TARGET,256,22,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        "\n2=Guard,PLAIN,256,23,24,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        "\n4=Lead,CARGO,256,23,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        "\n5=Lead,CARRIER,256,25,23,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+(cfg.extraCarrier?"\n6=Lead,CARRIER,256,20,24,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":"")+
        "\n3=Lead,MCUSER,256,19,23,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+(cfg.lift?"\n[Aircraft]\n0=Lead,SKYLIFT,256,20,25,0,None,None,0,0,0,Guard,None,0":""),
        {edition:cfg.stock?"none":"0.4.0.2",npatchEdition:cfg.npatch?"extended-169":"none",rulesOverlay:overlay,
        artOverlay:new IniFile("[EXIT]\nFoundation=1x1\n[CARGO]\nVoxel=yes\n[CARRIER]\nVoxel=yes\n[SKYLIFT]\nVoxel=yes\n[RIDER]\n[SUPPORT]\nFoundation=1x1\n[FORT]\nFoundation=1x1\n[TARGET]\nVoxel=yes\n[PLAIN]\nVoxel=yes\n[MCUSER]\nVoxel=yes\n[HITFX]\nNormalized=no\n[NULLFX]\nNormalized=no")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const objs=b.game.world.getAllObjects() as any[];
    const attacker=objs.find(o=>o.name==="VAN"),targetVehicle=objs.find(o=>o.name==="TARGET"),
        fort=objs.find(o=>o.name==="FORT"),plain=objs.find(o=>o.name==="PLAIN"),mc=objs.find(o=>o.name==="MCUSER");
    if(!attacker||!targetVehicle||!fort||!plain||!mc)throw Error("Missing authored protection subjects");
    const victim=cfg.protection==="force"?fort:targetVehicle;
    const subjects=[targetVehicle,fort,plain];
    const events:{shots:{tick:number;name:string}[];impacts:{tick:number;animation:string|null;name:string}[]}={shots:[],impacts:[]};
    b.game.events.subscribe(EventType.WeaponFire,e=>{if(e.gameObject===attacker||e.gameObject===mc)events.shots.push({tick:b.game.currentTick,name:e.weapon.rules.name});});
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
    const cargo=objs.find(o=>o.name==="CARGO"),second=objs.find(o=>o.name==="EXIT"),
        carrier=objs.find(o=>o.name==="CARRIER"),rider=objs.find(o=>o.name==="RIDER"),lift=objs.find(o=>o.name==="SKYLIFT");
    if(!cargo||!carrier||!rider)throw Error("Missing hidden and ordinary transport subjects");
    const readUnit=(o:any)=>({id:o.id,owner:o.owner.name,own:o.owner.getOwnedObjects(true).includes(o),present:b.game.world.hasObjectId(o.id),spawned:o.isSpawned,
        dead:o.isDestroyed,hp:o.healthTrait.getHitPoints(),limbo:o.limboData?.inTransport===true,marker:o.limboData?.tunnelType??null,
        tile:[o.tile.rx,o.tile.ry],occupied:b.game.map.getObjectsOnTile(o.tile).includes(o),effects:o.phobosInnateEffectTrait?.captureState().times.length??0});
    const cargoRead=()=>({cargo:readUnit(cargo),rider:readUnit(rider),carrier:readUnit(carrier),
        roster:b.local.aresTunnelNetworksTrait.captureState(),ordinary:carrier.transportTrait.captureState(),lift:lift?.carryallTrait?.captureState()??null});
    const restore=(state:unknown)=>restoreWorldState(b.game,state,{strict:true,
        spawnObject:(o,t)=>b.game.restoreSpawnedObject(o,t),unspawnObject:o=>b.game.restoreUnspawnedObject(o)});

    const held=()=>({id:cargo.id,limbo:cargo.limboData?.tunnelType??null,own:b.local.getOwnedObjects(true).includes(cargo),spawned:cargo.isSpawned,dead:cargo.isDestroyed,
        cell:[cargo.tile.rx,cargo.tile.ry],roster:b.local.aresTunnelNetworksTrait?.captureState(),gate:fort.isSpawned&&!fort.isDestroyed,exit:!!second&&second.isSpawned&&!second.isDestroyed,
        fortHp:fort.healthTrait.getHitPoints(),charge:fort.invulnerableTrait.captureState(),hash:b.game.getHash()});
    return {...b,read,events,until,held,cargoRead,restore,
        boardCargo(){b.actions.orderUnits([cargo.id],OrderType.EnterTransport,carrier.id);until(()=>carrier.transportTrait.units.includes(cargo));b.step(4);},
        liftCargo(){b.actions.orderUnits([lift.id],OrderType.Carryall,cargo.id);until(()=>lift.carryallTrait.cargo===cargo,600);b.step(8);},
        releaseLift(){b.actions.orderUnits([lift.id],OrderType.Carryall,22,24);until(()=>cargo.isSpawned,600);b.step(12);},
        board(){b.actions.orderUnits([rider.id],OrderType.EnterTransport,carrier.id);until(()=>carrier.transportTrait.units.includes(rider));b.step(4);},
        unload(){b.actions.orderUnits([carrier.id],OrderType.DeploySelected);until(()=>rider.isSpawned);b.step(4);},
        hitCarrier(){b.actions.orderUnits([attacker.id],OrderType.ForceAttack,carrier.id);},

        enter(){until(()=>fort.tunnelTrait?.canEnter(cargo)===true);b.actions.orderUnits([cargo.id],OrderType.Occupy,fort.id);until(()=>!!cargo.limboData?.tunnelType);b.step(3);},
        eject(){b.actions.orderUnits([(second??fort).id],OrderType.DeploySelected);b.step(10);},
        protectFort(kind:"iron"|"force"){b.actions.activateSuperWeapon(kind==="iron"?"Iron":"Force",{rx:fort.tile.rx,ry:fort.tile.ry});until(()=>kind==="iron"?fort.invulnerableTrait.isIronCurtained():fort.invulnerableTrait.isForceShielded());},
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
