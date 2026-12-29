import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {startBranchingCampaign} from "@/test/helpers/BranchingCampaign";
export const bountyOwnerCases=["ordinary","new-owner","new-owner-enabler","old-owner-enabler","new-owner-friendly","new-owner-negative","no-bounty","victim-country",
    "affordable-negative","broker-ally","broker-break","lead-ally","victim-pay","victim-nopay","victim-same","rank-rookie-zero","rank-veteran","rank-elite","display-off","source-destroyed","source-destroyed-friendly"] as const;
export type BountyOwnerCase=typeof bountyOwnerCases[number];
export function runBountyOwner(mode:BountyOwnerCase){
    const transfer=!["ordinary","victim-pay","victim-nopay"].includes(mode);
    const rank=mode==="rank-veteran"?1:mode==="rank-elite"?2:mode==="rank-rookie-zero"?0:undefined;
    const victimTransfer=mode==="victim-pay"||mode==="victim-nopay"||mode==="victim-same";
    const alliance=mode==="broker-ally"||mode==="broker-break"||mode==="lead-ally";
    const sourceDestroyed=mode.startsWith("source-destroyed");
    const enabler=mode==="new-owner-enabler"||mode==="old-owner-enabler";
    const amount=mode==="new-owner-negative"?-50:mode==="affordable-negative"?-20:rank===0?0:rank===1?125:rank===2?250:75;
    const rules=new IniFile(`[General]
VeteranCap=2
VeteranRatio=1
VeteranArmor=1.0
${enabler?"BountyEnablers=LEDGER":""}
[VAN]
Strength=100
Cost=100
Primary=Ledger
CanPassiveAquire=no
Bounty=${mode==="no-bounty"?"no":"yes"}
Bounty.Display=${mode==="display-off"?"no":"yes"}
[DEPOT]
Strength=100
Bounty.Value=${amount}
Points=50
[VehicleTypes]
1=MARKER
[MARKER]
Strength=100
Owner=Indigo,Ochre
Cost=100
Points=50
Trainable=yes
Speed=6
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
Bounty.Value=75
Bounty.RookieValue=0
Bounty.VeteranValue=125
Bounty.EliteValue=250
[BuildingTypes]
1=LEDGER
[LEDGER]
Strength=300
Owner=Indigo,Ochre
Sight=6
TechLevel=-1
[Ledger]
Range=8
ROF=500
Damage=150
Speed=12
Projectile=Slow
Warhead=Arrival
[Slow]
Arcing=yes
AG=yes
[Warheads]
80=Arrival
[Arrival]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
[Ochre]
GivesBounty=${mode==="victim-country"||mode==="victim-pay"?"no":"yes"}
[Indigo]
GivesBounty=${mode==="victim-nopay"?"no":"yes"}`);
    const g=startBranchingCampaign(undefined,undefined,1,s=>s.replace("Credits=10","Credits=100")
      .replace("0=Guard,DEPOT,256,22,22,0,None", "0=Guard,DEPOT,256,"+(rank===undefined?"22,22":"25,26")+",0,"+(victimTransfer?"VICTTAG":"None"))
      .replace("Country=Ochre\nColor=Red","Country=Ochre\nColor=Red"+(mode==="broker-break"?"\nAllies=Broker":""))
      .replace("1=Guard\n[Lead]","1=Guard\n2=Broker\n[Lead]")
      .replace("[Structures]","[Broker]\nCountry=Indigo\nColor=Green\nCredits=30"+(mode==="broker-break"?"\nAllies=Guard":"")+"\n[Structures]")
      .replace("[Infantry]","1=Broker,"+(mode==="old-owner-enabler"?"DEPOT":"LEDGER")+",256,25,24,0,None,0,0,1,Guard,0,0,0,0,0\n2=Guard,DEPOT,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0\n"
          +(mode==="old-owner-enabler"?"3=Lead,LEDGER,256,19,20,0,None,0,0,1,Guard,0,0,0,0,0\n":"")+"[Infantry]")
      .replace("[Tags]","[Tags]"+(transfer?"\nSWITCHTAG=0,Switch side,SWITCH":"")+(victimTransfer?"\nVICTTAG=0,Victim change,VICT":"")+(alliance?"\nALLYTAG=0,Alliance change,ALLY":""))
      .replace("[Triggers]","[Triggers]"+(transfer?"\nSWITCH=Lead,<none>,Switch side,0,1,1,1,0":"")+(victimTransfer?"\nVICT=Guard,<none>,Victim change,0,1,1,1,0":"")+(alliance?"\nALLY="+(mode==="lead-ally"?"Lead":"Broker")+",<none>,Alliance change,0,1,1,1,0":""))
      .replace("[Events]","[Events]"+(transfer?"\nSWITCH=1,33,0,0":"")+(victimTransfer?"\nVICT=1,13,0,1":"")+(alliance?"\nALLY=1,13,0,1":""))
      .replace("[Actions]","[Actions]"+(transfer?(sourceDestroyed?"\nSWITCH=2":"\nSWITCH=1")+",14,0,"+(mode==="new-owner-friendly"||mode==="source-destroyed-friendly"?"Guard":"Broker")+",0,0,0,0,0"+(sourceDestroyed?",32,0,0,0,0,0,0,0":""):"")+
          (victimTransfer?"\nVICT=1,14,0,Broker,0,0,0,0,0":"")+(alliance?"\nALLY=1,"+(mode==="broker-break"?38:37)+",0,Guard,0,0,0,0,0":""))+
      "\n[Units]\n0=Lead,VAN,256,19,22,64,Guard,"+(transfer?"SWITCHTAG":"None")+",0,-1,0,0,0,-1,None,None,None,0\n"+(rank===undefined?"":"1=Guard,MARKER,256,22,22,64,Guard,None,"+rank+",-1,0,0,0,-1,None,None,None,0\n"),
      {edition:"none",rulesOverlay:rules,artOverlay:new IniFile("[LEDGER]\nFoundation=1x1\n[MARKER]\nVoxel=yes\n[VAN]\nFireUp=0")});
    const {game,local}=g, broker=game.getPlayerByHouseName("Broker"), guard=game.getPlayerByHouseName("Guard");
    const shooter=game.world.getAllObjects().find(o=>o.name==="VAN")! as any;
    const victim=game.world.getAllObjects().find(o=>o.name===(rank===undefined?"DEPOT":"MARKER")&&o.tile.rx===22)!;
    const shots=()=>game.world.getAllObjects().filter(o=>o.name==="Slow");
    const events:any[]=[],changes:any[]=[],destroyed:any[]=[];
    game.events.subscribe(EventType.AresBountyAward,(e:any)=>events.push({tick:game.currentTick,player:e.player.name,source:e.source.id,target:e.target.id,amount:e.amount}));
    game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(e.target===shooter||e.target===victim)changes.push({tick:game.currentTick,id:e.target.id,from:e.prevOwner?.name,to:e.target.owner?.name});});
    game.events.subscribe(EventType.AllianceChange,(e:any)=>changes.push({tick:game.currentTick,alliance:[e.alliance.players.first.name,e.alliance.players.second.name],changeType:e.changeType}));
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===victim||e.target===shooter)destroyed.push({tick:game.currentTick,id:e.target.id,source:e.attackerInfo?.obj?.id??null,creditPlayer:e.attackerInfo?.player?.name??null});});
    const read=()=>({tick:game.currentTick,lead:local.credits,broker:broker.credits,guard:guard.credits,source:shooter.owner?.name,sourceDead:shooter.isDestroyed,sourceInWorld:game.world.hasObjectId(shooter.id),victimOwner:victim.owner?.name,victimRank:victim.veteranLevel,brokerguard:game.alliances.areAllied(broker,guard),leadguard:game.alliances.areAllied(local,guard),kills:[local.getUnitsKilled(),broker.getUnitsKilled(),guard.getUnitsKilled()],scores:[local.score,broker.score,guard.score],victimHP:victim.healthTrait.getHitPoints(),victimDead:victim.isDestroyed,shots:shots().length});
    try{
        const before=read();
        const enablerOwners=[local.getOwnedObjects().some(o=>o.name==="LEDGER"),broker.getOwnedObjects().some(o=>o.name==="LEDGER")];
        g.actions.orderUnits([shooter.id],OrderType.Attack,victim.id);
        g.step();
        const flight=read();
        if(transfer){
            new UnitSelectionHandler(undefined,undefined,local,game.getUnitSelection(),undefined,2).selectSingleUnit(shooter);
            g.step();
        }
        const afterTransfer=read();
        g.step(16-game.currentTick);
        const beforeImpact=read();
        g.step(86);
        const end=read();
        return {mode,amount,rank,enablerOwners,before,flight,afterTransfer,beforeImpact,end,events,changes,destroyed,sourceId:shooter.id,victimId:victim.id};
    }finally{g.dispose();}
}
