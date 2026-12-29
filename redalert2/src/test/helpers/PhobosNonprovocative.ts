import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {RadarEventType} from "@/game/rules/general/RadarRules";
import {startBranchingCampaign} from "./BranchingCampaign";

export interface NonprovocativeConfig {
    flag?:string;stock?:boolean;npatch?:boolean;kind?:"defender"|"building"|"miner";
    trigger?:6|38|44;delay?:boolean;retaliate?:boolean;malicious?:string;followup?:boolean;
}
export function nonprovocativeBattle(cfg:NonprovocativeConfig={},resume?:Replay) {
    const kind=cfg.kind??"defender",trigger=cfg.trigger??6;
    const target=`Strength=500
Armor=steel
Speed=5
Sight=10
ROT=15
Owner=Indigo,Ochre
Organic=no
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no`;
    const overlay=new IniFile(`[BuildingTypes]
1=FORT
[FORT]
Strength=500
Armor=steel
Owner=Indigo,Ochre
Sight=6
[VehicleTypes]
1=DEFENDER
2=MINER
3=ORDINARY
[DEFENDER]
${target}
Primary=Response
CanPassiveAquire=no
CanRetaliate=${cfg.retaliate===false?"no":"yes"}
[MINER]
${target}
Harvester=yes
Storage=20
[VAN]
${target}
Primary=Strike
CanRetaliate=no
[ORDINARY]
${target}
Primary=OrdinaryStrike
CanRetaliate=no
[DEPOT]
Strength=4000
[Strike]
Range=10
ROF=100
Damage=40
FireOnce=yes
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
Warhead=ReturnWH
[Response]
Range=10
ROF=100
Damage=25
FireOnce=yes
Speed=100
Projectile=Flash
Warhead=ReturnWH
[Flash]
Inviso=yes
AG=yes
[Slow]
Arcing=yes
AG=yes
[Warheads]
80=HitWH
81=ReturnWH
[HitWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
PreventScatter=yes
${cfg.flag===undefined?"":"Nonprovocative="+cfg.flag}
${cfg.malicious===undefined?"":"Malicious="+cfg.malicious}
[ReturnWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
PreventScatter=yes`);
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("0=Guard,DEPOT,256,22,22","0=Guard,DEPOT,256,28,26")
        .replace("[Structures]",`[Structures]\n1=Lead,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0${kind==="building"?"\n2=Guard,FORT,256,22,22,0,HITTAG,0,0,1,Guard,0,0,0,0,0":""}`)
        .replace("[VariableNames]","[VariableNames]\n20=HitObserved,0")
        .replace("[Tags]","[Tags]\nHITTAG=0,Observed target,HIT")
        .replace("[Triggers]","[Triggers]\nHIT=Lead,<none>,Observe actual hit,0,1,1,1,0")
        .replace("[Events]",`[Events]\nHIT=1,${trigger},0,${trigger===44?"Lead":0}`)
        .replace("[Actions]","[Actions]\nHIT=1,56,0,20,0,0,0,0,0")
        +"\n[Units]\n0=Lead,VAN,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"
        +(kind==="building"?"":`\n1=Guard,${kind==="miner"?"MINER":"DEFENDER"},256,22,22,192,Guard,HITTAG,0,-1,0,0,0,-1,None,None,None,0`)
        +(cfg.followup?"\n2=Lead,ORDINARY,256,19,23,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":""),
        {edition:cfg.stock?"none":"0.4.0.2",npatchEdition:cfg.npatch?"extended-169":"none",rulesOverlay:overlay,
        artOverlay:new IniFile("[FORT]\nFoundation=1x1\n[DEFENDER]\nVoxel=yes\n[MINER]\nVoxel=yes\n[ORDINARY]\nVoxel=yes")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const objs=b.game.world.getAllObjects() as any[];
    const attacker=objs.find(o=>o.name==="VAN"),victim=objs.find(o=>o.name===(kind==="building"?"FORT":kind==="miner"?"MINER":"DEFENDER"));
    const ordinary=objs.find(o=>o.name==="ORDINARY");
    if(!attacker||!victim)throw Error("Missing authored attack subjects");
    const events:{shots:{tick:number;name:string}[];damage:{tick:number;amount:number}[];attacked:number[];radar:{tick:number;type:RadarEventType}[]}=
        {shots:[],damage:[],attacked:[],radar:[]};
    b.game.events.subscribe(EventType.WeaponFire,e=>{if(e.gameObject===attacker||e.gameObject===victim||e.gameObject===ordinary)events.shots.push({tick:b.game.currentTick,name:e.weapon.rules.name});});
    b.game.events.subscribe(EventType.InflictDamage,e=>{if(e.target===victim)events.damage.push({tick:b.game.currentTick,amount:e.damageHitPoints});});
    b.game.events.subscribe(EventType.ObjectAttacked,e=>{if(e.target===victim)events.attacked.push(b.game.currentTick);});
    b.game.events.subscribe(EventType.RadarEvent,e=>{if(e.target===victim.owner&&[RadarEventType.BaseUnderAttack,RadarEventType.HarvesterUnderAttack].includes(e.radarEventType))
        events.radar.push({tick:b.game.currentTick,type:e.radarEventType});});
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),hp:[attacker.healthTrait.getHitPoints(),victim.healthTrait.getHitPoints()],
        ordinaryHP:ordinary?.healthTrait.getHitPoints()??null,positions:[attacker,victim].map(o=>[o.tile.rx,o.tile.ry]),observed:b.game.triggers.getLocalVariable("20"),
        attackState:victim.attackTrait?.captureState()??null,
        inFlight:b.game.world.getAllObjects().filter(o=>o.name==="Slow").map(o=>o.id)});
    const until=(predicate:()=>boolean,max=150)=>{for(let i=0;i<max&&!predicate();i++)b.step();if(!predicate())throw Error("Authored condition timeout "+JSON.stringify(read()));};
    return {...b,read,events,until,attacker,victim,
        hit(){b.actions.orderUnits([attacker.id],OrderType.Attack,victim.id);},
        ordinaryHit(){if(!ordinary)throw Error("Missing ordinary followup");b.actions.orderUnits([ordinary.id],OrderType.Attack,victim.id);},
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
