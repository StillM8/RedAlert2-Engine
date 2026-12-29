import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";
import {Replay} from "@/network/gamestate/Replay";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {startBranchingCampaign} from "./BranchingCampaign";

export function armorScenario(wh:"Pale"|"Ochre"|"Clear"="Pale",edition:PhobosEdition="0.4.0.2",r?:Replay){
    const defs=new IniFile(`[AttachEffectTypes]
0=Base
1=Filter
[Base]
Duration=-1
ArmorMultiplier=2
[Filter]
Duration=7
ArmorMultiplier=3
ArmorMultiplier.AllowWarheads=PALE,Ochre
ArmorMultiplier.DisallowWarheads=ochre
[DEPOT]
Strength=5000
AttachEffect.AttachTypes=Base,Filter
AttachEffect.InitialDelays=0,3
AttachEffect.Delays=0,6
[MECHANIC]
Engineer=no
Primary=Tap
CanPassiveAquire=no
[Tap]
Damage=60
Range=6
ROF=1
Speed=100
Warhead=${wh}
Projectile=Flash
[Flash]
Inviso=yes
AG=yes
[Warheads]
72=Pale
73=Ochre
74=Clear
[Pale]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[Ochre]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[Clear]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%`);
    const g=startBranchingCampaign(r,undefined,1,s=>s,{edition,rulesOverlay:defs});
    const objs=g.game.world.getAllObjects(),unit=objs.find(o=>o.name==="MECHANIC") as any,depot=objs.find(o=>o.name==="DEPOT") as any;
    return {...g,shoot:()=>g.actions.orderUnits([unit.id],OrderType.Attack,depot.id),state:()=>({t:g.game.currentTick,hp:depot.healthTrait.getHitPoints(),
        phase:depot.phobosInnateEffectTrait?.captureState()??null,id:depot.id,host:unit.id,hash:g.game.getHash()}),snapshot:()=>{
            const s=new Replay();Object.assign(s,{gameOpts:g.replay.gameOpts,actionRecords:g.replay.actionRecords.map(a=>({...a})),
                worldState:captureWorldState(g.game),extensionState:captureExtensionState(g.game)});s.finish(g.game.currentTick);return s.serialize();}};
}
