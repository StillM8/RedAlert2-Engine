import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";
import {Replay} from "@/network/gamestate/Replay";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {startBranchingCampaign} from "./BranchingCampaign";

export type WeaponFilterConfig={edition?:PhobosEdition;filter?:string;firerInnate?:boolean;fallback?:boolean;duration?:number;markerRof?:number;fireUp?:number};
export function weaponFilterScenario(config:WeaponFilterConfig={},r?:Replay){
    const defs=new IniFile(`[AttachEffectTypes]
0=Mark
[Mark]
Duration=${config.duration??12}
Cumulative=yes
Groups=Marked,Shared
[MECHANIC]
Engineer=no
Primary=Marker
CanPassiveAquire=no
[VAN]
Primary=Strike
${config.fallback===false?"":"Secondary=Probe"}
CanPassiveAquire=no
[DEPOT]
Strength=4000
[Marker]
Damage=1
Range=8
ROF=${config.markerRof??100}
Speed=100
Warhead=MarkWH
Projectile=Flash
[Strike]
Damage=20
Range=8
ROF=4
Speed=100
Warhead=StrikeWH
Projectile=Flash
${config.filter??"AttachEffect.RequiredGroups=Marked"}
[Probe]
Damage=3
Range=8
ROF=4
Speed=100
Warhead=StrikeWH
Projectile=Flash
[Flash]
Inviso=yes
AG=yes
[Warheads]
74=MarkWH
75=StrikeWH
[MarkWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AttachEffect.AttachTypes=Mark
[StrikeWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
${config.firerInnate?"[AttachEffectTypes]\n1=FirerKey\n[FirerKey]\nDuration=8\nGroups=FirerOnly\n[VAN]\nAttachEffect.AttachTypes=FirerKey\nAttachEffect.Delays=-1":""}`);
    const g=startBranchingCampaign(r,undefined,1,s=>s+"\n[Units]\n0=Lead,VAN,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n",
        {edition:config.edition??"0.4.0.2",rulesOverlay:defs,
            artOverlay:config.fireUp===undefined?undefined:new IniFile("[VAN]\nFireUp="+config.fireUp)});
    const objs=g.game.world.getAllObjects(),markers=objs.filter(o=>o.name==="MECHANIC") as any[],shooter=objs.find(o=>o.name==="VAN") as any,depot=objs.find(o=>o.name==="DEPOT") as any;
    return {...g,depot,markers,shooter,shoot:()=>g.actions.orderUnits([shooter.id],OrderType.Attack,depot.id),
        mark:(i=0)=>g.actions.orderUnits([markers[i].id],OrderType.Attack,depot.id),
        stopMarker:(i=0)=>g.actions.orderUnits([markers[i].id],OrderType.Stop),
        state:()=>({t:g.game.currentTick,hp:depot.healthTrait.getHitPoints(),id:depot.id,shooter:shooter.id,hash:g.game.getHash(),
            phase:depot.phobosInnateEffectTrait?.captureState()??null,ownPhase:shooter.phobosInnateEffectTrait?.captureState()??null,
            attackState:shooter.attackTrait.attackState,weapon:shooter.unitOrderTrait.getTasks().find((task:any)=>task.getWeapon)?.getWeapon()?.name??null}),
        snapshot:()=>{const s=new Replay();Object.assign(s,{gameOpts:g.replay.gameOpts,
            actionRecords:g.replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(g.game),extensionState:captureExtensionState(g.game)});s.finish(g.game.currentTick);return s.serialize();}};
}
