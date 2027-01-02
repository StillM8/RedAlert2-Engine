// Original fictional campaign workshop: independent objective requires genuine production.
import {IniFile} from "@/data/IniFile";
import {GameStatus} from "@/game/Game";
import {EventType} from "@/game/event/EventType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {FactoryType} from "@/game/rules/TechnoRules";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {createCampaignLaunch} from "@/campaign/CampaignSession";
import {campaignLaunchToGameScreenParams} from "@/campaign/CampaignLaunch";
import type {Replay} from "@/network/gamestate/Replay";
import {startBranchingCampaign,campaignCatalog} from "./BranchingCampaign";
import {creditRules,creditArt,profile,authoredCreditMap,type Variant} from "./YrStockCampaignAiCreditScenario";
export type BuildInfantryVariant=Partial<Variant>&{kind?:"free"|"paid"|"delayed"|"overwrite"|"free-other"|"cancel"|"wrong-type"|"preplaced"|"reentry"|"ai-paid"|"ai-both"|"cancel-after";noMarker?:boolean;noncanonical?:boolean;closeEnough?:number;watchScout?:boolean;tailControl?:"retarget"|"stop"|"blocker-move"|"queue-next"};
const ops=(...actions:[number,string|number][])=>[actions.length,...actions.flatMap(([id,p])=>[id,0,p,0,0,0,0,0])].join(",");
export function buildInfantryMap(source:string,v:BuildInfantryVariant={}){
 const kind=v.kind??"free",delayed=["delayed","overwrite","free-other","reentry","cancel-after"].includes(kind);
 if(kind==="ai-paid"||kind==="ai-both"){
   let ai=authoredCreditMap(source,{mode:"demand",credits:"2"})
    .replace("1=39,8","1=39,11")
    .replace("[Tags]","[Tags]\nBUILDTAG=0,Paid infantry,BUILDWATCH")
    .replace("[Triggers]","[Triggers]\nBUILDWATCH=Lead,<none>,Real local infantry complete,0,1,1,1,0")
    .replace("[Events]","[Events]\nBUILDWATCH=1,21,0,1")
    .replace("[Actions]","[Actions]\nBUILDWATCH="+ops([56,8]));
   if(kind==="ai-both")ai=ai.replace("[Tags]","[Tags]\nGUARDBUILDTAG=0,Guard paid infantry,GUARDBUILD").replace("[Triggers]","[Triggers]\nGUARDBUILD=Guard,<none>,Actual Guard infantry complete,0,1,1,1,0").replace("[Events]","[Events]\nGUARDBUILD=1,21,0,1").replace("[Actions]","[Actions]\nGUARDBUILD="+ops([56,12]));
   return ai;
 }
 let s=source.replace("Credits=10\n","Credits=300\n")
   .replace("[Infantry]","1=Lead,BARRACK,256,25,21,0,None,0,0,1,Guard,0,0,0,0,0\n"+
     (kind==="reentry"?"2=Lead,SHELTER,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0\n":"")+"[Infantry]")
   .replace("[VariableNames]",(["preplaced","reentry"].includes(kind)?"2=Lead,RANGER,256,19,19,1,Guard,0,None,0,0,0,0\n":"")+"[VariableNames]")
   .replace("PRIMARY=1,33,0,0","PRIMARY=1,13,0,1")
   .replace(/^PRIMARY=5,.+$/m,"PRIMARY="+ops([kind==="free"?7:3,kind==="free"?"FREETEAM":0],[54,"ALTERNATE"],[54,"PRIMARY"]))
   .replace("7=BeaconArmed,0\n[Tags]","7=BeaconArmed,0\n8=RealInfantryObjective,0\n[Tags]\nBUILDTAG=0,Actual build,BUILDWATCH")
   .replace("[Triggers]",`[Triggers]\nBUILDWATCH=Lead,<none>,Real infantry complete,${delayed?1:0},1,1,1,0`)
   .replace("[Events]","[Events]\nBUILDWATCH=1,21,0,1")
   .replace("[Actions]","[Actions]\nBUILDWATCH="+ops([56,8]));
 if(v.noncanonical)s=s.replace("BUILDWATCH=1,21,0,1","BUILDWATCH=1,21,0,01");
 if(v.watchScout)s=s.replace("BUILDWATCH=1,21,0,1","BUILDWATCH=1,21,0,3");
 if(delayed)s=s.replace("[Tags]","[Tags]\nENABLETAG=0,Enable objective,ENABLE").replace("[Triggers]","[Triggers]\nENABLE=Lead,<none>,Enable actual objective,0,1,1,1,0")
   .replace("[Events]","[Events]\nENABLE=1,13,0,"+(kind==="reentry"?8:16))
   .replace("[Actions]","[Actions]\nENABLE="+ops([53,"BUILDWATCH"]));
 if(kind==="free-other")s=s.replace("[Tags]","[Tags]\nSCOUTTAG=0,Free arrival,SCOUTARRIVE").replace("[Triggers]","[Triggers]\nSCOUTARRIVE=Lead,<none>,Ordinary free alternate,0,1,1,1,0")
   .replace("[Events]","[Events]\nSCOUTARRIVE=1,13,0,12")
   .replace("[Actions]","[Actions]\nSCOUTARRIVE="+ops([7,"FREETEAM"]));
 return s+`\n[TeamTypes]\n0=FREETEAM\n[FREETEAM]\nName=Ordinary free arrival\nHouse=Lead\nTaskForce=FREEFORCE\nWaypoint=0\n[TaskForces]\n0=FREEFORCE\n[FREEFORCE]\n0=1,${kind==="free-other"?"SCOUT":"RANGER"}\n`;
}
export function buildInfantryRules(v:BuildInfantryVariant={}){
 const rules=creditRules.clone();
 rules.mergeWith(new IniFile(`[BARRACK]\nOwner=Indigo,Ochre\n[RANGER]\nOwner=Indigo,Ochre\n[InfantryTypes]\n3=SCOUT\n[SCOUT]\nOwner=Indigo,Ochre\nStrength=100\nCost=100\nArmor=none\nSpeed=6\nSight=6\nTechLevel=1\nPrerequisite=BARRACK\nMovementZone=Infantry\nSpeedType=Foot\nLocomotor={4A582744-9839-11d1-B709-00A024DDAFD1}\nCanPassiveAquire=no\nCanRetaliate=no\n`));
 if(v.kind==="reentry")rules.mergeWith(new IniFile("[BuildingTypes]\n3=SHELTER\n[SHELTER]\nStrength=400\nArmor=steel\nOwner=Indigo\nTechLevel=1\nCanBeOccupied=yes\nMaxNumberOccupants=3\nSight=6\nCanPassiveAquire=no\nCanRetaliate=no\n[RANGER]\nOccupier=yes\nOccupyWeapon=UrbanProbe\n[UrbanProbe]\nDamage=5\nRange=2\nROF=60\nSpeed=100\nProjectile=FixtureFlash\nWarhead=DAMAGE\n"));
 if(v.closeEnough!==undefined)rules.mergeWith(new IniFile("[General]\nCloseEnough="+v.closeEnough+"\n"));
 return rules;
}
export function buildInfantryArt(){const art=creditArt.clone();art.mergeWith(new IniFile("[SCOUT]\n[SHELTER]\nFoundation=1x1\n"));return art;}
export function startBuildInfantry(v:BuildInfantryVariant={},resume?:Replay,viewer=false){
 const opts={...(resume?.gameOpts??campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts)};
 if(v.noMarker)delete opts.stockTeamObjectiveScripts;
 const scoped=profile({mode:"credit",...v});scoped.rulesOverlay=buildInfantryRules(v);scoped.artOverlay=buildInfantryArt();
 const x=startBranchingCampaign(resume,opts,1,s=>buildInfantryMap(s,v),scoped,v.solo!==false,viewer,true);
 const g=x.game,p=x.local,enemy=g.getPlayerByHouseName("Guard"),host=g.world.getAllObjects().find(o=>o.name==="SHELTER") as any;
 const refs:any[]=g.world.getAllObjects().filter(o=>["RANGER","SCOUT"].includes(o.name));
 const events:any[]=[];
 const off=[g.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(["RANGER","SCOUT"].includes(e.gameObject?.name)){const a=e.gameObject;if(!refs.includes(a))refs.push(a);events.push({kind:"spawn",tick:g.currentTick,id:a.id,owner:a.owner.name,name:a.name,price:a.purchaseValue??null});}}),
  g.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(["RANGER","SCOUT"].includes(e.target?.name))events.push({kind:"factory",tick:g.currentTick,id:e.target.id,owner:e.target.owner.name,name:e.target.name,paid:e.paid,price:e.target.purchaseValue??null});}),
  g.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(["RANGER","SCOUT"].includes(e.gameObject?.name))events.push({kind:"unspawn",tick:g.currentTick,id:e.gameObject.id,owner:e.gameObject.owner.name,name:e.gameObject.name});})];
 const read=()=>{
  const q=p.production.getQueue(QueueType.Infantry),eq=enemy.production.getQueue(QueueType.Infantry);
  return {tick:g.currentTick,hash:g.getHash(),rng:g.prng.getHash(),profile:g.rules.yrOrdinaryAreaArmorPolicy,banks:[p.credits,enemy.credits],
    queue:q.captureState(),enemyQueue:eq.captureState(),factory:p.production.getPrimaryFactory(FactoryType.InfantryType)?.factoryTrait?.deliveringUnit?.id??null,
    enemyFactory:enemy.production.getPrimaryFactory(FactoryType.InfantryType)?.factoryTrait?.deliveringUnit?.id??null,
    actors:refs.map(a=>({id:a.id,name:a.name,index:a.rules.index,owner:a.owner.name,tile:[a.tile.rx,a.tile.ry],hp:a.healthTrait.getHitPoints(),world:g.world.hasObjectId(a.id),owned:a.owner.getOwnedObjectById(a.id)===a,limbo:!!a.limboData,price:a.purchaseValue??null,idle:a.unitOrderTrait.isIdle(),tasks:a.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)})),
    host:host?{id:host.id,occupants:host.garrisonTrait.getOccupantsInEntryOrder().map((a:any)=>a.id)}:null,
    started:p.productionEnabled,latch:g.triggers.captureState().stockBuiltInfantry??null,guardFlag:g.triggers.getLocalVariable(12),watch:g.triggers.captureState().instances.find((t:any)=>t.id==="BUILDWATCH"),flag:g.triggers.getLocalVariable(8),otherFlag:g.triggers.getLocalVariable(11),ended:g.status===GameStatus.Ended,
    result:g.campaignResult?{victory:g.campaignResult.victory,scripted:g.campaignResult.scripted,next:g.campaignResult.nextScenario}:null};
 };
 let selected=false;
 function act(){const k=v.kind??"free",t=g.currentTick;
  if((k==="ai-paid"||k==="ai-both")&&!selected){selected=true;x.select("primary");}
  if(["paid","delayed","overwrite","free-other","cancel","wrong-type","cancel-after"].includes(k)&&t===20)x.actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,k==="wrong-type"?"SCOUT":"RANGER",1);
  if((k==="overwrite"||k==="cancel-after")&&t===100)x.actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SCOUT",1);
  if(k==="cancel-after"&&t===110)x.actions.unqueueFromProduction(QueueType.Infantry,ObjectType.Infantry,"SCOUT",1);
  if(k==="cancel"&&t===30)x.actions.unqueueFromProduction(QueueType.Infantry,ObjectType.Infantry,"RANGER",1);
  if(k==="reentry"&&t===10)x.actions.orderUnits([refs[0].id],OrderType.Occupy,host.id);
  if(k==="reentry"&&t===150)x.actions.orderUnits([host.id],OrderType.Deploy,host.id);
  if(k==="overwrite"&&v.tailControl==="retarget"&&t===195)x.actions.orderUnits([refs.find(a=>a.name==="SCOUT").id],OrderType.Move,29,24);
  if(k==="overwrite"&&v.tailControl==="stop"&&t===195)x.actions.orderUnits([refs.find(a=>a.name==="SCOUT").id],OrderType.Stop);
  if(k==="overwrite"&&v.tailControl==="blocker-move"&&t===180)x.actions.orderUnits([refs.find(a=>a.name==="RANGER").id],OrderType.Move,20,20);
  if(k==="overwrite"&&v.tailControl==="queue-next"&&t===180)x.actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"RANGER",1);
 }
 return {...x,read,events,refs,act,dispose(){off.forEach(f=>f());x.dispose();}};
}
export function observeBuildInfantry(v:BuildInfantryVariant={},limit=360){
 const x=startBuildInfantry(v);try{const rows=[x.read()];while(!x.read().ended&&x.game.currentTick<limit){x.act();x.step();rows.push(x.read());}
 return {rows,events:x.events.slice(),records:x.replay.actionRecords.map(a=>({tick:a.tick,type:a.actionType,bytes:[...a.data]}))};
 }finally{x.dispose();}
}
