// Independently authored ScriptType59 selector/continuation fixture.
import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {OrderType} from "@/game/order/OrderType";
import {uint8ArrayToBase64String} from "@/util/string";
import {GameStatus} from "@/game/Game";
import {EventType} from "@/game/event/EventType";
import {createCampaignLaunch} from "@/campaign/CampaignSession";
import {campaignLaunchToGameScreenParams} from "@/campaign/CampaignLaunch";
import {Replay} from "@/network/gamestate/Replay";
import {startBranchingCampaign,campaignCatalog} from "./BranchingCampaign";
import {profile} from "./YrStockCampaignAiCreditScenario";
import {attackWaypointMap,attackWaypointRules,attackWaypointArt,type AttackVariant} from "./YrStockTeamAttackWaypointScenario";
export type BuildingWaypointVariant=Omit<AttackVariant,"kind">&{
 kind?:"building"|"empty"|"nonbuilding"|"ambiguous"|"bad-waypoint"|"friendly"|"unarmed"|"finite"|"multi"|"missing"|"reinforcement"|"sparse"|"unknown-tail"|"actor-loss"|"target-loss"|"actor-transfer"|"target-transfer"|"friendly-nonbuilding"|"move-actor"|"move-occupant"|"transfer-occupant"|"replace-empty"|"terrain"|"overlay"|"air"|"air-building"|"air-overflight"|"air-building-overflight"|"paid"|"settled-empty";
 script?:1|59;
};
const noBuildingKinds=["empty","nonbuilding","friendly-nonbuilding","move-actor","move-occupant","transfer-occupant","replace-empty","terrain","overlay","air","air-overflight","settled-empty"];
const route=(v:BuildingWaypointVariant):AttackVariant=>({...v,kind:v.kind==="building"||v.kind==="air-building"||v.kind==="air-building-overflight"||v.kind===undefined?"script":
 ["friendly-nonbuilding","move-occupant","transfer-occupant"].includes(v.kind)?"nonbuilding":
 ["move-actor","replace-empty","terrain","overlay","air","air-overflight","settled-empty"].includes(v.kind)?"empty":v.kind as AttackVariant["kind"]});
const ops=(...actions:[number,string|number][])=>[actions.length,...actions.flatMap(([id,p2])=>[id,0,p2,0,0,0,0,0])].join(",");
function singleOverlayPack(rx:number,ry:number,id:number){
 const target=rx+512*ry,bytes:number[]=[];
 for(let block=0;block<32;block++){
   const off=target-block*8192;
   const run=(n:number,v:number)=>n>0?[0xfe,n&255,n>>8,v]:[];
   const packet=off>=0&&off<8192?[...run(off,255),0x81,id,...run(8192-off-1,255),0x80]:[...run(8192,255),0x80];
   bytes.push(packet.length&255,packet.length>>8,0,32,...packet);
 }
 return uint8ArrayToBase64String(Uint8Array.from(bytes));
}
export function buildingWaypointMap(source:string,v:BuildingWaypointVariant={}){
 let text=attackWaypointMap(source,route(v));
 const action=v.script??59;
 if(action===59)text=text.replace(/^(\d+)=1,(2|9999)$/m,(_s,k,operand)=>k+"=59,"+operand);
 if(noBuildingKinds.includes(v.kind??""))text=text.replace("VICTORY=2,36,0,8,36,0,9","VICTORY=1,36,0,8");
 if(v.kind==="settled-empty")text=text.replace(/^PRIMARY=4,.+$/m,"PRIMARY="+ops([4,"ATTACKTEAM"],[54,"PRIMARY"]))
    .replace(/^ALTERNATE=5,.+$/m,"ALTERNATE="+ops([56,7],[54,"ALTERNATE"]))
    .replace("VICTORY=1,36,0,8","VICTORY=2,36,0,8,36,0,7");
 if(v.kind==="friendly-nonbuilding"||v.kind==="move-occupant")text=text.replace("4=Guard,ALLY","4=Lead,ALLY");
 if(v.kind==="transfer-occupant"||v.kind==="replace-empty"){
   text=text.replace("PRIMARY=1,13,0,1","PRIMARY=1,33,0,0")
      .replace("[Triggers]","CHANGE=Guard,<none>,Timed ordinary change,0,1,1,1,0\n[Triggers]") // replace below with proper trigger section
      .replace("CHANGE=Guard,<none>,Timed ordinary change,0,1,1,1,0\n[Triggers]","[Triggers]\nCHANGE=Guard,<none>,Timed ordinary change,0,1,1,1,0")
      .replace("[Events]","[Events]\nCHANGE=1,13,0,4")
      .replace("[Actions]","[Actions]\nCHANGE="+ops([v.kind==="transfer-occupant"?14:7,v.kind==="transfer-occupant"?"Lead":"ARRIVETEAM"]));
   if(v.kind==="transfer-occupant")text=text.replace("4=Guard,ALLY,256,24,23,1,Guard,0,None","4=Guard,ALLY,256,24,23,1,Guard,0,CHANGETAG")
      .replace("[Tags]","[Tags]\nCHANGETAG=0,Change actual occupant,CHANGE");
   else text=text.replace("[Tags]","[Tags]\nCHANGETAG=0,Actual arrival,CHANGE")
      .replace("[TeamTypes]","[TeamTypes]\n1=ARRIVETEAM").replace("[TaskForces]","[TaskForces]\n1=ARRIVEFORCE")+
      "\n[ARRIVETEAM]\nName=Ordinary free arrival\nHouse=Guard\nTaskForce=ARRIVEFORCE\nWaypoint=2\n[ARRIVEFORCE]\n0=1,ALLY\n";
 }
 if(v.kind==="terrain")text+="\n[Terrain]\n23024=ROCKPROBE\n";
 if(v.kind==="overlay")text=text.replace(/(\[OverlayPack\]\n1=).+/,(_s,head)=>head+singleOverlayPack(24,23,0));
 if(v.kind==="air-overflight"||v.kind==="air-building-overflight")text=text.replace("PRIMARY=1,13,0,1","PRIMARY=1,33,0,0")+"\n[Aircraft]\n0=Lead,AIRPROBE,256,22,23,0,None,None,0,0,0,Guard,None,0\n";
 if(v.kind==="air"||v.kind==="air-building")text+="\n[Aircraft]\n0=Guard,AIRPROBE,256,24,23,0,None,None,0,0,0,Guard,None,0\n";

 return text;
}
export function startBuildingWaypoint(v:BuildingWaypointVariant={},resume?:Replay,viewer=false){
 const opts={...(resume?.gameOpts??campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts)};
 if(v.noMarker)delete opts.stockTeamObjectiveScripts;
 const scoped=profile({mode:"credit",...v});scoped.rulesOverlay=attackWaypointRules(route(v));scoped.artOverlay=attackWaypointArt();
 if(v.kind==="terrain"){
   scoped.rulesOverlay.mergeWith(new IniFile("[TerrainTypes]\n0=ROCKPROBE\n[ROCKPROBE]\nStrength=100\nSnowOccupationBits=7\nTemperateOccupationBits=7\n"));
   scoped.artOverlay.mergeWith(new IniFile("[ROCKPROBE]\n"));
 }
 if(v.kind==="overlay"){
   scoped.rulesOverlay.mergeWith(new IniFile("[TileOverlay0]\nLand=Clear\nStrength=100\n"));
   scoped.artOverlay.mergeWith(new IniFile("[TileOverlay0]\n"));
 }
 if(["air","air-building","air-overflight","air-building-overflight"].includes(v.kind??"")){
   scoped.rulesOverlay.mergeWith(new IniFile("[AircraftTypes]\n0=AIRPROBE\n[AIRPROBE]\nOwner=Indigo,Ochre\nStrength=100\nCost=400\nArmor=light\nSpeed=10\nROT=15\nSight=12\nMovementZone=Fly\nSpeedType=Winged\nLocomotor={4A582746-9839-11d1-B709-00A024DDAFD1}\nLandable=yes\nFlightLevel=256\nAirportBound=no\nCanPassiveAquire=no\nCanRetaliate=no\n[Clear]\nWinged=100%\n"));
   if(v.kind==="air-overflight"||v.kind==="air-building-overflight")
     scoped.rulesOverlay.mergeWith(new IniFile("[AIRPROBE]\nLocomotor={92612C46-F71F-11d1-AC9F-006008055BB5}\nBalloonHover=yes\nLandable=yes\nJumpjetHeight=400\nJumpjetClimb=30\nJumpjetSpeed=10\nJumpjetCrash=25\nJumpjetTurnRate=6\n"));
   scoped.artOverlay.mergeWith(new IniFile("[AIRPROBE]\nVoxel=yes\n"));
 }

 const x=startBranchingCampaign(resume,opts,1,s=>buildingWaypointMap(s,v),scoped,v.solo!==false,viewer,true);
 const g=x.game,target=g.world.getAllObjects().find(o=>o.name==="DEPOT") as any,decoy=g.world.getAllObjects().find(o=>o.name==="DECOY") as any,occupant=g.world.getAllObjects().find(o=>o.name==="ALLY") as any;
 const events:any[]=[];
 const off=[
  g.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target?.name==="RANGER")events.push({kind:"paidBirth",tick:g.currentTick,id:e.target.id,paid:e.paid,price:e.target.purchaseValue});}),
  g.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(e.gameObject?.name==="ALLY")events.push({kind:"spawn",tick:g.currentTick,id:e.gameObject.id,tile:[e.gameObject.tile.rx,e.gameObject.tile.ry]});}),
  g.events.subscribe(EventType.WeaponFire,(e:any)=>events.push({kind:"fire",tick:g.currentTick,id:e.gameObject.id,weapon:e.weapon.rules.name})),
  g.events.subscribe(EventType.InflictDamage,(e:any)=>events.push({kind:"hit",tick:g.currentTick,id:e.target.id,actor:e.attacker?.obj?.id??null,weapon:e.attacker?.weapon?.rules.name??null,damage:e.damageHitPoints,hp:e.target.healthTrait?.getHitPoints()})),
  g.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>events.push({kind:"owner",tick:g.currentTick,id:e.target.id,from:e.prevOwner?.name,to:e.target.owner?.name})),
  g.events.subscribe(EventType.ObjectDestroy,(e:any)=>events.push({kind:"destroy",tick:g.currentTick,id:e.target.id,actor:e.attackerInfo?.obj?.id??null,incidental:!!e.incidental})),
 ];
 const obj=(o:any)=>o?{id:o.id,name:o.name,hp:o.healthTrait.getHitPoints(),owner:o.owner.name,tile:[o.tile.rx,o.tile.ry],spawned:o.isSpawned,destroyed:o.isDestroyed,disposed:o.isDisposed,world:g.world.hasObjectId(o.id)}:null;
 const actors=()=>g.world.getAllObjects().filter(o=>o.name==="RANGER"&&!o.isDestroyed&&!o.isDisposed);
 const read=()=>{const tile=g.map.getTileAtWaypoint(2);return {tick:g.currentTick,hash:g.getHash(),rng:g.prng.getHash(),bank:x.local.credits,
  profile:g.rules.yrOrdinaryAreaArmorPolicy,team:g.teamRuntime.captureState(),actors:actors().map(o=>({...obj(o),purchase:o.purchaseValue??null,idle:o.unitOrderTrait.isIdle(),tasks:o.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)})),
  occupants:tile?g.map.tileOccupation.getObjectsOnTile(tile).map((o:any)=>[o.id,o.name]):null,ground:tile?g.map.getGroundObjectsOnTile(tile).map((o:any)=>[o.id,o.name]):null,air:tile?g.map.tileOccupation.getAirObjectsOnTile(tile).map((o:any)=>[o.id,o.name]):null,target:obj(target),decoy:obj(decoy),nonbuilding:obj(occupant),
  flag:g.triggers.getLocalVariable(8),loss:g.triggers.getLocalVariable(9),ended:g.status===GameStatus.Ended,
  result:g.campaignResult?{victory:g.campaignResult.victory,scripted:g.campaignResult.scripted,next:g.campaignResult.nextScenario}:null};};
 let moved=false,airSelected=false,paidSelected=false;
 function act(){
   if(v.kind==="paid"){
      if(g.currentTick===20)x.actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"RANGER",1);
      const a=actors()[0],factory=g.world.getAllObjects().find(o=>o.name==="BARRACK") as any;
      if(!paidSelected&&a?.unitOrderTrait.isIdle()&&factory?.factoryTrait.status===0&&!factory.factoryTrait.deliveringUnit){paidSelected=true;x.select("alternate");}
   }
   if(v.kind==="settled-empty"&&g.currentTick===30)x.select("alternate");

   if(v.kind==="air-overflight"||v.kind==="air-building-overflight"){
      const a=g.world.getAllObjects().find(o=>o.name==="AIRPROBE");
      if(g.currentTick===1)x.actions.orderUnits([a.id],OrderType.Move,v.kind==="air-building-overflight"?26:24,23);
      const tile=g.map.getTileAtWaypoint(2);
      if(!airSelected&&g.map.tileOccupation.getAirObjectsOnTile(tile).includes(a)){airSelected=true;x.select("primary");}
   }
   if((v.kind==="transfer-occupant"||v.kind==="replace-empty")&&g.currentTick===59)x.select("primary");
   if(!moved&&g.teamRuntime.captureState().scripts?.[0]?.attackWaypointSkip){
      if(v.kind==="move-actor"){const a=actors()[0];x.actions.orderUnits([a.id],OrderType.Move,21,23);moved=true;}
      if(v.kind==="move-occupant"){x.actions.orderUnits([occupant.id],OrderType.Move,25,24);moved=true;}
   }
 }
 return {...x,actors,read,events,target,decoy,occupant,act,dispose(){off.forEach(f=>f());x.dispose();}};
}
export function observeBuildingWaypoint(v:BuildingWaypointVariant={},limit=320){
 const x=startBuildingWaypoint(v);try{
  const rows=[x.read()];while(!x.read().ended&&x.game.currentTick<limit){x.act();x.step();rows.push(x.read());}
  return {rows,events:x.events.slice(),records:x.replay.actionRecords.map(a=>({tick:a.tick,type:a.actionType,bytes:[...a.data]}))};
 }finally{x.dispose();}
}
