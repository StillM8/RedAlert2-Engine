import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";
import {Replay} from "@/network/gamestate/Replay";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {startBranchingCampaign} from "./BranchingCampaign";

export type PoweredEffectConfig={edition?:PhobosEdition;duration?:number;emp?:boolean;startingPower?:number;unpowered?:boolean;external?:boolean};
export function poweredEffectScenario(config:PoweredEffectConfig={},r?:Replay){
    const defs=new IniFile(`[AttachEffectTypes]
0=Fortification
1=Reserve
2=Baseline
[Fortification]
Duration=-1
ArmorMultiplier=2
Powered=yes
[Reserve]
Duration=${config.duration??100}
ArmorMultiplier=3
Powered=yes
[Baseline]
Duration=-1
ArmorMultiplier=2
[BuildingTypes]
1=GRID
2=BACKUP
[DEPOT]
Strength=10000
Capturable=yes
Power=-50
Powered=${config.unpowered?"no":"yes"}
ImmuneToEMP=no
AttachEffect.AttachTypes=${config.external?"Fortification,Baseline":"Fortification,Reserve,Baseline"}
AttachEffect.Delays=-1
[GRID]
Strength=1000
Armor=steel
Capturable=yes
Owner=Indigo,Ochre
Power=${config.startingPower??100}
Sight=4
[BACKUP]
Strength=1000
Armor=steel
Owner=Ochre,Indigo
Capturable=yes
Power=40
Sight=4
[VAN]
Strength=100
Sight=8
Primary=Shot
CanPassiveAquire=no
[Shot]
Damage=60
Range=8
ROF=${config.emp||config.external?100:10}
Speed=100
Warhead=PowerWH
Projectile=Flash
[Flash]
Inviso=yes
AG=yes
[Warheads]
74=PowerWH
[PowerWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsAllies=yes
AffectsOwner=yes
${config.external?"AttachEffect.AttachTypes=Reserve":""}
${config.emp?"EMP.Duration=8\nEMP.Cap=8":""}`);
    const artOverlay=new IniFile("[GRID]\nFoundation=1x1\n[BACKUP]\nFoundation=1x1");
    const g=startBranchingCampaign(r,undefined,1,s=>s+"\n[Structures]\n1=Guard,GRID,256,21,21,0,None,0,0,1,Guard,0,0,0,0,0\n2=Guard,BACKUP,256,24,23,0,None,0,0,1,Guard,0,0,0,0,0\n[Units]\n0=Lead,VAN,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n",
        {edition:config.edition??"0.4.0.2",rulesOverlay:defs,artOverlay});
    const objs=g.game.world.getAllObjects(),engineers=objs.filter(o=>o.name==="MECHANIC") as any[],shooter=objs.find(o=>o.name==="VAN") as any,
        depot=objs.find(o=>o.name==="DEPOT") as any,grid=objs.find(o=>o.name==="GRID") as any,guard=g.game.getPlayerByHouseName("Guard");
    const ledger=(player:any)=>{const s=player.powerTrait.captureState();return {power:s.power,drain:s.drain,level:s.level};};
    return {...g,depot,grid,engineers,shooter,guard,
        shoot:(force=false)=>g.actions.orderUnits([shooter.id],force?OrderType.ForceAttack:OrderType.Attack,depot.id),
        stop:()=>g.actions.orderUnits([shooter.id],OrderType.Stop),
        captureGrid:()=>g.actions.orderUnits([engineers[1].id],OrderType.Capture,grid.id),
        captureDepot:()=>g.actions.orderUnits([engineers[0].id],OrderType.Capture,depot.id),
        state:()=>({t:g.game.currentTick,hp:depot.healthTrait.getHitPoints(),id:depot.id,owner:depot.owner.name,gridOwner:grid.owner.name,
            guard:ledger(guard),lead:ledger(g.local),powerOnline:depot.poweredTrait?.isPoweredOn()??null,emp:depot.empTrait?.getRemainingFrames()??0,
            hash:g.game.getHash(),phase:depot.phobosInnateEffectTrait?.captureState()??null}),
        snapshot:()=>{const s=new Replay();Object.assign(s,{gameOpts:g.replay.gameOpts,actionRecords:g.replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(g.game),extensionState:captureExtensionState(g.game)});s.finish(g.game.currentTick);return s.serialize();}};
}
