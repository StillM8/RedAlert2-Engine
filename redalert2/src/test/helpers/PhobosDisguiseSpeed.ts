import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {startBranchingCampaign} from "./BranchingCampaign";

export interface DisguiseSpeedConfig {tag?:string;stock?:boolean;defaultLook?:"FAST"|"SLOW"|"STILL";detector?:boolean;speedMultiplier?:number}
type Pos=[number,number,number];
export const travel=(a:Pos,b:Pos)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
export function disguiseSpeedBattle(cfg:DisguiseSpeedConfig={},resume?:Replay) {
    const look=cfg.defaultLook??"FAST";
    const face=`Strength=100
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Sight=4
Owner=Indigo,Ochre`;
    const overlay=new IniFile(`[General]
AlliedDisguise=${look}
SovietDisguise=${look}
InfantryBlinkDisguiseTime=12
DefaultMirageDisguises=PROP
[InfantryTypes]
1=SPY
2=FAST
3=SLOW
4=STILL
[SPY]
Strength=500
Armor=steel
CanDisguise=yes
PermaDisguise=yes
DefaultDisguise=${look}
${cfg.tag===undefined?"":"UseDisguiseMovementSpeed="+cfg.tag}
Primary=CopyLook
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Speed=6
Sight=10
Owner=Indigo,Ochre
CanPassiveAquire=no
${cfg.speedMultiplier===undefined?"":"AttachEffect.Duration=-1\nAttachEffect.SpeedMultiplier="+cfg.speedMultiplier}
[FAST]
${face}
Speed=12
[SLOW]
${face}
Speed=3
[STILL]
${face}
Speed=0
[VehicleTypes]
1=MIRAGE
2=DETECTOR
[MIRAGE]
Strength=500
Armor=steel
CanDisguise=yes
DisguiseWhenStill=yes
UseDisguiseMovementSpeed=yes
Speed=4
Sight=4
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Owner=Indigo,Ochre
[DETECTOR]
Strength=1000
Armor=steel
Speed=4
Sight=10
DetectDisguise=yes
DetectDisguiseRange=3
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
ROF=100
Damage=0
Speed=100
Projectile=Flash
Warhead=CopyWH
[RevealLook]
Range=10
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
Strength=4000`);
    const b=startBranchingCampaign(resume,undefined,1,s=>s.replace("[Infantry]","[Infantry]\n2=Lead,SPY,256,21,20,1,Guard,0,None,0,0,0,0"+
        "\n3=Guard,SLOW,256,22,19,1,Guard,0,None,0,0,0,0\n4=Guard,FAST,256,23,19,1,Guard,0,None,0,0,0,0")+
        "\n[Units]\n0=Lead,VAN,256,19,21,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        "\n1=Lead,MIRAGE,256,21,25,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"+
        (cfg.detector?"\n2=Guard,DETECTOR,256,25,21,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":""),
        {edition:cfg.stock?"none":"0.4.0.2",rulesOverlay:overlay,artOverlay:new IniFile("[MIRAGE]\nVoxel=yes\n[DETECTOR]\nVoxel=yes")});
    if(resume)b.replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const objs=b.game.world.getAllObjects() as any[];
    const spy=objs.find(o=>o.name==="SPY"),slow=objs.find(o=>o.name==="SLOW"),fast=objs.find(o=>o.name==="FAST"),
        mirage=objs.find(o=>o.name==="MIRAGE"),breaker=objs.find(o=>o.name==="VAN");
    if(!spy||!slow||!fast||!mirage||!breaker)throw Error("Missing authored spy speed objects");
    const enemy=slow.owner;
    function describe(o:any) {
        const d=o.disguiseTrait.getDisguise(),p=o.position.worldPosition;
        return {id:o.id,type:o.name,owner:o.owner.name,hp:o.healthTrait.getHitPoints(),
            appearance:d?.rules.name??null,appearanceOwner:d?.owner?.name??null,active:o.disguiseTrait.isDisguised(),
            trueSpeed:o.rules.speed,baseSpeed:o.moveTrait.baseSpeed,aresSpeed:o.aresAttachEffectTrait?.getAggregateMultipliers().speed??1,detected:!!enemy.sharedDetectDisguiseTrait?.has(o),
            pos:[p.x,p.y,p.z] as Pos,cell:[o.tile.rx,o.tile.ry],
            taskTypes:o.unitOrderTrait.captureState().tasks.map((s:any)=>s.type)};
    }
    const read=()=>({tick:b.game.currentTick,hash:b.game.getHash(),spy:describe(spy),mirage:describe(mirage)});
    return {...b,read,
        move(x=28,y=20){b.actions.orderUnits([spy.id],OrderType.Move,x,y);},
        stop(){b.actions.orderUnits([spy.id],OrderType.Stop);},
        copy(appearance:"SLOW"|"FAST"){b.actions.orderUnits([spy.id],OrderType.ForceAttack,appearance==="SLOW"?slow.id:fast.id);},
        remove(){b.actions.orderUnits([breaker.id],OrderType.ForceAttack,spy.id);},
        moveMirage(){b.actions.orderUnits([mirage.id],OrderType.Move,25,25);},
        until(predicate:()=>boolean,max=600){for(let i=0;i<max&&!predicate();i++)b.step();if(!predicate())throw Error("Authored condition timeout "+JSON.stringify(read()));},
        trace(n:number){const rows=[];for(let i=0;i<n;i++){b.step();rows.push(read());}return rows;},
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:b.replay.gameOpts,actionRecords:b.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(b.game),extensionState:captureExtensionState(b.game)});r.finish(b.game.currentTick);return r.serialize();}
    };
}
