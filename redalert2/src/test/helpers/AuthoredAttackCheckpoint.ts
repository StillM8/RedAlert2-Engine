import {startBranchingCampaign} from "./BranchingCampaign";
import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {IS_ATTACK_TASK} from "@/game/gameobject/task/AttackTask";

const rules=new IniFile(`[MECHANIC]
Engineer=no
Primary=Blank
Secondary=Beacon
CanPassiveAquire=no
[Blank]
Damage=1
Range=7
Warhead=NOHIT
Projectile=Quick
[Beacon]
Damage=11
Range=7
ROF=28
Burst=3
Speed=100
Warhead=DAMAGE
Projectile=Quick
[Quick]
Inviso=yes
AG=yes
[Warheads]
7=NOHIT
[NOHIT]
Verses=0%,0%,0%,0%,0%,0%,0%,0%,0%,0%,0%
`);
export function attackCheckpoint(resume?:Replay,approach:boolean|"patrol"=false) {
    const overlay=approach?rules.clone():rules;
    if(approach) for(const name of ["Blank","Beacon"])overlay.getSection(name)!.set("Range","2");
    if(approach==="patrol")overlay.mergeWith(new IniFile("[DEPOT]\nStrength=33\nThreatPosed=25\n"));
    const g=startBranchingCampaign(resume,undefined,1,
        s=>approach?s.replace("MECHANIC,256,20,22","MECHANIC,256,14,22"):s,{edition:"none",rulesOverlay:overlay});
    const objects=g.game.world.getAllObjects();
    const host=objects.find(o=>o.name==="MECHANIC") as any, depot=objects.find(o=>o.name==="DEPOT") as any;
    const state=()=>{
        const task=host.unitOrderTrait.getTasks().find((entry:any)=>entry[IS_ATTACK_TASK]);
        return {tick:g.game.currentTick,hp:depot.healthTrait.getHitPoints(),host:host.id,depot:depot.id,
            task:task?.getDeterministicState()??null,equipped:task?task.getWeapon()===host.secondaryWeapon:false,
            weapon:host.secondaryWeapon.captureState(),attack:host.attackTrait.captureState(),hash:g.game.getHash()};
    };
    return {...g,host,depot,state,patrol:()=>g.actions.orderUnits([host.id],OrderType.AttackMove,28,23),shoot:()=>g.actions.orderUnits([host.id],OrderType.Attack,depot.id),
        checkpoint:()=>{
            const snapshot=new Replay();Object.assign(snapshot,{gameOpts:g.replay.gameOpts,
                actionRecords:g.replay.actionRecords.map(r=>({...r})),extensionState:captureExtensionState(g.game),worldState:captureWorldState(g.game)});
            snapshot.finish(g.game.currentTick);return snapshot.serialize();
        }};
}
