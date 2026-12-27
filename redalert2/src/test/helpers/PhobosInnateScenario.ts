import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {startBranchingCampaign} from "./BranchingCampaign";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";
const overlay=`[AttachEffectTypes]
0=Pulse
1=Constant
[Pulse]
Duration=9
FirepowerMultiplier=2
[Constant]
Duration=-1
FirepowerMultiplier=1.5
[MECHANIC]
Engineer=no
Primary=Tap
CanPassiveAquire=no
AttachEffect.AttachTypes=Pulse,Constant
AttachEffect.DurationOverrides=6,0
AttachEffect.InitialDelays=2,0
AttachEffect.Delays=5
[Tap]
Damage=4
Range=6
ROF=1
Speed=100
Warhead=DAMAGE
Projectile=Quick
[Quick]
Inviso=yes
AG=yes
[DEPOT]
Strength=4000`;
export function innateScenario(edition:PhobosEdition="0.4.0.2",saved?:Replay,inline=false,fractional=false){
    const rules=new IniFile(overlay);if(fractional){rules.getSection("Tap")!.set("Damage","3");rules.getOrCreateSection("DAMAGE").set("Verses",Array(11).fill("200%").join(","));}
    if(inline){const s=rules.getSection("MECHANIC")!;s.set("AttachEffect.Duration","-1");s.set("AttachEffect.FirepowerMultiplier","2");}
    const g=startBranchingCampaign(saved,undefined,1,s=>s,{edition,rulesOverlay:rules});
    const objs=g.game.world.getAllObjects(),unit=objs.find(o=>o.name==="MECHANIC") as any,target=objs.find(o=>o.name==="DEPOT") as any;
    const snapshot=()=>{const r=new Replay();Object.assign(r,{gameOpts:g.replay.gameOpts,actionRecords:g.replay.actionRecords.map(a=>({...a})),
        worldState:captureWorldState(g.game),extensionState:captureExtensionState(g.game)});r.finish(g.game.currentTick);return r.serialize();};
    return {...g,unit,target,shoot:()=>g.actions.orderUnits([unit.id],OrderType.Attack,target.id),snapshot,
        state:()=>({t:g.game.currentTick,unit:unit.id,target:target.id,hp:target.healthTrait.getHitPoints(),hash:g.game.getHash(),
            firepower:unit.phobosInnateEffectTrait?.getFirepower()??1,phase:unit.phobosInnateEffectTrait?.captureState()??null})};
}
