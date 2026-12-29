import {IniFile} from "@/data/IniFile";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";
import {startBranchingCampaign} from "./BranchingCampaign";

export function areaWalletBattle(amount:number, fee:number,edition:PhobosEdition="0.4.0.2",displayIni=""){
 const ini=new IniFile(`[DEPOT]
Strength=1000
SuperWeapon=Signal
[SuperWeaponTypes]
1=Signal
[Signal]
Type=GenericWarhead
Action=Custom
IsPowered=no
RechargeTime=1
DisableableFromShell=no
SW.InitialReady=yes
SW.AffectsHouse=all
SW.AffectsTarget=all
SW.Warhead=SignalWH
SW.Damage=20
SW.Deferment=0
Money.Amount=${fee}
[Warheads]
11=SignalWH
[SignalWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=1
PercentAtMax=1
TransactMoney=${amount}
${displayIni}`);
 const g=startBranchingCampaign(undefined,undefined,1,s=>s.replace("Credits=10","Credits=100").replace("[Structures]","[Structures]\n2=Lead,DEPOT,256,18,18,0,None,0,0,1,Lead,0,0,0,0,0\n1=Guard,DEPOT,256,23,22,0,None,0,0,1,Guard,0,0,0,0,0"),{edition,rulesOverlay:ini});
 const targets=g.game.world.getAllObjects().filter(o=>o.name==="DEPOT"&&(o as any).owner!==g.local) as any[];
 return {...g,activate:()=>g.actions.activateSuperWeapon("Signal",{rx:22,ry:22}),read:()=>({credits:g.local.credits,enemy:targets[0].owner.credits,
   hp:targets.map(t=>t.healthTrait.getHitPoints()),tick:g.game.currentTick})};
}
