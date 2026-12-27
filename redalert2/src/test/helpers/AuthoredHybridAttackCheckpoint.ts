import {startBranchingCampaign} from "./BranchingCampaign";
import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {IS_ATTACK_TASK} from "@/game/gameobject/task/AttackTask";

// Independent authored rules: the first paid-ammo burst can only damage the
// light shield, then the same order must select the free steel-hull weapon.
// The primary cannot target the exposed hull even after the magazine reloads.
const overlay=new IniFile(`[ShieldTypes]
0=CheckpointBarrier
[CheckpointBarrier]
Strength=30
Armor=light
[DEPOT]
ShieldType=CheckpointBarrier
Armor=steel
[MECHANIC]
Engineer=no
Primary=CheckpointShieldShot
Secondary=CheckpointHullShot
CanPassiveAquire=no
Ammo=3
InitialAmmo=3
Reload=60
ReloadAmount=3
NoAmmoWeapon=1
NoAmmoAmount=0
[CheckpointShieldShot]
Damage=10
ROF=28
Burst=3
Ammo=1
Range=7
Speed=100
Warhead=CheckpointShieldOnly
Projectile=CheckpointQuick
[CheckpointHullShot]
Damage=7
ROF=20
Burst=2
Ammo=0
Range=7
Speed=100
Warhead=CheckpointHullOnly
Projectile=CheckpointQuick
[CheckpointQuick]
Inviso=yes
AG=yes
[Warheads]
7=CheckpointShieldOnly
8=CheckpointHullOnly
[CheckpointShieldOnly]
Verses=0%,0%,0%,100%,0%,0%,0%,0%,0%,0%,0%
[CheckpointHullOnly]
Verses=0%,0%,0%,0%,0%,0%,0%,100%,0%,0%,0%
`);

export function hybridAttackCheckpoint(resume?:Replay) {
    const g=startBranchingCampaign(resume,undefined,1,s=>s,{edition:"0.4.0.2",rulesOverlay:overlay});
    const objects=g.game.world.getAllObjects();
    const host=objects.find(o=>o.name==="MECHANIC"&&o.tile.ry===22) as any;
    const depot=objects.find(o=>o.name==="DEPOT") as any;
    if(!host?.ammoTrait || !depot?.phobosShieldTrait) throw Error("Missing authored ammo or shield fixture");
    const state=()=>{
        const task=host.unitOrderTrait.getTasks().find((entry:any)=>entry[IS_ATTACK_TASK]);
        return {tick:g.game.currentTick,host:host.id,depot:depot.id,bodyHp:depot.healthTrait.getHitPoints(),
            shieldHp:depot.phobosShieldTrait.getHitPoints(),shield:depot.phobosShieldTrait.captureState(),
            ammo:host.ammo,ammoState:host.ammoTrait.captureState(),
            task:task?.getDeterministicState()??null,weapon:task?.getWeapon()?.rules?.name??null,
            primary:host.primaryWeapon.captureState(),secondary:host.secondaryWeapon.captureState(),
            attack:host.attackTrait.captureState(),hash:g.game.getHash()};
    };
    return {...g,host,depot,state,shoot:()=>g.actions.orderUnits([host.id],OrderType.Attack,depot.id),
        checkpoint:()=>{
            const snapshot=new Replay();Object.assign(snapshot,{gameOpts:g.replay.gameOpts,
                actionRecords:g.replay.actionRecords.map(r=>({...r})),extensionState:captureExtensionState(g.game),worldState:captureWorldState(g.game)});
            snapshot.finish(g.game.currentTick);return snapshot.serialize();
        }};
}
