// Entirely original ordinary spy-and-cash campaign fixture.
import {IniFile} from "@/data/IniFile";
import {GameStatus} from "@/game/Game";
import {EventType} from "@/game/event/EventType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {createCampaignLaunch} from "@/campaign/CampaignSession";
import {campaignLaunchToGameScreenParams} from "@/campaign/CampaignLaunch";
import type {Replay} from "@/network/gamestate/Replay";
import {startBranchingCampaign,campaignCatalog} from "./BranchingCampaign";
import {creditRules,creditArt,profile,type Variant} from "./YrStockCampaignAiCreditScenario";
export type SpyVariant=Partial<Variant>&{kind?:"normal"|"manual"|"friendly"|"nonspyable"|"empty"|"ambiguous"|"nonbuilding"|"bad-waypoint"|"tail"|"multi"|"missing"|"nonagent"|"noninfiltrate"|"reinforcement"|"sparse"|"nonstorage"|"actor-loss"|"actor-transfer"|"target-loss"|"target-transfer"|"target-hostile-transfer"|"stop"|"retarget"|"cancel"|"compete"|"paid"|"settled";noMarker?:boolean};
const ops=(...actions:[number,string|number][])=>[actions.length,...actions.flatMap(([id,p])=>[id,0,p,0,0,0,0,0])].join(",");
export function spyWaypointMap(source:string,v:SpyVariant={}){
 const kind=v.kind??"normal";
 let s=source.replace("99=19019\n[Houses]","99=19019\n2=22024\n[Houses]")
  .replace("Country=Ochre\nColor=Red","Country=Ochre\nColor=Red\nTechLevel=10\nIQ=0\nCredits=2")
  .replace("[Infantry]",`1=${kind==="friendly"?"Lead":"Guard"},VAULT,256,${kind==="empty"||kind==="nonbuilding"?"27,25":"24,22"},0,VAULTTAG,0,0,1,Guard,0,0,0,0,0\n[Infantry]`)
  .replace("[VariableNames]",(["missing","reinforcement","paid"].includes(kind)?"":"2=Lead,SPYPROBE,256,19,19,1,Guard,0,None,0,0,0,0\n")+
    (kind==="multi"?"3=Lead,SPYPROBE,256,20,19,1,Guard,0,None,0,0,0,0\n":"")+
    (kind==="ambiguous"||kind==="nonbuilding"?"4=Guard,MECHANIC,256,24,22,1,Guard,0,None,0,0,0,0\n":"")+"[VariableNames]")
  .replace("PRIMARY=1,33,0,0","PRIMARY=1,13,0,1")
  .replace(/^PRIMARY=5,.+$/m,"PRIMARY="+ops([kind==="reinforcement"?7:4,"SPYTEAM"],[54,"ALTERNATE"],[54,"PRIMARY"]))
  .replace("7=BeaconArmed,0\n[Tags]","7=BeaconArmed,0\n8=ActualInfiltration,0\n[Tags]\nVAULTTAG=0,Actual spied building,SPYCONTACT")
  .replace("[Triggers]","[Triggers]\nSPYCONTACT=Guard,<none>,Real infiltration,0,1,1,1,0")
  .replace("VICTORY=1,36,0,8","VICTORY=2,36,0,8,12,0,100\nSPYCONTACT=1,2,0,Lead")
  .replace("[Actions]","[Actions]\nSPYCONTACT="+ops([56,8]));
 if(["actor-loss","actor-transfer","target-loss","target-transfer","target-hostile-transfer","cancel","compete"].includes(kind)){
   const actor=kind.startsWith("actor"),target=kind.startsWith("target");
   if(actor)s=s.replace("2=Lead,SPYPROBE,256,19,19,1,Guard,0,None","2=Lead,SPYPROBE,256,19,19,1,Guard,0,CHANGETAG");
   if(target)s=s.replace("0,VAULTTAG,0,0,1","0,CHANGETAG,0,0,1");
   s=s.replace("[Tags]","[Tags]\nCHANGETAG=0,Actual change,CHANGE")
    .replace("[Triggers]","[Triggers]\nCHANGE=Lead,<none>,Timed ordinary change,0,1,1,1,0")
    .replace("[Events]","[Events]\nCHANGE=1,13,0,4")
    .replace("[Actions]","[Actions]\nCHANGE="+ops([kind==="compete"?4:kind==="cancel"?5:kind.endsWith("transfer")?14:32,kind==="cancel"||kind==="compete"?"SPYTEAM":kind==="actor-transfer"?"Guard":kind==="target-transfer"?"Lead":kind==="target-hostile-transfer"?"Support":0]));
 }
 if(kind==="target-hostile-transfer")s=s.replace("1=Guard\n[Lead]","1=Guard\n2=Support\n[Lead]")
   .replace("[Structures]","[Support]\nCountry=Ochre\nColor=Blue\nCredits=2\nIQ=0\n[Structures]");
 if(kind==="paid")s=s.replace("Credits=10\n","Credits=300\n")
   .replace("[Infantry]","2=Lead,BARRACK,256,25,21,0,None,0,0,1,Guard,0,0,0,0,0\n[Infantry]")
   .replace(/^PRIMARY=3,.+$/m,"PRIMARY="+ops([3,0],[54,"PRIMARY"]))
   .replace(/^ALTERNATE=5,.+$/m,"ALTERNATE="+ops([4,"SPYTEAM"],[54,"ALTERNATE"]))
   .replace("VICTORY=2,36,0,8,12,0,100","VICTORY=2,36,0,8,12,0,250");
 if(kind==="settled")s=s.replace(/^PRIMARY=3,.+$/m,"PRIMARY="+ops([4,"SPYTEAM"],[54,"PRIMARY"]))
   .replace(/^ALTERNATE=5,.+$/m,"ALTERNATE="+ops([56,7],[54,"ALTERNATE"]))
   .replace("VICTORY=2,36,0,8,12,0,100","VICTORY=3,36,0,8,12,0,100,36,0,7");
 if(kind==="retarget")s=s.replace("[Infantry]","2=Guard,VAULT,256,25,24,0,None,0,0,1,Guard,0,0,0,0,0\n[Infantry]");
 return s+`\n[TeamTypes]\n0=SPYTEAM\n[SPYTEAM]\nName=Ordinary spy mission\nHouse=Lead\nTaskForce=SPYFORCE\nScript=SPYSCRIPT\nWaypoint=0\n[TaskForces]\n0=SPYFORCE\n[SPYFORCE]\n0=${kind==="multi"?2:1},SPYPROBE\n[ScriptTypes]\n0=SPYSCRIPT\n[SPYSCRIPT]\nName=Spy at actual waypoint\n${kind==="sparse"?"1":"0"}=15,${kind==="bad-waypoint"?9999:2}\n${kind==="tail"?"1=39,8\n":""}`;
}
export function spyWaypointRules(v:SpyVariant={}){
 const rules=creditRules.clone();
 if(v.kind==="nonspyable")rules.mergeWith(new IniFile("[VAULT]\nSpyable=no\n"));
 if(v.kind==="nonstorage")rules.mergeWith(new IniFile("[VAULT]\nStorage=0\n"));
 if(v.kind==="nonagent")rules.mergeWith(new IniFile("[SPYPROBE]\nAgent=no\n"));
 if(v.kind==="noninfiltrate")rules.mergeWith(new IniFile("[SPYPROBE]\nInfiltrate=no\n"));
 if(v.kind==="paid")rules.mergeWith(new IniFile("[BARRACK]\nOwner=Indigo,Ochre\n[SPYPROBE]\nTechLevel=1\nCost=100\nPrerequisite=BARRACK\n"));
 return rules;
}
export function startSpyWaypoint(v:SpyVariant={},resume?:Replay,viewer=false){
 const opts={...(resume?.gameOpts??campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts)};
 if(v.noMarker)delete opts.stockTeamObjectiveScripts;
 const scoped=profile({mode:"credit",...v});scoped.rulesOverlay=spyWaypointRules(v);scoped.artOverlay=creditArt;
 const x=startBranchingCampaign(resume,opts,1,s=>spyWaypointMap(s,v),scoped,v.solo!==false,viewer,true);
 const g=x.game,p=x.local,enemy=g.getPlayerByHouseName("Guard"),target=g.world.getAllObjects().find(o=>o.name==="VAULT") as any,decoy=g.world.getAllObjects().find(o=>o.name==="DEPOT") as any;
 const actors:any[]=g.world.getAllObjects().filter(o=>o.name==="SPYPROBE");
 const events:any[]=[];
 const otherVault=g.world.getAllObjects().find(o=>o.name==="VAULT"&&o!==target);
 const off=[
  g.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target?.name==="SPYPROBE")events.push({kind:"paidBirth",tick:g.currentTick,id:e.target.id,paid:e.paid,price:e.target.purchaseValue,hp:e.target.healthTrait.getHitPoints()});}),
  g.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(e.target===target||e.target.name==="SPYPROBE")events.push({kind:"owner",tick:g.currentTick,id:e.target.id,from:e.prevOwner?.name,to:e.target.owner.name});}),
  g.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(e.gameObject.name==="SPYPROBE"&&!actors.includes(e.gameObject))actors.push(e.gameObject);}),
  g.events.subscribe(EventType.EnterObject,(e:any)=>{if(e.target===target)events.push({kind:"enter",tick:g.currentTick,target:e.target.id,actor:e.source?.id??null,banks:[p.credits,enemy.credits]});}),
  g.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(e.gameObject.name==="SPYPROBE")events.push({kind:"unspawn",tick:g.currentTick,actor:e.gameObject.id,banks:[p.credits,enemy.credits]});}),
  g.events.subscribe(EventType.BuildingInfiltration,(e:any)=>{if(e.target===target||e.target===otherVault)events.push({kind:"infiltration",tick:g.currentTick,target:e.target.id,actor:e.source.id,owner:e.target.owner.name,banks:[p.credits,enemy.credits]});}),
  g.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===target||e.target.name==="SPYPROBE")events.push({kind:"destroy",tick:g.currentTick,id:e.target.id,actor:e.attackerInfo?.obj?.id??null,incidental:!!e.incidental});})
 ];
 const obj=(o:any)=>({id:o.id,name:o.name,hp:o.healthTrait.getHitPoints(),owner:o.owner.name,tile:[o.tile.rx,o.tile.ry],spawned:o.isSpawned,destroyed:o.isDestroyed,disposed:o.isDisposed,world:g.world.hasObjectId(o.id),owned:o.owner.getOwnedObjectById(o.id)===o});
 const read=()=>({tick:g.currentTick,hash:g.getHash(),rng:g.prng.getHash(),profile:g.rules.yrOrdinaryAreaArmorPolicy,banks:[p.credits,enemy.credits],raw:[p.mapHouse.credits,enemy.mapHouse.credits],
  ...(v.kind==="target-hostile-transfer"?{supportBank:g.getPlayerByHouseName("Support").credits,targetHostile:!g.areFriendly(actors[0],target)}:{}),
  team:g.teamRuntime.captureState(),actors:actors.map(o=>({...obj(o),idle:o.unitOrderTrait.isIdle(),tasks:o.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name),agent:!!o.agentTrait})),
  target:obj(target),decoy:obj(decoy),occupants:g.map.tileOccupation.getObjectsOnTile(g.map.getTileAtWaypoint(2)).map((o:any)=>[o.id,o.name]),
  flag:g.triggers.getLocalVariable(8),ended:g.status===GameStatus.Ended,result:g.campaignResult?{victory:g.campaignResult.victory,scripted:g.campaignResult.scripted,next:g.campaignResult.nextScenario}:null});
 let paidSelected=false;
 return {...x,actors,read,events,target,decoy,act(){
   const t=g.currentTick,a=actors[0];
   if(v.kind==="manual"&&t===30)x.actions.orderUnits([a.id],OrderType.Occupy,target.id);
   if(v.kind==="stop"&&t===60)x.actions.orderUnits([a.id],OrderType.Stop);
   if(v.kind==="retarget"&&t===60)x.actions.orderUnits([a.id],OrderType.Occupy,otherVault!.id);
   if(v.kind==="paid"){
     if(t===20)x.actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SPYPROBE",1);
     const f=g.world.getAllObjects().find(o=>o.name==="BARRACK") as any;
     if(a?.unitOrderTrait.isIdle()&&f?.factoryTrait.status===0&&!f.factoryTrait.deliveringUnit&&!paidSelected){paidSelected=true;x.select("alternate");}
   }
   if(v.kind==="settled"&&t===160)x.select("alternate");
 },dispose(){off.forEach(f=>f());x.dispose();}};
}
export function observeSpyWaypoint(v:SpyVariant={},limit=320){
 const x=startSpyWaypoint(v);try{
  const rows=[x.read()];while(!x.read().ended&&x.game.currentTick<limit){x.act();x.step();rows.push(x.read());}
  return {rows,events:x.events.slice(),records:x.replay.actionRecords.map(a=>({tick:a.tick,type:a.actionType,bytes:[...a.data]}))};
 }finally{x.dispose();}
}
