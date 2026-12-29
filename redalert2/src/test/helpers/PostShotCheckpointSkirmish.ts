import { startBranchingCampaign } from "./BranchingCampaign";
import { IniFile } from "@/data/IniFile";
import { OrderType } from "@/game/order/OrderType";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";

/** Two player-controlled ordinary soldiers, two static targets. No extension
 * profile, original assets, direct damage, seeded ranks or idle grace ticks. */
export function postShotSkirmish(promote: boolean) {
    const session = startBranchingCampaign(undefined, undefined, 1, s => s.replace("[Infantry]",
        "1=Guard,DEPOT,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0\n[Infantry]"),
        { edition: "none", rulesOverlay: new IniFile(`[General]
VeteranRatio=1
[MECHANIC]
Engineer=no
Trainable=yes
Cost=100
Primary=PracticeShot
CanPassiveAquire=no
[DEPOT]
Cost=${promote ? 101 : 41}
Strength=10
[PracticeShot]
Damage=25
Range=18
ROF=10
Speed=100
Projectile=PracticeBolt
Warhead=DAMAGE
[PracticeBolt]
Inviso=yes
AG=yes`) });
    const { game, actions, step } = session;
    const units = game.world.getAllObjects().filter(o=>o.name==="MECHANIC").sort((a,b)=>a.id-b.id) as any[];
    const targets = game.world.getAllObjects().filter(o=>o.name==="DEPOT").sort((a,b)=>a.id-b.id) as any[];
    return {...session,units,targets,kill(shooter:number,target:number) {
        const victim=targets[target];
        actions.orderUnits([units[shooter].id],OrderType.Attack,victim.id);
        for(let i=0;i<100;i++){step();if(!victim.isSpawned)return;}
        throw Error("No lethal player order");
    }, snapshot:()=>JSON.parse(JSON.stringify(captureWorldState(game))),
    restore:(s:any)=>restoreWorldState(game,s,{strict:true})};
}
