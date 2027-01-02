// Original, fictional ordinary campaign objective fixture.
import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {GameStatus} from "@/game/Game";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {campaignLaunchToGameScreenParams} from "@/campaign/CampaignLaunch";
import {createCampaignLaunch} from "@/campaign/CampaignSession";
import type {Replay} from "@/network/gamestate/Replay";
import {startBranchingCampaign,campaignCatalog} from "./BranchingCampaign";
import {profile,type Variant} from "./YrStockCampaignAiCreditScenario";
export type AttackVariant=Partial<Variant>&{kind?:"script"|"manual"|"manual-objective"|"unknown-tail"|"bad-waypoint"|"empty"|"friendly"|"unarmed"|"multi"|"reinforcement"|"no-flag"|"actor-loss"|"target-loss"|"actor-transfer"|"target-transfer"|"stop"|"retarget"|"foreign-kill"|"finite"|"script59"|"nonbuilding"|"sparse"|"paid"|"settled"|"missing"|"ambiguous";noMarker?:boolean};
const ops=(...actions:[number,string|number][])=>[actions.length,...actions.flatMap(([id,p2])=>[id,0,p2,0,0,0,0,0])].join(",");
export const goal=[24,23];
export function attackWaypointMap(source:string,v:AttackVariant={}){
 const kind=v.kind??"script";
 const actor=["reinforcement","paid","missing"].includes(kind)?"":`2=Lead,RANGER,256,19,19,1,Guard,0,${kind==="actor-loss"||kind==="actor-transfer"?"ACTORTAG":"None"},0,0,0,0\n`+(kind==="multi"?"3=Lead,RANGER,256,19,20,1,Guard,0,None,0,0,0,0\n":"");
 let s=source.replace("[VariableNames]",actor+"[VariableNames]")
  .replace("99=19019\n[Houses]",`99=19019\n2=${goal[1]*1000+goal[0]}\n[Houses]`)
  .replace("0=Guard,DEPOT,256,22,22,0,None",`0=${kind==="friendly"?"Lead":"Guard"},DEPOT,256,${kind==="empty"?"27,25":goal.join(",")},0,TARGETTAG`)
  .replace("[Infantry]","1=Guard,DECOY,256,26,24,0,None,0,0,1,Guard,0,0,0,0,0\n[Infantry]")
  .replace("PRIMARY=1,33,0,0","PRIMARY=1,13,0,1")
  .replace(/^PRIMARY=5,.+$/m,"PRIMARY="+ops([29,1],[kind==="reinforcement"?7:4,"ATTACKTEAM"],[54,"ALTERNATE"],[54,"PRIMARY"]))
  .replace("7=BeaconArmed,0\n[Tags]","7=BeaconArmed,0\n8=AttackInstructionCompleted,0\n9=ActualTargetLost,0\n[Tags]")
  .replace("[Triggers]","TARGETTAG=0,Actual target building,TARGETLOST\n[Triggers]")
  .replace("[Events]","TARGETLOST=Guard,<none>,Target actually lost,0,1,1,1,0\n[Events]")
  .replace("VICTORY=1,36,0,8",kind==="manual-objective"||kind==="no-flag"?"VICTORY=1,36,0,9\nTARGETLOST=1,7,0,0":"VICTORY=2,36,0,8,36,0,9\nTARGETLOST=1,7,0,0")
  .replace(/^VICTORY=1,1,0,Lead,0,0,0,0,0$/m,m=>m+"\nTARGETLOST="+ops([56,9]));
 if(kind==="actor-loss"||kind==="actor-transfer"||kind==="target-loss"||kind==="target-transfer"){
  const target=kind.startsWith("target");
  if(target)s=s.replace("TARGETTAG=0,Actual target building,TARGETLOST","TARGETTAG=0,Actual target building,TARGETLOST\nTARGETCHANGERTAG=0,Timed target change,TARGETCHANGE").replace("0,TARGETTAG,0,0,1","0,TARGETCHANGERTAG,0,0,1");
  else s=s.replace("[Triggers]","ACTORTAG=0,Timed actor change,ACTORCHANGE\n[Triggers]");
  const name=target?"TARGETCHANGE":"ACTORCHANGE";
  s=s.replace("[Events]",name+"=Lead,<none>,Timed ordinary authored change,0,1,1,1,0\n[Events]")
    .replace("[Actions]",name+"=1,13,0,4\n[Actions]")
    .replace(/^VICTORY=1,1,0,Lead,0,0,0,0,0$/m,m=>m+"\n"+name+"="+ops([kind.endsWith("transfer")?14:32,kind==="target-transfer"?"Lead":kind==="actor-transfer"?"Guard":0]));
 }
 if(kind==="paid")s=s.replace("Credits=10\n","Credits=300\n")
    .replace("[Infantry]","2=Lead,BARRACK,256,25,21,0,None,0,0,1,Guard,0,0,0,0,0\n[Infantry]")
    .replace(/^PRIMARY=4,.+$/m,"PRIMARY="+ops([3,0],[54,"PRIMARY"]))
    .replace(/^ALTERNATE=5,.+$/m,"ALTERNATE="+ops([4,"ATTACKTEAM"],[54,"ALTERNATE"]));
 if(kind==="settled")s=s.replace(/^PRIMARY=4,.+$/m,"PRIMARY="+ops([4,"ATTACKTEAM"],[54,"PRIMARY"]))
    .replace(/^ALTERNATE=5,.+$/m,"ALTERNATE="+ops([56,7],[54,"ALTERNATE"]))
    .replace("VICTORY=2,36,0,8,36,0,9","VICTORY=3,36,0,8,36,0,9,36,0,7");
 if(kind==="foreign-kill")s=s.replace("[VariableNames]","4=Lead,ALLY,256,23,23,1,Guard,0,None,0,0,0,0\n[VariableNames]");
 if(kind==="ambiguous")s=s.replace("[VariableNames]","4=Guard,ALLY,256,24,23,1,Guard,0,None,0,0,0,0\n[VariableNames]");
 if(kind==="nonbuilding")s=s.replace("0=Guard,DEPOT,256,24,23","0=Guard,DEPOT,256,27,25")
    .replace("[VariableNames]","4=Guard,ALLY,256,24,23,1,Guard,0,None,0,0,0,0\n[VariableNames]");
 const lines=[`${kind==="script59"?59:1},${kind==="bad-waypoint"?9999:2}`,...(kind==="unknown-tail"?["999,0"]:[]),...(kind==="no-flag"?[]:["39,8"])];
 return s+`\n[TeamTypes]\n0=ATTACKTEAM\n[ATTACKTEAM]\nName=Strike authored target building\nHouse=Lead\nTaskForce=ATTACKFORCE\nScript=ATTACKSCRIPT\nWaypoint=0\n[TaskForces]\n0=ATTACKFORCE\n[ATTACKFORCE]\n0=${kind==="multi"?2:1},RANGER\n[ScriptTypes]\n0=ATTACKSCRIPT\n[ATTACKSCRIPT]\nName=Attack waypoint then signal mission\n`+lines.map((l,i)=>(kind==="sparse"?i+1:i)+"="+l).join("\n")+"\n";
}
export function attackWaypointRules(v:AttackVariant={}){
 return new IniFile(`[General]
BuildSpeed=0.02
MaximumQueuedObjects=5
[BuildingTypes]\n1=DECOY
2=BARRACK
[BARRACK]
Owner=Indigo
Strength=300
TechLevel=-1
Factory=InfantryType
Sight=6
[DEPOT]
Strength=90
Armor=steel
ThreatPosed=25
Capturable=no
[DECOY]
Strength=180
Armor=steel
Owner=Indigo,Ochre
Sight=4
ThreatPosed=25
[InfantryTypes]
1=RANGER
2=ALLY
[ALLY]
Owner=Indigo,Ochre
Strength=100
Armor=none
Cost=100
TechLevel=-1
Speed=6
Sight=12
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
SpeedType=Foot
CanPassiveAquire=no
CanRetaliate=no
Primary=OtherProbe
[OtherProbe]
Damage=90
Range=3
ROF=18
Burst=1
Speed=100
Warhead=DAMAGE
Projectile=AuthoredFlash
[RANGER]
Strength=100
Armor=none
Cost=100
TechLevel=1
Prerequisite=BARRACK
Owner=Indigo,Ochre
Speed=6
Sight=12
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
SpeedType=Foot
DefaultToGuardArea=no
CanPassiveAquire=no
CanRetaliate=no
Ammo=${v.kind==="finite"?2:-1}
${v.kind==="unarmed"?"":"Primary=WaypointProbe"}
[WaypointProbe]
Damage=30
Range=3
ROF=18
Burst=1
Speed=100
Warhead=DAMAGE
Projectile=AuthoredFlash
[NukePayload]
Damage=0
Range=1
ROF=1
Projectile=AuthoredFlash
Warhead=DAMAGE
[AuthoredFlash]
Inviso=yes
AG=yes
[DAMAGE]
CellSpread=0
AffectsAllies=no
AffectsOwner=no
PreventScatter=yes
[Clear]
Foot=100%
Track=100%
Wheel=100%
Buildable=yes
`);
}
export function attackWaypointArt(){return new IniFile("[RANGER]\n[ALLY]\n[DECOY]\nFoundation=1x1\n[BARRACK]\nFoundation=1x1\n");}
export function startAttackWaypoint(v:AttackVariant={},resume?:Replay,viewer=false){
 const opts={...(resume?.gameOpts??campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts)};
 if(v.noMarker)delete opts.stockTeamObjectiveScripts;
 const scoped=profile({mode:"credit",...v});scoped.rulesOverlay=attackWaypointRules(v);scoped.artOverlay=attackWaypointArt();
 const run=startBranchingCampaign(resume,opts,1,s=>attackWaypointMap(s,v),scoped,v.solo!==false,viewer,true);
 const {game}=run,target=game.world.getAllObjects().find(o=>o.name==="DEPOT") as any,decoy=game.world.getAllObjects().find(o=>o.name==="DECOY") as any;
 const actors=()=>game.world.getAllObjects().filter(o=>o.name==="RANGER"&&!o.isDestroyed&&!o.isDisposed) as any[];
 const events:any[]=[];
 const off=[
  game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.name==="RANGER")events.push({kind:"paidBirth",tick:game.currentTick,id:e.target.id,paid:e.paid,price:e.target.purchaseValue,hp:e.target.healthTrait.getHitPoints()});}),
  game.events.subscribe(EventType.EnterTile,(e:any)=>{if(e.source.name==="RANGER")events.push({kind:"tile",tick:game.currentTick,id:e.source.id,point:[e.target.rx,e.target.ry]});}),
  game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject.name==="RANGER")events.push({kind:"fire",tick:game.currentTick,id:e.gameObject.id,weapon:e.weapon.rules.name});}),
  game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===target||e.target===decoy)events.push({kind:"hit",tick:game.currentTick,id:e.target.id,actor:e.attacker?.obj?.id??null,weapon:e.attacker?.weapon?.rules.name??null,damage:e.damageHitPoints,hp:e.target.healthTrait.getHitPoints()});}),
  game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===target||e.target===decoy||e.target.name==="RANGER")events.push({kind:"destroy",tick:game.currentTick,id:e.target.id,actor:e.attackerInfo?.obj?.id??null,incidental:!!e.incidental});})
 ];
 const readObject=(o:any)=>({id:o.id,hp:o.healthTrait.getHitPoints(),owner:o.owner.name,point:[o.tile.rx,o.tile.ry],spawned:o.isSpawned,destroyed:o.isDestroyed,disposed:o.isDisposed,world:game.world.hasObjectId(o.id)});
 const read=()=>({bank:run.local.credits,...(v.kind==="paid"?{paid:{enabled:run.local.productionEnabled,available:run.local.production.isAvailableForProduction(game.rules.getObject("RANGER",ObjectType.Infantry)),queue:run.local.production.getQueue(QueueType.Infantry).captureState(),factory:game.world.getAllObjects().filter(o=>o.name==="BARRACK").map(o=>({id:o.id,owner:o.owner.name,status:o.factoryTrait?.status,delivered:o.factoryTrait?.deliveringUnit?.id??null}))}}:{}),tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),profile:game.rules.yrOrdinaryAreaArmorPolicy,team:game.teamRuntime.captureState(),
   actors:actors().map(o=>({...readObject(o),idle:o.unitOrderTrait.isIdle(),tasks:o.unitOrderTrait.getTasks().map(t=>t.constructor.name),guardMode:!!o.guardMode,guardAnchor:!!o.guardArea,weapon:o.primaryWeapon?.rules.name??null,ammo:o.ammo??null,purchase:o.purchaseValue??null})),
   target:readObject(target),decoy:readObject(decoy),flag:game.triggers.getLocalVariable(8),loss:game.triggers.getLocalVariable(9),ended:game.status===GameStatus.Ended,
   result:game.campaignResult?{victory:game.campaignResult.victory,scripted:game.campaignResult.scripted,next:game.campaignResult.nextScenario}:null});
 let paidTeam=false;
 return {...run,target,decoy,actors,events,read,
  attack(){const a=actors()[0];if(!a||a.owner!==run.local||target.isDestroyed||game.areFriendly(a,target))throw Error("Cannot issue ordinary hostile target attack");run.actions.orderUnits([a.id],OrderType.Attack,target.id);},
  act(kind:AttackVariant["kind"]){
      const t=game.currentTick,a=actors()[0];
      if(t===60&&kind==="stop")run.actions.orderUnits([a.id],OrderType.Stop);
      if(t===60&&kind==="retarget")run.actions.orderUnits([a.id],OrderType.Attack,decoy.id);
      if(t===30&&kind==="foreign-kill"){
        const ally=game.world.getAllObjects().find(o=>o.name==="ALLY");
        run.actions.orderUnits([ally.id],OrderType.Attack,target.id);
      }
      if(kind==="paid"){
        if(t===20)run.actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"RANGER",1);
        const factory=game.world.getAllObjects().find(o=>o.name==="BARRACK") as any;
        if(a?.unitOrderTrait.isIdle()&&factory?.factoryTrait.status===0&&!factory.factoryTrait.deliveringUnit&&!paidTeam){
            paidTeam=true;run.select("alternate");
        }
      }
  },
  dispose(){off.forEach(f=>f());run.dispose();}};
}
export function observeAttackWaypoint(v:AttackVariant={},limit=320){
 const run=startAttackWaypoint(v);try{
  const initial=run.read(),rows=[initial];let manualTick:number|null=null;
  while(!run.read().ended&&run.game.currentTick<limit){
   if((v.kind==="manual"||v.kind==="manual-objective")&&manualTick===null&&run.game.currentTick>=30&&run.actors()[0]?.unitOrderTrait.isIdle()){manualTick=run.game.currentTick;run.attack();}
   run.act(v.kind);run.step();rows.push(run.read());
  }
  return {initial,rows,events:run.events.slice(),manualTick,records:run.replay.actionRecords.map(a=>({tick:a.tick,type:a.actionType,bytes:[...a.data]}))};
 }finally{run.dispose();}
}
