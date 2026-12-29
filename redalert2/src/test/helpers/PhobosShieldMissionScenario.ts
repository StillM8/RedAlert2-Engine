import {startBranchingCampaign} from "./BranchingCampaign";
import {OrderType} from "@/game/order/OrderType";
export function startShieldMission(mode:"ordinary"|"initially-empty"|"decay"|"pre-break"="ordinary"){
    const map=(s:string)=>s
        .replace("22,22,0,None,0,0,1,Guard","22,22,0,shieldTag,0,0,1,Guard")
        .replace("[Structures]","[Structures]\n1=Guard,DEPOT,256,24,24,0,otherTag,0,0,1,Guard,0,0,0,0,0")
        .replace("[Triggers]","[Triggers]\nobserve=Lead,<none>,First shield,0,1,1,1,0\nother=Lead,<none>,Other shield,0,1,1,1,0")
        .replace("[Tags]","[Tags]\nshieldTag=0,First shield,observe\notherTag=0,Other shield,other")
        .replace("[Events]","[Events]\nobserve=1,600,2,0,0\nother=1,600,2,0,0")
        .replace("[Actions]","[Actions]\nobserve=1,56,0,22,0,0,0,0,0\nother=1,56,0,23,0,0,0,0,0")
        .replace("[VariableNames]","[VariableNames]\n22=First broke,0\n23=Other broke,0")+
        `\n[ShieldTypes]
0=Barrier
[Barrier]
Strength=30
InitialStrength=${mode==="initially-empty"?0:30}
${mode==="decay"?"SelfHealing=-100%\nSelfHealing.Rate=.0023":""}
[DEPOT]
ShieldType=Barrier
[MECHANIC]
Engineer=no
Primary=Pulse
CanPassiveAquire=no
[Pulse]
ROF=30
Damage=16
Range=8
Speed=100
Projectile=Instant
Warhead=DAMAGE
[Instant]
Inviso=yes
AG=yes
AA=no
[DAMAGE]
Shield.Break=${mode==="pre-break"?"yes":"no"}
`;
    const session=startBranchingCampaign(undefined,undefined,1,map);
    const objects=session.game.world.getAllObjects();
    const shooter=objects.find(o=>o.name==="MECHANIC" && o.tile.ry===22)!;
    const target=objects.find(o=>o.name==="DEPOT" && o.tile.rx===22)!;
    const read=()=>[session.game.currentTick,target.healthTrait.getHitPoints(),target.phobosShieldTrait.getHitPoints(),
        !!session.game.triggers.getLocalVariable("22"),!!session.game.triggers.getLocalVariable("23")] as const;
    return {read,step:session.step,dispose:session.dispose,attack:()=>session.actions.orderUnits([shooter.id],OrderType.Attack,target.id)};
}
