import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {EngineType} from "@/engine/EngineType";
import {GAME_PROFILES} from "@/engine/GameProfile";
import {GameStatus} from "@/game/Game";
import {OrderType} from "@/game/order/OrderType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {FactoryType} from "@/game/rules/TechnoRules";
import {EventType} from "@/game/event/EventType";
import {startBranchingCampaign} from "./BranchingCampaign";
import type {YrAreaArmorProfile} from "@/game/rules/YrOrdinaryAreaArmorPolicy";
const stock={id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge} as YrAreaArmorProfile;
const actions=(...entries:[number,string|number][])=>[entries.length,...entries.flatMap(([id,p])=>[id,0,p,0,0,0,0,0])].join(",");
export type Variant={mode:"credit"|"demand"|"free"|"no-demand"|"preexisting"|"no-start";credits?:string;profile?:"stock"|"legacy"|"mod"|"ra2"|"npatch"|"phobos"|"mo";playerControl?:boolean;solo?:boolean;roster?:boolean;mpMap?:boolean;aliasCountry?:boolean;noCampaignOpts?:boolean};
export function authoredCreditMap(source:string,v:Variant){
 const production=v.mode==="no-start"?[]:[[3,1]] as [number,number][];
 const team=v.mode==="free"?[[7,"DEMANDTEAM"]]:v.mode==="no-demand"||v.mode==="credit"?[]:[[4,"DEMANDTEAM"]];
 return (v.mpMap?source.replace("NewINIFormat=4","NewINIFormat=4\nMultiplayerOnly=yes"):source).replace(/^PRIMARY=5,29,.*$/m,"PRIMARY="+actions(...production,...team as [number,string][],[56,9],[54,"PRIMARY"],[54,"ALTERNATE"]))
  .replace("99=19019\n[Houses]","99=19019\n2=24024\n[Houses]")
  .replace("Country=Ochre\nColor=Red","Country="+(v.aliasCountry?"1":"Ochre")+"\nColor=Red\nTechLevel=10\nIQ=0"+(v.credits===undefined?"":"\nCredits="+v.credits)+(v.playerControl?"\nPlayerControl=yes":""))
  .replace("0=Guard,DEPOT,256,22,22,0,None,0,0,1,Guard,0,0,0,0,0","0=Guard,DEPOT,256,22,22,0,None,0,0,1,Guard,0,0,0,0,0\n1=Guard,BARRACK,256,25,21,0,None,0,0,1,Guard,0,0,0,0,0\n2=Guard,VAULT,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0")
  .replace("[VariableNames]","2=Lead,SPYPROBE,256,21,23,1,Guard,0,None,0,0,0,0"+(v.mode==="preexisting"?"\n3=Guard,RANGER,256,24,20,1,Guard,0,None,0,0,0,0":"")+"\n[VariableNames]")
  .replace("7=BeaconArmed,0\n[Tags]","7=BeaconArmed,0\n8=TeamArrived,0\n9=StartInvoked,0\n10=CreditThreshold,0\n[Tags]\nCASHTAG=0,AI cash exceeds 100,CASH")
  .replace("[Triggers]","[Triggers]\nCASH=Guard,<none>,AI cash exceeds 100,0,1,1,1,0")
  .replace("[Events]","[Events]\nCASH=1,12,0,100")
  .replace("[Actions]","[Actions]\nCASH="+actions([56,10]))
  + "\n[TeamTypes]\n0=DEMANDTEAM\n[DEMANDTEAM]\nName=Single ordinary AI unit demand\nHouse=Guard\nTaskForce=DEMANDFORCE\nScript=DEMANDSCRIPT\nWaypoint=0\nGroup=-1\nPriority=7\nMax=1\nAutocreate=no\nReinforce=no\n[TaskForces]\n0=DEMANDFORCE\n[DEMANDFORCE]\n0=1,RANGER\n[ScriptTypes]\n0=DEMANDSCRIPT\n[DEMANDSCRIPT]\n0=3,2\n1=39,8\n";
}
const cfg=new IniFile(`[General]
BuildSpeed=0.02
SpyMoneyStealPercent=0.5
MaximumQueuedObjects=5
[DEPOT]
Power=100
TechLevel=-1
[BuildingTypes]
1=BARRACK
2=VAULT
[BARRACK]
Owner=Ochre
Strength=300
TechLevel=-1
Factory=InfantryType
Power=0
Sight=8
[VAULT]
Owner=Ochre
Strength=300
TechLevel=-1
Storage=100
Spyable=yes
Sight=5
[InfantryTypes]
1=RANGER
2=SPYPROBE
[RANGER]
Owner=Ochre
Strength=100
Cost=100
Armor=none
Speed=6
Sight=6
TechLevel=1
Prerequisite=BARRACK
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Selectable=yes
CanPassiveAquire=no
CanRetaliate=no
[SPYPROBE]
Owner=Indigo
Strength=100
Sight=8
Speed=6
TechLevel=-1
Agent=yes
Infiltrate=yes
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[NukePayload]
Damage=0
ROF=1
Range=1
Projectile=FixtureFlash
Warhead=DAMAGE
[FixtureFlash]
Inviso=yes
AG=yes
[Clear]
Track=100%
Wheel=100%
Foot=100%
Buildable=yes
`);
export const creditArt=new IniFile("[BARRACK]\nFoundation=1x1\n[VAULT]\nFoundation=1x1\n[RANGER]\n[SPYPROBE]\n");
export const creditRules=cfg;
export function profile(v:Variant){
 const name=v.profile??"stock";
 return {edition:name==="phobos"?"0.4.0.2" as const:"none" as const,npatchEdition:name==="npatch"?"extended-169" as const:"none" as const,
  yrAreaArmorProfile:name==="legacy"?undefined:name==="mo"?{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge}:name==="mod"?{...stock,activeMod:"authored-held"}:name==="ra2"?{id:"ra2",engine:EngineType.RedAlert2,activeEngine:EngineType.RedAlert2} as YrAreaArmorProfile:stock,rulesOverlay:cfg,artOverlay:creditArt};
}
export function runCreditDemand(v:Variant,limit=420){
 const b=startBranchingCampaign(undefined,v.noCampaignOpts?{} as any:undefined,1,s=>authoredCreditMap(s,v),profile(v),v.solo!==false,false,v.roster!==false);
 try{
  const g=b.game,p=b.local,ai=g.getPlayerByHouseName("Guard"),q=ai.production.getQueue(QueueType.Infantry),r=g.rules.getObject("RANGER",ObjectType.Infantry),births:any[]=[],infiltrations:any[]=[];
  g.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>births.push({tick:g.currentTick,owner:e.target.owner.name,id:e.target.id,name:e.target.name,paid:e.paid,price:e.target.purchaseValue,hp:e.target.healthTrait.getHitPoints()}));
  g.events.subscribe(EventType.BuildingInfiltration,(e:any)=>infiltrations.push({tick:g.currentTick,target:e.target?.name??null,owner:e.target?.owner?.name??null,credits:[p.credits,ai.credits]}));
  const read=()=>({tick:g.currentTick,hash:g.getHash(),rng:g.prng.getHash(),human:p.credits,ai:ai.credits,raw:ai.mapHouse.credits??null,mapSection:ai.mapHouse.section?.getString("Credits")??null,isAi:ai.isAi,aiEnabled:ai.productionEnabled,humanEnabled:p.productionEnabled,available:ai.production.isAvailableForProduction(r),canPay:ai.credits>=r.cost,price:r.cost,factory:ai.production.getPrimaryFactory(FactoryType.InfantryType)?.name??null,
   queue:{status:q.status,items:q.getAll().map(i=>[i.rules.name,i.creditsEach,i.creditsSpent,i.progress])},team:g.teamRuntime.captureState(),members:g.teamRuntime.getMembers("DEMANDTEAM"),ranges:ai.getOwnedObjects(true).filter(o=>o.name==="RANGER"&&!o.isDestroyed).map(o=>[o.id,o.tile.rx,o.tile.ry,o.healthTrait.getHitPoints()]),started:g.triggers.getLocalVariable(9),cash:g.triggers.getLocalVariable(10),arrived:g.triggers.getLocalVariable(8),ended:g.status===GameStatus.Ended,bots:g.botManager["bots"].size});
  const initial=read(),rows=[initial];b.select("primary");let ordered=false;
  for(let i=0;i<limit&&g.status!==GameStatus.Ended;i++){
   if(v.mode==="credit"&&!ordered&&g.currentTick===10){const spy=p.getOwnedObjects().find(o=>o.name==="SPYPROBE")!,vault=ai.getOwnedObjects().find(o=>o.name==="VAULT")!;b.actions.orderUnits([spy.id],OrderType.Occupy,vault.id);ordered=true;}
   b.step();rows.push(read());
  }
  return {v,initial,rows,births,infiltrations,records:b.replay.actionRecords.map(a=>[a.tick,a.playerId,a.actionType,[...a.data]]),final:rows.at(-1),campaign:g.campaignResult??null};
 }finally{b.dispose();}
}
