import {IniFile} from "@/data/IniFile";
import {Replay} from "@/network/gamestate/Replay";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {startBranchingCampaign} from "./BranchingCampaign";
import {IS_ATTACK_TASK} from "@/game/gameobject/task/AttackTask";
import {authoredBaseFlh,authoredAlternateFlhs,type EmittedOrigin} from "./NpatchAlternateFlhScenario";

/** Ordinary actual in-range burst, refreshed external named effect on impact.
 * Local ScatterRadius is deliberately present on the precise projectile but
 * neither Inaccurate nor FlakScatter is enabled: it must remain inert. */
export function burstEffectCheckpoint(resume?:Replay,localRadius=true,alternate=false) {
    const rules=new IniFile(`[AttachEffectTypes]
0=TimedExposure
[TimedExposure]
Duration=16
ArmorMultiplier=0.5
[MECHANIC]
Engineer=no
Primary=TimedBurst
CanPassiveAquire=no
UseROFAsBurstDelays=yes
${alternate?"UseAlternateFLH=yes":""}
BurstDelay0=2
BurstDelay1=5
BurstDelay2=9
BurstDelay3=4
[TimedBurst]
Damage=10
Range=8
ROF=12
Burst=5
Speed=100
Warhead=TimedImpact
Projectile=PrecisionBolt
${alternate?"IsLaser=yes\nLaserDuration=15\nLaserThickness=8":""}
[PrecisionBolt]
Inviso=yes
Inaccurate=no
FlakScatter=no
AG=yes
${localRadius?"ScatterRadius=0.45":""}
[CombatDamage]
BallisticScatter=2
[Warheads]
74=TimedImpact
[TimedImpact]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AttachEffect.AttachTypes=TimedExposure
AttachEffect.DurationOverrides=16
[DEPOT]
Strength=4000`);
    const graphics=alternate?new IniFile(`[MECHANIC]
PrimaryFireFLH=${authoredBaseFlh.primary}
${authoredAlternateFlhs.map((v,i)=>"AlternateFLH"+i+"="+v.join(",")).join("\n")}`):undefined;
    const g=startBranchingCampaign(resume,undefined,1,s=>s,{edition:"0.4.0.2",npatchEdition:"extended-169",rulesOverlay:rules,artOverlay:graphics});
    const objs=g.game.world.getAllObjects() as any[],host=objs.find(o=>o.name==="MECHANIC"&&o.tile.ry===22),target=objs.find(o=>o.name==="DEPOT");
    if(!host||!target?.phobosInnateEffectTrait)throw Error("Missing authored external effect fixture");
    const origins:EmittedOrigin[]=[];
    g.game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
        const obj=e.gameObject;
        if(!obj.isProjectile?.()||obj.fromObject!==host)return;
        origins.push({id:obj.id,tick:g.game.currentTick,weapon:obj.fromWeapon.name,facing:obj.direction,ownerFacing:host.direction,
            source:host.position.worldPosition.toArray(),origin:obj.position.worldPosition.toArray(),target:obj.target.getWorldCoords().toArray()});
    });
    const shots:any[]=[];g.game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===host)shots.push({tick:g.game.currentTick,weapon:e.weapon.name,cooldown:e.weapon.getCooldownTicks()});});
    const state=()=>{const task=host.unitOrderTrait.getTasks().find((entry:any)=>entry[IS_ATTACK_TASK]);return {tick:g.game.currentTick,host:host.id,target:target.id,hp:target.healthTrait.getHitPoints(),
        phase:target.phobosInnateEffectTrait.captureState(),weapon:host.primaryWeapon.captureState(),task:task?.getDeterministicState()??null,hash:g.game.getHash()};};
    const checkpoint=()=>{const r=new Replay();Object.assign(r,{gameOpts:g.replay.gameOpts,actionRecords:g.replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(g.game),extensionState:captureExtensionState(g.game)});r.finish(g.game.currentTick);return r.serialize();};
    return{...g,host,target,state,checkpoint,shots,origins,shoot:()=>g.actions.orderUnits([host.id],OrderType.Attack,target.id)};
}
