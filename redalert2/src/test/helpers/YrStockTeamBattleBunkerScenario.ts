// Entirely authored fictional ordinary campaign occupancy fixture.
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
export type BunkerVariant=Partial<Variant>&{kind?:"normal"|"manual"|"armed"|"armed-manual"|"no-target"|"tech-level"|"hostile"|"two-owned"|"nonoccupier"|"unknown-tail"|"wrong-arg"|"missing"|"reinforcement"|"sparse"|"paid"|"settled"|"actor-loss"|"actor-transfer"|"host-loss"|"host-transfer"|"roster-capture"|"cancel"|"cancel-compete"|"cancel-compete-later"|"compete"|"stop"|"retarget"|"occupied"|"full"|"obstruct"|"red"|"ambiguous"|"allied"|"neutral"|"two-actors"|"secondary"|"noncanonical";noMarker?:boolean};
const ops=(...actions:[number,string|number][])=>[actions.length,...actions.flatMap(([id,p])=>[id,0,p,0,0,0,0,0])].join(",");
export function bunkerMap(source:string,v:BunkerVariant={}){
 const kind=v.kind??"normal";
 let s=source
  .replace("[Infantry]",(kind==="no-target"?"":`1=${kind==="hostile"?"Guard":kind==="allied"?"Support":kind==="neutral"?"Civilian":"Lead"},SHELTER,${kind==="red"?40:256},24,22,0,${kind==="occupied"||kind==="full"?"None":"BUNKERTAG"},0,0,1,Guard,0,0,0,0,0\n`)+
    (kind==="two-owned"?"2=Lead,SHELTER,256,26,24,0,None,0,0,1,Guard,0,0,0,0,0\n":"")+
    (kind==="retarget"?"2=Lead,OLDSHELTER,256,26,24,0,None,0,0,1,Guard,0,0,0,0,0\n":"")+
    (kind==="roster-capture"?"2=Guard,SHELTER,256,26,24,0,CHANGETAG,0,0,1,Guard,0,0,0,0,0\n":"")+"[Infantry]")
  .replace("[VariableNames]",(["missing","reinforcement","paid"].includes(kind)?"":`2=Lead,SENTRY,256,19,19,1,Guard,0,${kind.startsWith("actor-")?"CHANGETAG":"None"},0,0,0,0\n`)+
    (kind==="two-actors"?"3=Lead,SENTRY,256,19,20,1,Guard,0,None,0,0,0,0\n":"")+
    (kind==="ambiguous"?"3=Guard,MECHANIC,256,24,22,1,Guard,0,None,0,0,0,0\n":"")+
    (kind==="obstruct"||kind==="occupied"||kind==="full"?"3=Lead,RIVAL,256,24,21,1,Guard,0,None,0,0,0,0\n":"")+"[VariableNames]")
  .replace("PRIMARY=1,33,0,0","PRIMARY=1,13,0,1")
  .replace(/^PRIMARY=5,.+$/m,"PRIMARY="+ops([kind==="reinforcement"?7:4,"BUNKERTEAM"],[54,"ALTERNATE"],[54,"PRIMARY"]))
  .replace("7=BeaconArmed,0\n[Tags]","7=BeaconArmed,0\n8=ActualBunkerEntry,0\n[Tags]\nBUNKERTAG=0,Actual bunker entry,BUNKERENTRY")
  .replace("[Triggers]","[Triggers]\nBUNKERENTRY=Lead,<none>,Real building entry,0,1,1,1,0")
  .replace("VICTORY=1,36,0,8","VICTORY=1,36,0,8\nBUNKERENTRY=1,1,0,Lead")
  .replace("[Actions]","[Actions]\nBUNKERENTRY="+ops([56,8]));
 if(["actor-loss","actor-transfer","host-loss","host-transfer","roster-capture","cancel","cancel-compete","cancel-compete-later","compete"].includes(kind)){
   if(kind.startsWith("host-"))s=s.replace("0,BUNKERTAG,0,0,1","0,CHANGETAG,0,0,1");
   s=s.replace("[Tags]","[Tags]\nCHANGETAG=0,Actual change,CHANGE")
    .replace("[Triggers]","[Triggers]\nCHANGE=Lead,<none>,Timed ordinary change,0,1,1,1,0")
    .replace("[Events]","[Events]\nCHANGE=1,13,0,4")
    .replace("[Actions]","[Actions]\nCHANGE="+ops([kind==="compete"?4:kind==="cancel"||(kind==="cancel-compete"||kind==="cancel-compete-later")?5:kind.endsWith("transfer")||kind==="roster-capture"?14:32,
       kind==="compete"||kind==="cancel"||(kind==="cancel-compete"||kind==="cancel-compete-later")?"BUNKERTEAM":kind==="roster-capture"?"Lead":kind.endsWith("transfer")?"Guard":0]));
 }
 if(kind==="paid")s=s.replace("Credits=10\n","Credits=300\n")
   .replace("[Infantry]","2=Lead,BARRACK,256,25,21,0,None,0,0,1,Guard,0,0,0,0,0\n[Infantry]")
   .replace(/^PRIMARY=3,.+$/m,"PRIMARY="+ops([3,0],[54,"PRIMARY"]))
   .replace(/^ALTERNATE=5,.+$/m,"ALTERNATE="+ops([4,"BUNKERTEAM"],[54,"ALTERNATE"]));
 if(kind==="settled")s=s.replace(/^PRIMARY=3,.+$/m,"PRIMARY="+ops([4,"BUNKERTEAM"],[54,"PRIMARY"]))
   .replace(/^ALTERNATE=5,.+$/m,"ALTERNATE="+ops([56,7],[54,"ALTERNATE"]))
   .replace("VICTORY=1,36,0,8","VICTORY=2,36,0,8,36,0,7");
 if(kind==="occupied"||kind==="full")s=s.replace("PRIMARY=1,13,0,1","PRIMARY=1,13,0,8");
 if(kind==="allied")s=s.replace("1=Guard\n[Lead]","1=Guard\n2=Support\n[Lead]")
   .replace("Color=Blue\n[Guard]","Color=Blue\nAllies=Support\n[Guard]")
   .replace("[Structures]","[Support]\nCountry=Ochre\nColor=Blue\nAllies=Lead\n[Structures]");
 if(kind==="cancel-compete"||kind==="cancel-compete-later")s=s.replace(/^CHANGE=1,5,.+$/m,"CHANGE="+ops([5,"BUNKERTEAM"],[4,"OTHERTEAM"]));
 let result=s+`\n[TeamTypes]\n0=BUNKERTEAM\n[BUNKERTEAM]\nName=Ordinary battle bunker team\nHouse=Lead\nTaskForce=BUNKERFORCE\nScript=BUNKERSCRIPT\nWaypoint=0\n[TaskForces]\n0=BUNKERFORCE\n[BUNKERFORCE]\n0=1,SENTRY\n[ScriptTypes]\n0=BUNKERSCRIPT\n[BUNKERSCRIPT]\nName=Enter existing owned battle bunker\n${kind==="sparse"?"1":"0"}=63,${kind==="wrong-arg"?1:kind==="noncanonical"?"00":0}\n${kind==="unknown-tail"?"1=39,8\n":""}`;
 if(kind==="cancel-compete"||kind==="cancel-compete-later")result=result.replace("[TeamTypes]\n0=BUNKERTEAM","[TeamTypes]\n0=BUNKERTEAM\n1=OTHERTEAM")
  .replace("[TaskForces]\n0=BUNKERFORCE","[TaskForces]\n0=BUNKERFORCE\n1=OTHERFORCE")
  .replace("[ScriptTypes]\n0=BUNKERSCRIPT","[ScriptTypes]\n0=BUNKERSCRIPT\n1=OTHERSCRIPT")
  +"\n[OTHERTEAM]\nName=Competing movement\nHouse=Lead\nTaskForce=OTHERFORCE\nScript=OTHERSCRIPT\nWaypoint=0\n[OTHERFORCE]\n0=1,SENTRY\n[OTHERSCRIPT]\n0=3,1\n1=39,9\n";
 if(kind==="cancel-compete-later")result=result.replace("[Tags]","[Tags]\nLATERTAG=0,Ordinary later recruit,LATER")
  .replace("[Triggers]","[Triggers]\nLATER=Lead,<none>,Later ordinary recruit,0,1,1,1,0")
  .replace("[Events]","[Events]\nLATER=1,13,0,8")
  .replace("[Actions]","[Actions]\nLATER="+ops([4,"OTHERTEAM"]));
 return result;
}
export function bunkerRules(v:BunkerVariant={}){
 const rules=creditRules.clone();
 rules.mergeWith(new IniFile(`[BuildingTypes]
3=SHELTER
4=OLDSHELTER
[OLDSHELTER]
Strength=400
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
CanBeOccupied=yes
MaxNumberOccupants=3
Sight=6
[SHELTER]
Strength=400
Armor=steel
Owner=Indigo,Ochre
TechLevel=${v.kind==="tech-level"?-1:1}
CanBeOccupied=yes
MaxNumberOccupants=${v.kind==="full"?1:3}
Sight=6
CanPassiveAquire=no
CanRetaliate=no
[InfantryTypes]
3=SENTRY
4=RIVAL
[RIVAL]
Owner=Indigo
Strength=100
Armor=none
Sight=6
Speed=6
TechLevel=-1
Occupier=yes
OccupyWeapon=UrbanProbe
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[SENTRY]
Owner=Indigo
Strength=100
Armor=none
Sight=6
Speed=6
TechLevel=-1
Cost=100
Occupier=${v.kind==="nonoccupier"?"no":"yes"}
OccupyWeapon=UrbanProbe
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
${v.kind==="armed"||v.kind==="armed-manual"||v.kind==="paid"||v.kind==="secondary"?"Primary=WalkingProbe\nCanPassiveAquire=yes\nCanRetaliate=yes":"CanPassiveAquire=no\nCanRetaliate=no"}
${v.kind==="secondary"?"Secondary=UrbanProbe":""}
[WalkingProbe]
Damage=5
Range=2
ROF=60
Speed=100
Projectile=FixtureFlash
Warhead=DAMAGE
[UrbanProbe]
Damage=5
Range=2
ROF=60
Speed=100
Projectile=FixtureFlash
Warhead=DAMAGE
`));
 if(v.kind==="paid")rules.mergeWith(new IniFile("[BARRACK]\nOwner=Indigo,Ochre\n[SENTRY]\nTechLevel=1\nPrerequisite=BARRACK\n"));
 return rules;
}
export function bunkerArt(){const a=creditArt.clone();a.mergeWith(new IniFile("[SHELTER]\nFoundation=1x1\n[OLDSHELTER]\nFoundation=1x1\n[SENTRY]\n[RIVAL]\n"));return a;}
export function startBunker(v:BunkerVariant={},resume?:Replay,viewer=false){
 const opts={...(resume?.gameOpts??campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts)};
 if(v.noMarker)delete opts.stockTeamObjectiveScripts;
 const scoped=profile({mode:"credit",...v});scoped.rulesOverlay=bunkerRules(v);scoped.artOverlay=bunkerArt();
 const x=startBranchingCampaign(resume,opts,1,s=>bunkerMap(s,v),scoped,v.solo!==false,viewer,true);
 const g=x.game;let actor=g.world.getAllObjects().find(o=>o.name==="SENTRY") as any;const host=g.world.getAllObjects().find(o=>o.name==="SHELTER") as any;
 const events:any[]=[];
 const alternate=g.world.getAllObjects().find(o=>o.name==="OLDSHELTER") as any,rival=g.world.getAllObjects().find(o=>o.name==="RIVAL") as any;
 const off=[g.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(e.gameObject?.name==="SENTRY"&&!actor)actor=e.gameObject;}),
 g.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target?.name==="SENTRY")events.push({kind:"paidBirth",tick:g.currentTick,id:e.target.id,paid:e.paid,price:e.target.purchaseValue,hp:e.target.healthTrait.getHitPoints()});}),
 g.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===host||e.target===actor)events.push({kind:"destroy",tick:g.currentTick,id:e.target.id,actor:e.attackerInfo?.obj?.id??null,incidental:!!e.incidental});}),
 g.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===actor||e.gameObject===host)events.push({kind:"fire",tick:g.currentTick,id:e.gameObject.id,weapon:e.weapon.rules.name});}),g.events.subscribe(EventType.EnterObject,(e:any)=>{if(e.target===host||e.target===alternate)events.push({kind:"entry",tick:g.currentTick,host:e.target.id,actor:e.source?.id??null});}),
   g.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(e.gameObject===actor)events.push({kind:"unspawn",tick:g.currentTick,id:actor.id});}),
   g.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(e.target===host||e.target===actor||e.target?.name==="SHELTER")events.push({kind:"owner",tick:g.currentTick,id:e.target.id,from:e.prevOwner?.name,to:e.target.owner.name});})];
 const obj=(o:any)=>o?{id:o.id,name:o.name,hp:o.healthTrait.getHitPoints(),owner:o.owner.name,tile:[o.tile.rx,o.tile.ry],spawned:o.isSpawned,world:g.world.hasObjectId(o.id),owned:o.owner.getOwnedObjectById(o.id)===o,destroyed:o.isDestroyed,disposed:o.isDisposed}:null;
 const read=()=>({tick:g.currentTick,hash:g.getHash(),rng:g.prng.getHash(),bank:x.local.credits,profile:g.rules.yrOrdinaryAreaArmorPolicy,team:g.teamRuntime.captureState(),
 actor:actor?{...obj(actor),idle:actor.unitOrderTrait.isIdle(),tasks:actor.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name),primary:actor.primaryWeapon?.rules.name??null,limbo:!!actor.limboData}:null,
 host:host?{...obj(host),occupants:host.garrisonTrait?.getOccupantsInEntryOrder().map((o:any)=>o.id),capacity:host.garrisonTrait?.getAvailableOccupantSlots(),temporary:host.garrisonTrait?.isTemporarilyOccupied(),weapon:host.garrisonTrait?.getOccupantWeaponSource()??null,primary:host.primaryWeapon?.rules.name??null}:null,
 alternate:alternate?{...obj(alternate),occupants:alternate.garrisonTrait?.getOccupantsInEntryOrder().map((o:any)=>o.id)}:null,
 rival:rival?{...obj(rival),limbo:!!rival.limboData}:null,
 cell:host?g.map.tileOccupation.getObjectsOnTile(host.tile).map((o:any)=>[o.id,o.name]):null,
 otherFlag:g.triggers.getLocalVariable(9),
 flag:g.triggers.getLocalVariable(8),ended:g.status===GameStatus.Ended,result:g.campaignResult?{victory:g.campaignResult.victory,scripted:g.campaignResult.scripted,next:g.campaignResult.nextScenario}:null});
 let paidSelected=false;
 return {...x,read,events,get actor(){return actor;},host,act(){
  const t=g.currentTick;
  if((v.kind==="manual"||v.kind==="armed-manual")&&t===30)x.actions.orderUnits([actor.id],OrderType.Occupy,host.id);
  if(v.kind==="stop"&&t===60)x.actions.orderUnits([actor.id],OrderType.Stop);
  if(v.kind==="retarget"&&t===60)x.actions.orderUnits([actor.id],OrderType.Occupy,alternate.id);
  if(v.kind==="obstruct"&&t===60||(v.kind==="occupied"||v.kind==="full")&&t===5)x.actions.orderUnits([rival.id],OrderType.Occupy,host.id);
  if(v.kind==="paid"){
   if(t===20)x.actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SENTRY",1);
   const f=g.world.getAllObjects().find(o=>o.name==="BARRACK") as any;
   if(actor?.unitOrderTrait.isIdle()&&f?.factoryTrait.status===0&&!f.factoryTrait.deliveringUnit&&!paidSelected){paidSelected=true;x.select("alternate");}
  }
  if(v.kind==="settled"&&t===160)x.select("alternate");
 },dispose(){off.forEach(f=>f());x.dispose();}};
}
export function observeBunker(v:BunkerVariant={},limit=320){const x=startBunker(v);try{const rows=[x.read()];while(!x.read().ended&&x.game.currentTick<limit){x.act();x.step();rows.push(x.read());}
 return {rows,events:x.events.slice(),records:x.replay.actionRecords.map(a=>({tick:a.tick,type:a.actionType,bytes:[...a.data]}))};
}finally{x.dispose();}}
