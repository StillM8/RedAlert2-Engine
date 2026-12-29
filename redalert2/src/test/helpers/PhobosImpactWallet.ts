import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {Replay} from "@/network/gamestate/Replay";
import {startBranchingCampaign} from "./BranchingCampaign";

export interface WalletConfig {amount?:string; secondaryAmount?:number; credits?:number; edition?:PhobosEdition; delayed?:boolean; fireUp?:number; spread?:boolean; capture?:boolean; destroySourceOnSelect?:boolean; displayIni?:string;}
export function walletCampaign(c:WalletConfig={}, replay?:Replay){
    const rules=new IniFile(`[VAN]
Primary=Ledger
CanPassiveAquire=no
[MECHANIC]
Engineer=no
Primary=Other
CanPassiveAquire=no
[DEPOT]
Strength=4000
[Ledger]
Range=8
ROF=500
Damage=20
Speed=${c.delayed?12:100}
Projectile=${c.delayed?"Slow":"Flash"}
Warhead=Arrival
[Other]
Range=8
ROF=500
Damage=1
Speed=100
Projectile=Flash
Warhead=OtherWH
[Slow]
Arcing=yes
AG=yes
[Flash]
Inviso=yes
AG=yes
[Warheads]
80=Arrival
81=OtherWH
[Arrival]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=${c.spread?1.5:0}
${c.amount===undefined?"":"TransactMoney="+c.amount}
${c.displayIni??""}
[OtherWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
TransactMoney=${c.secondaryAmount??0}`);
    const marked=c.capture||c.destroySourceOnSelect;
    const g=startBranchingCampaign(replay,undefined,1,s=>s.replace("Credits=10","Credits="+(c.credits??100))
      .replace("[Structures]", "[Structures]"+(c.spread?"\n1=Guard,DEPOT,256,23,22,0,None,0,0,1,Guard,0,0,0,0,0":""))
      .replace("[Tags]", "[Tags]"+(marked?"\nSWITCHTAG=0,Switch side,SWITCH":""))
      .replace("[Triggers]", "[Triggers]"+(marked?"\nSWITCH=Lead,<none>,Switch side,0,1,1,1,0":""))
      .replace("[Events]", "[Events]"+(marked?"\nSWITCH=1,33,0,0":""))
      .replace("[Actions]", "[Actions]"+(marked?"\nSWITCH=1,"+(c.destroySourceOnSelect?"32,0,0":"14,0,Guard")+",0,0,0,0,0":""))+
      "\n[Units]\n0=Lead,VAN,256,19,22,64,Guard,"+(marked?"SWITCHTAG":"None")+",0,-1,0,0,0,-1,None,None,None,0\n",
      {edition:c.edition??"0.4.0.2",rulesOverlay:rules, artOverlay:new IniFile("[VAN]\nFireUp="+(c.fireUp??0))});
    const objects=g.game.world.getAllObjects(),shooter=objects.find(o=>o.name==="VAN") as any,other=objects.find(o=>o.name==="MECHANIC") as any,depot=objects.find(o=>o.name==="DEPOT"&&o.tile.rx===22) as any;
    return {...g,selectShooter:()=>new UnitSelectionHandler(undefined,undefined,g.local,g.game.getUnitSelection(),undefined,2).selectSingleUnit(shooter),
      neighbors:()=>objects.filter(o=>o.name==="DEPOT"&&o!==depot).map(o=>(o as any).healthTrait.getHitPoints()),snapshot:()=>{const r=new Replay();Object.assign(r,{gameOpts:g.replay.gameOpts,actionRecords:g.replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(g.game),extensionState:captureExtensionState(g.game)});r.finish(g.game.currentTick);return r.serialize();},shooter,depot,other,fire:()=>g.actions.orderUnits([shooter.id],OrderType.Attack,depot.id),otherFire:()=>g.actions.orderUnits([other.id],OrderType.Attack,depot.id),
      read:()=>({tick:g.game.currentTick,hp:depot.healthTrait.getHitPoints(),credits:g.local.credits,enemy:depot.owner.credits,phase:shooter.attackTrait.attackState,shots:g.game.world.getAllObjects().filter(o=>o.name==="Slow").length,hash:g.game.getHash()})};
}
