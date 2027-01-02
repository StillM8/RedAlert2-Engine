// Entirely original authored harbor campaign. MapFile reads actual packed water
// tiles before GameFactory; no state/counter/event injection after launch.
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {ObjectType} from "@/engine/type/ObjectType";
import {GameFactory} from "@/game/GameFactory";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionsApi} from "@/game/api/ActionsApi";
import {OrderType} from "@/game/order/OrderType";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {Replay} from "@/network/gamestate/Replay";
import {EventType} from "@/game/event/EventType";
import {GameStatus} from "@/game/Game";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {campaignCatalog} from "@/test/helpers/BranchingCampaign";
import {profile,type Variant} from "@/test/helpers/YrStockCampaignAiCreditScenario";
import {uint8ArrayToBase64String} from "@/util/string";
import type {MultiEngineerPolicy} from "@/game/rules/MultiEngineerPolicy";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {campaignLaunchToGameScreenParams} from "@/campaign/CampaignLaunch";
import {createCampaignLaunch} from "@/campaign/CampaignSession";

export type NavyCase = "transport"|"no-transport"|"delayed"|"delayed-no-transport"|"initial"|"initial-empty"|
 "remaining"|"unarmed-survivor"|"no-attack"|"rebuilt"|"loaded"|"loaded-vehicle"|"land-survivor"|"transfer"|
 "late-special"|"special-carrier"|"duplicate-country"|"malformed-capacity"|"malformed-naval"|"capacity-one"|
 "capacity-five"|"drive-held"|"event56-transport";
export type NavyVariant = Partial<Variant>&{kind?:NavyCase;reference?:string;eventType?:55|56;multiEngineer?:boolean;engineerPolicy?:MultiEngineerPolicy};
function settings(v:NavyVariant={}){
 const kind=v.kind??"transport",loaded=kind==="loaded"||kind==="loaded-vehicle",vehicleCargo=kind==="loaded-vehicle",
 lateSpecial=kind==="late-special",rebuilt=kind==="rebuilt"||lateSpecial,transfer=kind==="transfer",land=kind==="land-survivor",
 eventType=v.eventType??(kind==="event56-transport"?56:55),
 carrier=!["no-transport","delayed-no-transport","initial-empty","loaded","loaded-vehicle","rebuilt","late-special"].includes(kind),
 reference=v.reference??(loaded?"0":"1"),withEnemy=!["initial","initial-empty"].includes(kind),delayed=kind.startsWith("delayed")||loaded;
 return {kind,loaded,vehicleCargo,lateSpecial,rebuilt,transfer,land,eventType,carrier,reference,withEnemy,delayed};
}
const ops=(...actions:[number,string|number][])=>[actions.length,...actions.flatMap(([id,p])=>[id,0,p,0,0,0,0,0])].join(",");
/** Minimal authored Format5 packets of literal LZO records, one flat clear
 * tile for all unspecified coordinates, 60 specified water cells. */
export function authoredWaterPack():string {
 const bytes=new Uint8Array(60*11),view=new DataView(bytes.buffer);let at=0;
 for(let ry=20;ry<=24;ry++)for(let rx=20;rx<=31;rx++){
  view.setUint16(at,rx,true);view.setUint16(at+2,ry,true);view.setUint16(at+4,1,true);at+=11;
 }
 const packets:number[]=[];
 for(let offset=0;offset<bytes.length;offset+=220){
  const chunk=bytes.subarray(offset,offset+220),n=chunk.length,compressed=n+4;
  packets.push(compressed&255,compressed>>8,n&255,n>>8,n+17,...chunk,17,0,0);
 }
 return uint8ArrayToBase64String(packets);
}
export function navyClearedMap(v:NavyVariant={}){
 const {kind,loaded,vehicleCargo,lateSpecial,rebuilt,transfer,land,eventType,carrier,reference,withEnemy,delayed}=settings(v);
 return `[Basic]
Name=Authored harbor clearance
NewINIFormat=4
Player=Lead
HomeCell=99
NextScenario=ridge.map
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
1=${authoredWaterPack()}
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=25025
1=37037
99=25025
2=22031
[Houses]
0=Lead
1=Guard
${kind==="duplicate-country"?"2=Support":""}
[Lead]
Country=Indigo
PlayerControl=yes
TechLevel=10
Credits=500
Color=Blue
[Guard]
Country=Ochre
Color=Red
TechLevel=10
IQ=0
${kind==="duplicate-country"?"[Support]\nCountry=Ochre\nColor=Red":""}
[Structures]
0=Lead,DEPOT,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0
1=Guard,DEPOT,256,36,35,0,None,0,0,1,Guard,0,0,0,0,0
2=Lead,SLIP,256,23,20,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Lead,MECHANIC,256,25,26,1,Guard,0,None,0,0,0,0
${kind==="event56-transport"?"":"1=Guard,MECHANIC,256,34,34,1,Guard,0,None,0,0,0,0"}
[Units]
${withEnemy?"0=Guard,PATROL,256,29,22,64,Guard,"+(transfer?"SHIFT":"None")+",0,-1,0,0,0,-1,None,None,None,0":""}
${carrier?"1=Guard,FERRY,256,30,23,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":""}
${land?"3=Guard,VAN,256,35,34,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":vehicleCargo?"3=Lead,VAN,256,27,26,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":""}
${kind==="remaining"?"2=Guard,PATROL,256,30,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":kind==="unarmed-survivor"?"2=Guard,TUG,256,30,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":""}
[VariableNames]
8=HarborCleared,0
9=ConfirmClearance,0
[Tags]
CLEARTAG=${rebuilt?2:0},Harbor clear,CLEARWATCH
WINTAG=0,Finish,VICTORY
STARTTAG=0,Human production,START
${delayed||rebuilt?"ENABLETAG=0,Enable,ENABLE":""}
${rebuilt?"REBUILDTAG=0,Replacement,REBUILD":""}
${transfer?"SHIFT=0,Ownership change,TRANSFER":""}
[Triggers]
CLEARWATCH=Lead,<none>,No Guard warships,${delayed?1:0},1,1,1,0
VICTORY=Lead,<none>,Celebrate,0,1,1,1,0
START=Lead,<none>,Begin normal production,0,1,1,1,0
${delayed||rebuilt?"ENABLE=Lead,<none>,Enable objective,0,1,1,1,0":""}
${rebuilt?"REBUILD=Guard,<none>,Replacement vessel,0,1,1,1,0":""}
${transfer?"TRANSFER=Guard,<none>,Transfer patrol,0,1,1,1,0":""}
[Events]
CLEARWATCH=${rebuilt?"2":"1"},${eventType},0,${reference}${rebuilt?",36,0,9":""}
VICTORY=1,36,0,8
START=1,13,0,1
${delayed||rebuilt?"ENABLE=1,13,0,"+(loaded?36:24):""}
${rebuilt?"REBUILD=1,13,0,16":""}
${transfer?"TRANSFER=1,13,0,11":""}
[Actions]
CLEARWATCH=${ops([56,8])}
VICTORY=${ops([1,"Lead"])}
START=${ops([3,0])}
${transfer?"TRANSFER="+ops([14,"Lead"]):""}
${delayed?"ENABLE="+ops([53,"CLEARWATCH"]):rebuilt?"ENABLE="+ops([56,9]):""}
${rebuilt?"REBUILD="+ops([7,"REPLACEMENT"])+"\n[TeamTypes]\n0=REPLACEMENT\n[REPLACEMENT]\nName=Replacement patrol\nHouse=Guard\nTaskForce=REP\nWaypoint=2\n[TaskForces]\n0=REP\n[REP]\n0=1,"+(lateSpecial?"FERRY":"PATROL")+"\n":""}
`;
}
export function navyClearedRules(v:NavyVariant={}){
 const {kind,loaded,lateSpecial}=settings(v);
 return new IniFile(`[Indigo]
Armor=1
Firepower=1
[Ochre]
Armor=1
Firepower=1
[General]
HoverHeight=64
HoverBob=0.1
HoverAcceleration=0.1
HoverBrake=0.1
BuildSpeed=0.015
MaximumQueuedObjects=5
[DEPOT]
Sight=15
Power=200
TechLevel=-1
[BuildingTypes]
1=SLIP
[SLIP]
Strength=300
Owner=Indigo,Ochre
Sight=12
TechLevel=-1
Factory=UnitType
Naval=yes
WaterBound=yes
[VehicleTypes]
1=CUTTER
2=PATROL
3=FERRY
4=TUG
[MECHANIC]
Size=1
[CUTTER]
Strength=600
Cost=100
Armor=steel
Owner=Indigo,Ochre
TechLevel=1
Prerequisite=SLIP
Sight=15
Speed=8
ROT=12
Naval=yes
MovementZone=Water
SpeedType=Float
Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}
CanPassiveAquire=no
CanRetaliate=no
Primary=ShoalProbe
[PATROL]
Strength=120
Cost=120
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Sight=12
Speed=6
ROT=12
Naval=yes
MovementZone=Water
SpeedType=Float
Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}
CanPassiveAquire=no
CanRetaliate=yes
Primary=ReturnProbe
[VAN]
Strength=160
Size=1
Owner=Indigo,Ochre
Armor=steel
Speed=6
ROT=12
Sight=8
MovementZone=Normal
SpeedType=Track
Naval=no
CanPassiveAquire=no
CanRetaliate=no
[TUG]
Strength=200
Cost=110
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Sight=12
Speed=6
ROT=12
Naval=yes
Passengers=0
MovementZone=Water
SpeedType=Float
Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}
CanPassiveAquire=no
CanRetaliate=no
[FERRY]
Strength=300
Cost=150
Armor=steel
Owner=Indigo,Ochre
TechLevel=1
Prerequisite=SLIP
Sight=10
Speed=6
ROT=12
Naval=${kind==="malformed-naval"?"1":"yes"}
Passengers=${(kind==="malformed-capacity"||lateSpecial)?"02":kind==="capacity-one"?1:kind==="capacity-five"?5:2}
SizeLimit=2
${loaded?"MovementZone=Amphibious\nSpeedType=Hover\nLocomotor={4A582742-9839-11d1-B709-00A024DDAFD1}":kind==="drive-held"?"MovementZone=Water\nSpeedType=Float\nLocomotor={4A582741-9839-11d1-B709-00A024DDAFD1}":"MovementZone=Water\nSpeedType=Float\nLocomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}"}
${kind==="special-carrier"?"DontScore=yes":""}
CanPassiveAquire=no
CanRetaliate=no
[ShoalProbe]
Range=6
Damage=40
ROF=18
Speed=100
Projectile=FixtureFlash
Warhead=DAMAGE
[ReturnProbe]
Range=6
Damage=20
ROF=25
Speed=100
Projectile=FixtureFlash
Warhead=DAMAGE
[FixtureFlash]
Inviso=yes
AG=yes
[NukePayload]
Damage=0
Range=1
ROF=1
Projectile=FixtureFlash
Warhead=DAMAGE
[DAMAGE]
CellSpread=0
AffectsAllies=no
AffectsOwner=no
PreventScatter=yes
[Clear]
Float=0%
Hover=100%
Track=100%
Wheel=100%
Foot=100%
Buildable=yes
[Water]
Float=100%
Hover=100%
Track=0%
Wheel=0%
Foot=0%
`);
}
export function navyClearedArt(){return new IniFile("[SLIP]\nFoundation=2x2\n[CUTTER]\nVoxel=yes\n[PATROL]\nVoxel=yes\n[FERRY]\nVoxel=yes\n[TUG]\nVoxel=yes");}
export function navyClearedTile(n:number){return {terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0};}
export function readNavyCleared(game:any){
 const lead=game.getPlayerByHouseName("Lead"),guard=game.getPlayerByHouseName("Guard"),
  yard=lead.getOwnedObjects(true).find((o:any)=>o.name==="SLIP");
 const objs=(p:any)=>p.getOwnedObjects(true).map((o:any)=>({
  id:o.id,name:o.name,type:o.type,owner:o.owner.name,hp:o.healthTrait.getHitPoints(),
  tile:[o.tile.rx,o.tile.ry],zone:o.zone??null,spawned:o.isSpawned,world:game.world.hasObjectId(o.id),
  owned:p.getOwnedObjectById(o.id)===o,naval:o.rules.naval,passengers:o.rules.passengers,
  capacity:o.transportTrait?.getMaxCapacity?.()??null,transport:!!o.transportTrait,
  cargo:o.transportTrait?.units.map((u:any)=>u.id)??[],limbo:!!o.limboData,inTransport:o.limboData?.inTransport===true,
  idle:o.unitOrderTrait?.isIdle?.()??null,tasks:o.unitOrderTrait?.getTasks().map((t:any)=>t.constructor.name)??[],
  price:o.purchaseValue??null}));
 return {tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),bank:lead.credits,
  production:lead.productionEnabled,available:lead.production.isAvailableForProduction(game.rules.getObject("CUTTER",ObjectType.Vehicle)),
  queue:lead.production.getQueue(QueueType.Ships).captureState(),delivering:yard.factoryTrait.deliveringUnit?.id??null,
  lead:objs(lead),guard:objs(guard),flag:game.triggers.getLocalVariable(8),confirm:game.triggers.getLocalVariable(9),
  watch:game.triggers.captureState().instances.find((i:any)=>i.id==="CLEARWATCH")??null,
  ended:game.status===GameStatus.Ended,result:game.campaignResult?{victory:game.campaignResult.victory,
    scripted:game.campaignResult.scripted,next:game.campaignResult.nextScenario}:null,profile:game.rules.yrOrdinaryAreaArmorPolicy};
}
export function observeNavyEvents(game:any,events:any[]){
 const off=[EventType.ObjectOwnerChange,EventType.ObjectSpawn,EventType.EnterObject,EventType.FactoryProduceUnit,
  EventType.WeaponFire,EventType.InflictDamage,EventType.ObjectDestroy,EventType.ObjectUnspawn,EventType.EnterTransport].map(typ=>
   game.events.subscribe(typ,(e:any)=>{
    const o=e.target??e.gameObject;
    if(o&&["CUTTER","PATROL","FERRY","TUG","VAN","MECHANIC"].includes(o.name))
     events.push({kind:EventType[typ],tick:game.currentTick,id:o.id,name:o.name,hp:o.healthTrait.getHitPoints(),
      owner:o.owner?.name??null,paid:e.paid??null,price:o.purchaseValue??null,amount:e.damageHitPoints??null,
      source:e.attacker?.obj?.id??e.source?.id??null,previous:e.prevOwner?.name??null,weapon:e.weapon?.rules?.name??null});
   }));
 return ()=>off.forEach((f:any)=>f());
}
function ensure(ok:unknown, why:string):asserts ok{if(!ok)throw Error("Actual authored naval campaign order refused: "+why);}
export function actNavyCleared(game:any, actions:any, v:NavyVariant={}){
 const {kind,loaded,vehicleCargo,transfer,withEnemy}=settings(v),t=game.currentTick,
  lead=game.getPlayerByHouseName("Lead"),guard=game.getPlayerByHouseName("Guard"),
  yard=lead.getOwnedObjects(true).find((o:any)=>o.name==="SLIP"),
  ship=()=>lead.getOwnedObjects(true).find((o:any)=>o.name===(loaded?"FERRY":"CUTTER")),
  rider=()=>lead.getOwnedObjects(true).find((o:any)=>o.name===(vehicleCargo?"VAN":"MECHANIC"));
 if(t===20&&withEnemy){
  ensure(lead.productionEnabled&&lead.production.isAvailableForProduction(game.rules.getObject(loaded?"FERRY":"CUTTER",ObjectType.Vehicle)),"real Ships queue gate");
  actions.queueForProduction(QueueType.Ships,ObjectType.Vehicle,loaded?"FERRY":"CUTTER",1);
 }
 if(loaded){
  const a=ship(),r=rider();
  if(t===176){ensure(a&&a.unitOrderTrait.isIdle()&&!yard.factoryTrait.deliveringUnit,"settled paid ferry");actions.orderUnits([a.id],OrderType.Move,26,25);}
  if(t===320){ensure(a&&r&&a.unitOrderTrait.isIdle()&&a.tile.rx===26&&a.tile.ry===25,"actual shore arrival");actions.orderUnits([r.id],OrderType.EnterTransport,a.id);}
  if(t===(vehicleCargo?363:348)){ensure(a&&r&&a.unitOrderTrait.isIdle()&&a.transportTrait.units.includes(r)&&r.limboData?.inTransport,"actual cargo entered");actions.orderUnits([a.id],OrderType.Move,30,23);}
 }else if(withEnemy&&kind!=="no-attack"&&!transfer&&t===141){
  const a=ship(),target=guard.getOwnedObjects(true).find((o:any)=>o.name==="PATROL"&&o.tile.rx===29&&o.tile.ry===22);
  ensure(a&&target&&a.unitOrderTrait.isIdle()&&!yard.factoryTrait.deliveringUnit&&target.isSpawned,"actual settled paid attacker and hostile target");
  actions.orderUnits([a.id],OrderType.Attack,target.id);
 }
}
export function startNavyCleared(v:NavyVariant={},resume?:Replay,viewer=false){
 const map=new MapFile().fromString(navyClearedMap(v));
 ensure(map.maxTileNum===1&&map.tiles.filter(t=>t?.tileNum===1).length===60,"actual encoded authored water map");
 const terrain={getTileImage:navyClearedTile,isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
 const opts={...(resume?.gameOpts??campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts),
  gameSpeed:5,credits:0,unitCount:0,maxSlots:2,shortGame:false,cratesAppear:false,superWeapons:false,
  multiEngineer:!!v.multiEngineer,humanPlayers:[{name:"Commander",countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers:[]};
 const scoped=profile({mode:"credit",...v});
 const game=GameFactory.create(map as any,terrain,rules.clone(),art.clone().mergeWith(navyClearedArt()),new IniFile(),navyClearedRules(v),[],
  71,1,opts as any,{getById(){throw Error("Campaign does not use skirmish mode");}} as any,v.solo!==false,{},undefined,
  new BoxedVar(false),new BoxedVar(-1),undefined,v.engineerPolicy??"legacy",scoped.npatchEdition,scoped.edition,undefined,scoped.yrAreaArmorProfile);
 const local=v.solo!==false?game.resolveLocalPlayerForSession("Commander"):game.getPlayerByHouseName("Lead");
 game.init(viewer?undefined:local);game.start();
 const replay=new Replay();replay.gameOpts=opts;replay.name="Authored harbor clearance";
 if(resume){replay.actionRecords=[...resume.actionRecords];replay.eventRecords=[...resume.eventRecords];replay.hashCheckpoints=[...resume.hashCheckpoints];}
 const f=new ActionFactory();new ActionFactoryReg().register(f,game,local.name);const q=new ActionQueue();
 const turns=(()=>{try{return new SoloPlayTurnManager(game,local,q,undefined,new ReplayRecorder(game,replay),resume?{
  records:resume.actionRecords,hashCheckpoints:resume.hashCheckpoints,untilTick:resume.finishedTick!,actionFactory:f,
  extensionState:resume.extensionState,worldState:resume.worldState,
  restoreExtensionState:state=>restoreExtensionState(game,state,{strict:true,pendingSelectionPolicy:"solo-resume",superWeaponWorld:game}),
  restoreWorldState:state=>restoreWorldState(game,state,{strict:true,createObject:(type,name)=>game.createObject(type,name),
    spawnObject:(obj,tile)=>game.restoreSpawnedObject(obj,tile),unspawnObject:obj=>game.restoreUnspawnedObject(obj)})}:undefined);}
  catch(e){game.dispose();throw e;}})();
 turns.init();const actions=new ActionsApi(game as any,f,q,local),events:any[]=[],off=observeNavyEvents(game,events);
 return {game,local,actions,turns,replay,events,read:()=>readNavyCleared(game),act:()=>actNavyCleared(game,actions,v),
  step(n=1){for(let i=0;i<n&&game.status!==GameStatus.Ended;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());},
  checkpoint(recorded=true){const r=new Replay();Object.assign(r,{gameOpts:opts,name:replay.name,worldState:captureWorldState(game),extensionState:captureExtensionState(game)});
   if(recorded){r.actionRecords=[...replay.actionRecords];r.eventRecords=[...replay.eventRecords];r.hashCheckpoints=[...replay.hashCheckpoints];}
   const pending=turns.capturePendingSoloCampaignSelections();if(pending)r.extensionState={...r.extensionState as object,pendingSoloCampaignSelections:pending};
   r.finish(game.currentTick);return r.serialize();},
  dispose(){off();turns.dispose();game.dispose();}};
}
export function observeNavyCleared(v:NavyVariant={},limit=600){
 const run=startNavyCleared(v);try{
  const rows=[run.read()];while(!run.read().ended&&run.game.currentTick<limit){run.act();run.step();rows.push(run.read());}
  return {rows,events:run.events.slice(),records:run.replay.actionRecords.map(a=>[a.tick,a.actionType,[...a.data]])};
 }finally{run.dispose();}
}
