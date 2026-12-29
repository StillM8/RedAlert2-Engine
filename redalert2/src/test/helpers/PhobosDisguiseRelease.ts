import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {startBranchingCampaign} from "./BranchingCampaign";
import {EventType} from "@/game/event/EventType";

export interface DisguiseConfig {
    stock?:boolean; disabled?:boolean; area?:boolean; splash?:boolean; target?:"own"|"enemy"|"mirage";
    noOwner?:boolean; noEnemies?:boolean; delay?:boolean; shield?:boolean; penetrate?:boolean;
    bodyVerses?:number;shieldVerses?:number;requireVerses?:boolean;
}
export function disguiseReleaseBattle(cfg:DisguiseConfig={},resume?:Replay){
    const verses=Array(11).fill("100%");verses[3]=(cfg.shieldVerses??100)+"%";verses[7]=(cfg.bodyVerses??100)+"%";
    const overlay=new IniFile(`[General]
AlliedDisguise=FACE
SovietDisguise=FACE
InfantryBlinkDisguiseTime=12
DefaultMirageDisguises=PROP
[InfantryTypes]
1=SPY
2=FACE
3=MASK
[SPY]
Strength=500
Armor=steel
CanDisguise=yes
PermaDisguise=yes
Primary=CopyLook
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Speed=5
Sight=4
Owner=Indigo,Ochre
CanPassiveAquire=no
${cfg.shield?"ShieldType=Barrier":""}
[FACE]
Strength=100
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Speed=5
Sight=4
Owner=Indigo,Ochre
[MASK]
Strength=100
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Speed=5
Sight=4
Owner=Indigo,Ochre
[VehicleTypes]
1=MIRAGE
[MIRAGE]
Strength=500
Armor=steel
CanDisguise=yes
DisguiseWhenStill=yes
Speed=4
Sight=4
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Owner=Indigo,Ochre
${cfg.shield?"ShieldType=Barrier":""}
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
Range=8
ROF=15
Damage=0
Speed=100
Projectile=Flash
Warhead=CopyWH
[RevealLook]
Range=9
ROF=600
Damage=0
Speed=${cfg.delay?12:100}
Projectile=${cfg.delay?"Slow":"Flash"}
Warhead=RevealWH
[Flash]
Inviso=yes
AG=yes
[Slow]
Arcing=yes
AG=yes
[Warheads]
80=CopyWH
81=RevealWH
[CopyWH]
MakesDisguise=yes
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[RevealWH]
RemoveDisguise=${cfg.disabled?"no":"yes"}
CellSpread=${cfg.area||cfg.splash?1.6:0}
PercentAtMax=1
Verses=${verses.join(",")}
EffectsRequireVerses=${cfg.requireVerses===false?"no":"yes"}
EffectsRequireDamage=yes
AffectsOwner=${cfg.noOwner?"no":"yes"}
AffectsEnemies=${cfg.noEnemies?"no":"yes"}
Shield.Penetrate=${cfg.penetrate?"yes":"no"}
[ShieldTypes]
0=Barrier
[Barrier]
Strength=30
Armor=light
[DEPOT]
Strength=4000
SuperWeapon=Scan
[SuperWeaponTypes]
1=Scan
[Scan]
Type=GenericWarhead
Action=Custom
IsPowered=no
RechargeTime=1
SW.InitialReady=yes
DisableableFromShell=no
SW.AffectsHouse=all
SW.AffectsTarget=all
SW.Warhead=RevealWH
SW.Damage=0
SW.Deferment=0`);
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("[Structures]","[Structures]\n1=Lead,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0")
        .replace("[Infantry]","[Infantry]\n2=Guard,SPY,256,23,22,1,Guard,0,None,0,0,0,0"+
            "\n3=Lead,SPY,256,23,21,1,Guard,0,None,0,0,0,0"+
            "\n4=Guard,SPY,256,29,22,1,Guard,0,None,0,0,0,0"+
            "\n5=Guard,MASK,256,22,20,1,Guard,0,None,0,0,0,0")+
        "\n[Units]\n0=Lead,VAN,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        "\n1=Guard,MIRAGE,256,24,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0",
        {edition:cfg.stock?"none":"0.4.0.2",rulesOverlay:overlay,artOverlay:new IniFile("[MIRAGE]\nVoxel=yes")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const objs=b.game.world.getAllObjects() as any[];
    const spy=objs.find(o=>o.name==="SPY"&&o.owner===b.local),enemy=objs.find(o=>o.name==="SPY"&&o.tile.rx===23&&o.tile.ry===22),
        mirage=objs.find(o=>o.name==="MIRAGE"),far=objs.find(o=>o.name==="SPY"&&o.tile.rx===29),breaker=objs.find(o=>o.name==="VAN"),model=objs.find(o=>o.name==="MASK");
    const subjects=[spy,enemy,mirage,far];
    if(subjects.some(o=>!o)||!breaker||!model)throw Error("Missing authored disguise units");
    const events:{reveals:number[];impacts:number}={reveals:[],impacts:0};
    b.game.events.subscribe(EventType.ObjectDisguiseChange,e=>{
        if(subjects.includes(e.target)&&!e.target.disguiseTrait.isDisguised())events.reveals.push(e.target.id);
    });
    b.game.events.subscribe(EventType.WarheadDetonate,()=>events.impacts++);
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),
        names:subjects.map(o=>o.disguiseTrait.getDisguise()?.rules.name??null),
        owners:subjects.map(o=>o.disguiseTrait.getDisguise()?.owner?.name??null),
        active:subjects.map(o=>o.disguiseTrait.isDisguised()),hp:subjects.map(o=>o.healthTrait.getHitPoints()),
        shields:subjects.map(o=>o.phobosShieldTrait?.getHitPoints()??null),
        ids:subjects.map(o=>o.id),cooldowns:subjects.map(o=>o.disguiseTrait.captureState().cooldownTicks),
        shots:b.game.world.getAllObjects().filter(o=>o.name==="Slow").length});
    const target=cfg.target==="own"?spy:cfg.target==="mirage"?mirage:enemy;
    return {...b,subjects,spy,enemy,mirage,far,breaker,events,read,
        copy:()=>b.actions.orderUnits([spy.id],OrderType.ForceAttack,model.id),
        reveal:()=>cfg.area?b.actions.activateSuperWeapon("Scan",{rx:23,ry:22}):b.actions.orderUnits([breaker.id],OrderType.ForceAttack,target.id),
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
