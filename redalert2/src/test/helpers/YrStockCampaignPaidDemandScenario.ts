import { IniFile } from "@/data/IniFile";
import { startBranchingCampaign } from "./BranchingCampaign";
import { authoredCreditMap, profile, type Variant } from "./YrStockCampaignAiCreditScenario";
import { ObjectType } from "@/engine/type/ObjectType";
import { EventType } from "@/game/event/EventType";
import { GameStatus } from "@/game/Game";
import { QueueType } from "@/game/player/production/ProductionQueue";
import { FactoryType } from "@/game/rules/TechnoRules";
import { OrderType } from "@/game/order/OrderType";
import type { Replay } from "@/network/gamestate/Replay";
export type PaidVariant = Partial<Variant>&{teamCount?:number;preplacedPair?:boolean;extraTaskMember?:boolean;pairBlocker?:"distant"|"late";actionAt?:number;actorOrdinal?:number;teamGroup?:string|null;taskForceGroup?:string|null;scenario?:"normal"|"destroy-before"|"destroy-paid"|"competing"|"factory-loss"|"no-factory"|"bad-group"|"delayed-start"|"settled"|"human"|"unsupported"|"multifactory"|"discounted"|"country-discount"|"actor-killed"|"actor-transferred"|"factory-destroyed"|"other-house"|"exit-actor-killed"|"exit-actor-transferred"|"exit-factory-destroyed"; };
const ops=(...actions:[number,string|number][])=>[actions.length,...actions.flatMap(([id,p2])=>[id,0,p2,0,0,0,0,0])].join(",");
export function paidDemandMap(source:string,v:PaidVariant={}) {
 const scenario=v.scenario??"normal";
 let s=authoredCreditMap(source,{mode:"demand",credits:"2",...v});
 const taskGroup=v.taskForceGroup===undefined?(scenario==="bad-group"?"5":"-2"):v.taskForceGroup;
 s=s.replace("[DEMANDFORCE]\n0=1,RANGER","[DEMANDFORCE]\n"+(taskGroup===null?"":"Group="+taskGroup+"\n")+"0=1,RANGER");
 if(v.teamGroup!==undefined)s=s.replace("Group=-1\nPriority=7",(v.teamGroup===null?"":"Group="+v.teamGroup+"\n")+"Priority=7");
 if(scenario==="human")s=s.replace("House=Guard\nTaskForce=DEMANDFORCE","House=Lead\nTaskForce=DEMANDFORCE");
 if(scenario==="unsupported")s=s.replace("1=39,8\n","1=39,8\n2=50,1\n");
 if(scenario==="multifactory")s=s.replace("2=Guard,VAULT,","3=Guard,BARRACK,256,27,21,0,None,0,0,1,Guard,0,0,0,0,0\n2=Guard,VAULT,");
 if(scenario==="factory-loss")s=s.replace("1=Lead,MECHANIC,256,20,21","1=Lead,MECHANIC,256,24,21");
 if(scenario==="delayed-start")s=s.replace(/^PRIMARY=5,3,.*$/m,"PRIMARY="+ops([4,"DEMANDTEAM"],[56,9],[54,"PRIMARY"]))
  .replace(/^ALTERNATE=5,28,.*$/m,"ALTERNATE="+ops([3,1],[54,"ALTERNATE"]));
 if(scenario==="settled")s=s.replace(/^PRIMARY=5,3,.*$/m,"PRIMARY="+ops([3,1],[4,"DEMANDTEAM"],[56,9],[54,"PRIMARY"]))
  .replace(/^ALTERNATE=5,28,.*$/m,"ALTERNATE="+ops([1,"Lead"],[54,"ALTERNATE"]))
  .replace(/^VICTORY=1,36,0,8$/m,"VICTORY=1,36,0,7");
 if(scenario==="other-house"){
  s=s.replace("[Houses]\n0=Lead\n1=Guard","[Houses]\n0=Lead\n1=Guard\n2=Support")
   .replace("[Structures]","[Support]\nCountry=Ochre\nCredits=2\nTechLevel=10\nIQ=0\nColor=Green\n[Structures]")
   .replace("2=Guard,VAULT,","3=Support,BARRACK,256,27,21,0,None,0,0,1,Guard,0,0,0,0,0\n2=Guard,VAULT,")
   .replace("0=DEMANDTEAM\n[DEMANDTEAM]","0=DEMANDTEAM\n1=OTHERTEAM\n[DEMANDTEAM]")
   .concat("\n[OTHERTEAM]\nName=Independent house team\nHouse=Support\nTaskForce=DEMANDFORCE\nScript=DEMANDSCRIPT\nWaypoint=0\nGroup=-1\nPriority=7\nMax=1\nAutocreate=no\nReinforce=no\n");
  s=s.replace(/^PRIMARY=5,3,.*$/m,"PRIMARY="+ops([3,1],[4,"DEMANDTEAM"],[56,9],[54,"PRIMARY"]))
    .replace(/^ALTERNATE=5,28,.*$/m,"ALTERNATE="+ops([3,2],[4,"OTHERTEAM"],[54,"ALTERNATE"]));
 }
 if(scenario==="no-factory")s=s.replace(/^1=Guard,BARRACK,.*\n/m,"");
 if(["destroy-before","destroy-paid","competing"].includes(scenario)){
  s=s.replace(/^PRIMARY=5,3,.*$/m,"PRIMARY="+ops([3,1],[4,"DEMANDTEAM"],[56,9],[54,"PRIMARY"]));
  s=s.replace(/^ALTERNATE=5,28,.*$/m,"ALTERNATE="+ops([scenario==="competing"?4:5,scenario==="competing"?"OTHERTEAM":"DEMANDTEAM"],[54,"ALTERNATE"]));
  if(scenario==="competing")s=s.replace("0=DEMANDTEAM\n[DEMANDTEAM]","0=DEMANDTEAM\n1=OTHERTEAM\n[DEMANDTEAM]").concat("\n[OTHERTEAM]\nName=Competing demand\nHouse=Guard\nTaskForce=DEMANDFORCE\nScript=DEMANDSCRIPT\nWaypoint=0\nGroup=-1\nPriority=7\nMax=1\nAutocreate=no\nReinforce=no\n");
 }
 if(v.teamCount!==undefined)s=s.replace("0=1,RANGER","0="+v.teamCount+",RANGER");
 if(v.extraTaskMember)s=s.replace("0="+(v.teamCount??1)+",RANGER","0="+(v.teamCount??1)+",RANGER\n1=1,SPYPROBE");
 if(v.preplacedPair)s=s.replace("[VariableNames]","4=Guard,RANGER,256,24,19,1,Guard,0,None,0,0,0,0\n[VariableNames]");
 if(v.pairBlocker==="distant"){
  const cells=[[24,21],[24,23],[25,23],[26,21],[26,22],[26,23]];
  s=s.replace("[Infantry]",cells.map(([x,y],i)=>(3+i)+"=Lead,BLOCKER,256,"+x+","+y+",0,None,0,0,1,Guard,0,0,0,0,0").join("\n")+"\n[Infantry]");
 }
 if(v.pairBlocker==="late"){
  s=s.replace("Credits=10\n","Credits=1000\n").replace("[Infantry]","3=Lead,DEPOT,256,29,23,0,None,0,0,1,Guard,0,0,0,0,0\n[Infantry]");
  s=s.replace(/^PRIMARY=5,3,.*$/m,"PRIMARY="+ops([3,0],[3,1],[4,"DEMANDTEAM"],[56,9],[54,"PRIMARY"],[54,"ALTERNATE"]));
 }
 return s;
}
export function startPaidDemand(v:PaidVariant={},resume?:Replay,viewerReplay=false){
 const p=profile({mode:"demand",...v});
 if(v.scenario==="country-discount")p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile("[Ochre]\nCostInfantryMult=0.5"));
 if(v.scenario==="discounted")p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile("[DEPOT]\nFactoryPlant=yes\nInfantryCostBonus=0.5"));
 if(["actor-killed","actor-transferred","factory-destroyed","exit-actor-killed","exit-actor-transferred","exit-factory-destroyed"].includes(v.scenario??"")){
  const transfer=v.scenario==="actor-transferred"||v.scenario==="exit-actor-transferred";
  const protectFactory=v.scenario==="exit-actor-killed";
  p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile("[MECHANIC]\nEngineer=no\nPrimary=ProofWeapon\nSight=15\nCanPassiveAquire=no\nCanRetaliate=no\n[ProofWeapon]\nDamage="+(transfer?"1":"500")+"\nROF=600\nRange=12\nSpeed=100\nProjectile=ProofProjectile\nWarhead="+(transfer?"ProofControl":protectFactory?"ProofLethal":"DAMAGE")+"\n[ProofProjectile]\nInviso=yes\nAG=yes\n[Warheads]\n80=ProofControl\n[ProofControl]\nMindControl=yes\nVerses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%"));
  if(protectFactory)p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile("[BARRACK]\nArmor=heavy\n[Warheads]\n81=ProofLethal\n[ProofLethal]\nCellSpread=0\nVerses=100%,100%,100%,100%,100%,1%,100%,100%,100%,100%,100%"));
 }
 if(v.scenario==="factory-loss")p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile("[BARRACK]\nCapturable=yes"));
 if(v.pairBlocker){
  p.rulesOverlay=p.rulesOverlay.clone().mergeWith(new IniFile("[BuildingTypes]\n3=BLOCKER\n[BLOCKER]\nOwner=Indigo\nStrength=300\nTechLevel=1\nCost=80\nBuildCat=Power\nAdjacent=5\nBaseNormal=yes\nPower=100\n[DEPOT]\nConstructionYard=yes\nFactory=BuildingType\nPower=1000\nBaseNormal=yes"));
  p.artOverlay=p.artOverlay.clone().mergeWith(new IniFile("[BLOCKER]\nFoundation="+(v.pairBlocker==="late"?"2x2":"1x1")));
 }
 const b=startBranchingCampaign(resume,v.noCampaignOpts?{} as any:undefined,1,s=>paidDemandMap(s,v),p,v.solo!==false,viewerReplay,v.roster!==false);
 const g=b.game,ai=g.getPlayerByHouseName("Guard"),q=ai.production.getQueue(QueueType.Infantry),births:any[]=[];
 g.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>births.push({tick:g.currentTick,owner:e.target.owner.name,id:e.target.id,name:e.target.name,paid:e.paid,price:e.target.purchaseValue,hp:e.target.healthTrait.getHitPoints()}));
 const factory=ai.production.getPrimaryFactory(FactoryType.InfantryType),support=g.getPlayerByHouseName("Support");
 // CampaignResult deliberately carries a live Player pointer. Project the
 // entire public outcome record, replacing only that reference with its
 // canonical native house identity rather than recursively traversing the
 // runtime/UI object graph (viewer has no local UI player).
 const result=()=>{const r=g.campaignResult;return r?{outcome:r.outcome,victory:r.victory,scripted:r.scripted,house:r.house?[r.house.playerListIndex,r.house.houseName??r.house.name]:null,
  houseName:r.houseName,nextScenario:r.nextScenario,altNextScenario:r.altNextScenario,endOfGame:r.endOfGame,skipScore:r.skipScore}:null;};
 const read=()=>({tick:g.currentTick,hash:g.getHash(),rng:g.prng.getHash(),bank:ai.credits,human:b.local.credits,production:[b.local.productionEnabled,ai.productionEnabled],queue:q.captureState(),team:g.teamRuntime.captureState(),factory:factory?{id:factory.id,owner:factory.owner.name,status:factory.factoryTrait.status,member:factory.factoryTrait.deliveringUnit?.id??null,live:factory.isSpawned&&!factory.isDestroyed}:null,
 people:ai.getOwnedObjects(true).filter(o=>o.name==="RANGER"&&!o.isDestroyed).map(o=>({id:o.id,tile:[o.tile.rx,o.tile.ry],health:o.healthTrait.getHitPoints(),idle:o.unitOrderTrait.isIdle(),tasks:o.unitOrderTrait.getTasks().map(t=>t.constructor.name),purchase:o.purchaseValue??null})),
 worldRangers:g.world.getAllObjects().filter(o=>o.name==="RANGER"&&!o.isDestroyed).map((o:any)=>({id:o.id,owner:o.owner.name,health:o.healthTrait.getHitPoints()})),
 worldRangerTasks:g.world.getAllObjects().filter(o=>o.name==="RANGER"&&!o.isDestroyed).map((o:any)=>[o.id,o.owner.name,o.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)]),
 support:support?{index:support.playerListIndex,bank:support.credits,production:support.productionEnabled,queue:support.production.getQueue(QueueType.Infantry).captureState()}:null,
 ...(v.teamCount===2?{pairObservation:{members:g.teamRuntime.getMembers("DEMANDTEAM"),factoryRally:factory?[factory.rallyTrait!.getRallyPoint()!.rx,factory.rallyTrait!.getRallyPoint()!.ry]:null,delivery:factory?.factoryTrait["deliveryRally"]?{point:[factory.factoryTrait["deliveryRally"].rallyPoint.rx,factory.factoryTrait["deliveryRally"].rallyPoint.ry],node:factory.factoryTrait["deliveryRally"].rallyNode?[factory.factoryTrait["deliveryRally"].rallyNode.tile.rx,factory.factoryTrait["deliveryRally"].rallyNode.tile.ry]:null,retry:factory.factoryTrait["exitRetryTicks"]}:null,
  actorDetails:ai.getOwnedObjects(true).filter(o=>o.name==="RANGER"&&!o.isDestroyed).map((o:any)=>({id:o.id,association:g.teamRuntime.getTeamForObject(o.id)??null,moveResult:o.moveTrait.captureState().lastMoveResult??null,task:o.unitOrderTrait.getTasks().map((t:any)=>({kind:t.constructor.name,status:t.status,point:t.targetTile?[t.targetTile.rx,t.targetTile.ry]:null,node:t.rallyPoint?[t.rallyPoint.tile.rx,t.rallyPoint.tile.ry]:null,marked:t.paidActor===o,price:t.paidPrice??null,cancellable:t.cancellable}))})),
  ...(v.pairBlocker==="late"?{humanQueue:b.local.production.getQueue(QueueType.Structures).captureState(),placed:b.local.getOwnedObjects().filter(o=>o.name==="BLOCKER").map(o=>[o.id,o.tile.rx,o.tile.ry])}:{})}}:{}),
 flags:[8,9,10].map(i=>g.triggers.getLocalVariable(i)),ended:g.status===GameStatus.Ended,result:result(),bots:g.botManager["bots"].size});
 function actionsAtTick(){
  const scenario=v.scenario;
  if(v.pairBlocker==="late"){
   if(g.currentTick===1)b.actions.queueForProduction(QueueType.Structures,ObjectType.Building,"BLOCKER",1);
   if(births.length===2&&g.currentTick===births[1].tick+1){
    const tile=g.map.tiles.getByMapCoords(26,22)!;
    if(!g.getConstructionWorker(b.local).canPlaceAt("BLOCKER",tile,{normalizedTile:true,paidPlacement:true}))throw Error("Actual paid late blocker placement not legal");
    b.actions.placeBuilding("BLOCKER",26,22);
   }
  }
  if(scenario==="delayed-start"&&g.currentTick===(v.actionAt??40)||scenario==="settled"&&g.currentTick===(v.actionAt??130)||scenario==="destroy-before"&&g.currentTick===(v.actionAt??1)||["destroy-paid","competing","other-house"].includes(scenario??"")&&g.currentTick===(v.actionAt??25))b.select("alternate");
  if((scenario==="actor-killed"||scenario==="actor-transferred")&&g.currentTick===(v.actionAt??85)||["exit-actor-killed","exit-actor-transferred"].includes(scenario??"")&&g.currentTick===(v.actionAt??65)){
   const actor=ai.getOwnedObjects().filter(o=>o.name==="RANGER").sort((a,b)=>a.id-b.id)[v.actorOrdinal??0],gun=b.local.getOwnedObjects().find(o=>o.name==="MECHANIC"&&o.tile.ry===21);
   if(!actor||!gun)throw Error("Missing actual combat attribution actors");
   b.actions.orderUnits([gun.id],OrderType.Attack,actor.id);
  }
  if((scenario==="factory-destroyed"&&g.currentTick===(v.actionAt??20)||scenario==="exit-factory-destroyed"&&g.currentTick===(v.actionAt??65))&&factory){const gun=b.local.getOwnedObjects().find(o=>o.name==="MECHANIC"&&o.tile.ry===21)!;b.actions.orderUnits([gun.id],OrderType.Attack,factory.id);}
  if(scenario==="factory-loss"&&g.currentTick===(v.actionAt??10)&&factory){const engineer=b.local.getOwnedObjects().find(o=>o.name==="MECHANIC"&&o.tile.ry===21)!;b.actions.orderUnits([engineer.id],OrderType.Capture,factory.id);}
 }
 return {b,g,read,births,actionsAtTick};
}
export function runPaidDemand(v:PaidVariant={},limit=320){
 const x=startPaidDemand(v);
 try{
  const initial=x.read(),rows=[initial];x.b.select("primary");
  while(x.g.currentTick<limit&&x.g.status!==GameStatus.Ended){x.actionsAtTick();x.b.step();rows.push(x.read());}
  return {v,initial,rows,births:x.births,records:x.b.replay.actionRecords.map(a=>[a.tick,a.playerId,a.actionType,[...a.data]]),final:rows.at(-1)!};
 }finally{x.b.dispose();}
}
