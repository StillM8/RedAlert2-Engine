// Fixture-only strict mixed structure + ground movement rehearsal baseline.
// Independently authored normal ActionsApi intents, no native projection runtime changes.
// Each authored native event maps to one project production action or select+move pair.
import {IniFile} from '@/data/IniFile';
import {MapFile} from '@/data/MapFile';
import {VirtualFile} from '@/data/vfs/VirtualFile';
import {TerrainType} from '@/engine/type/TerrainType';
import {ObjectType} from '@/engine/type/ObjectType';
import {GameFactory} from '@/game/GameFactory';
import {GameModeType} from '@/game/ini/GameModeType';
import {BoxedVar} from '@/util/BoxedVar';
import {ActionFactory} from '@/game/action/ActionFactory';
import {ActionFactoryReg} from '@/game/action/ActionFactoryReg';
import {ActionQueue} from '@/game/action/ActionQueue';
import {ActionsApi} from '@/game/api/ActionsApi';
import {OrderType} from '@/game/order/OrderType';
import {ZoneType} from '@/game/gameobject/unit/ZoneType';
import {ActionType} from '@/game/action/ActionType';
import {QueueType} from '@/game/player/production/ProductionQueue';
import {EventType} from '@/game/event/EventType';
import {LanLockstepTurnManager} from '@/network/lan/LanLockstepTurnManager';
import {Replay} from '@/network/gamestate/Replay';
import {ReplayRecorder} from '@/network/gamestate/ReplayRecorder';
import {ReplayTurnManager} from '@/network/gamestate/ReplayTurnManager';
import {Serializer} from '@/network/gameopt/Serializer';
import {rules,art,solidOverlayPack} from './AuthoredRelayContent';
export const turns=180;
export const launch=`[Settings]
Name=Blue
GamePackageVersion=Fixture Mixed Ground 1.0
Side=0
Color=1
IsSpectator=False
Scenario=spawnmap.ini
UIGameMode=Battle
UIMapName=Native mixed ground
PlayerCount=2
AIPlayers=0
Seed=77
Protocol=2
GameID=9871
Host=True
Port=48010
[Other1]
Name=Amber
Side=1
Color=4
IsSpectator=False
Port=48011
[SpawnLocations]
Multi1=1
Multi2=0
`;
export const mapText=()=>`[Basic]
Name=Native mixed ground
NewINIFormat=4
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=28028
1=19019
[Structures]
0=Blue,DEPOT,256,20,22,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,26,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,SCOUT,256,22,21,1,Guard,0,None,0,0,0,0,0
1=Blue,SCOUT,256,24,22,1,Guard,0,None,0,0,0,0,0
2=Amber,SCOUT,256,26,24,1,Guard,0,None,0,0,0,0,0
`;
export const generated=()=>new TextEncoder().encode(mapText());
// Native heap=42, actual project internal building index=1. Native house 3 maps
// to engine Blue, not a numeric alias. Names are independently authored.
export const fixtureBindings={
 format:'ra2-native-mixed-ordinary-ground-1',
 package:'Fixture Mixed Ground 1.0',map:'Native mixed ground',seed:77,
 recordedStart:{gameMode:4,uniqueIdCounter:0,seed:77,randomNext1:0,randomNext2:0,randomizerTable:Array(250).fill(0) as number[],gameSpeed:5},
 // Independently observed B45 project startup fingerprint, not a native CRC or RNG value.
 projectStart:{gameId:77,seedSequence:1,nextObjectId:8,hash:917382078},
 houses:[{stock:3,engine:1,name:'Blue'},{stock:2,engine:0,name:'Amber'}],
 types:[{nativeRtti:7,nativeHeap:42,name:'PLANT',engineIndex:1,ordinaryLandStructures:true}],
 // Engine ID 3 observed on the independently authored real B45 startup, never inferred from handle66051.
 objects:[{nativeRtti:52,nativeHandle:66051,engineId:3,name:'SCOUT',playerName:'Blue',startCell:{x:22,y:21},ordinaryGroundInfantry:true}],
 cells:[{x:19,y:22,ordinaryGround:true},{x:20,y:22,ordinaryGround:true}],
 groundCells:[{x:23,y:22,ordinaryGround:true},{x:22,y:22,ordinaryGround:true},{x:25,y:25,ordinaryGround:true}]
} as const;
export type Wire={tick:number;enginePlayer:number;type:ActionType;bytes:Uint8Array};
export type Mode='ordinary'|'placement-controls'|'foreign-owner';
type Intent={tick:number;player:string;kind:'produce'|'place'|'move';cell?:[number,number]};
// This list is *not* generated from writer bytes or from a bound plan.
const positive:Intent[]=[
 {tick:10,player:'Blue',kind:'produce'},
 {tick:30,player:'Blue',kind:'move',cell:[23,22]},
 {tick:120,player:'Blue',kind:'place',cell:[19,22]},
 {tick:140,player:'Blue',kind:'move',cell:[22,22]}
];
const controls:Intent[]=[
 ...positive,
 {tick:11,player:'Blue',kind:'place',cell:[19,22]}, // premature
 {tick:80,player:'Amber',kind:'place',cell:[19,22]}, // no ticket
 {tick:90,player:'Blue',kind:'place',cell:[20,22]}, // occupied by own yard
];
const foreign:Intent[]=[
 ...positive,{tick:70,player:'Amber',kind:'move',cell:[25,25]} // not the scout's owner
];
const inputs=(mode:Mode)=>mode==='ordinary'?positive:mode==='placement-controls'?controls:foreign;
export function makeWorld(opts:{rulesPatch?:string;seed?:number;sequence?:number;mapBytes?:Uint8Array}={}){
 const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.5
MultipleFactory=1
MaximumQueuedObjects=5
BuildupTime=0.03
[BuildingTypes]
1=PLANT
[InfantryTypes]
1=SCOUT
[SCOUT]
Strength=50
Speed=6
Sight=4
Armor=none
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Strength=2000
Power=500
TechLevel=-1
Sight=10
[PLANT]
Owner=Indigo,Ochre
Strength=200
Armor=steel
Cost=120
Power=100
TechLevel=1
Prerequisite=DEPOT
BuildCat=Power
Adjacent=8
BaseNormal=yes
Sight=4`));
 if(opts.rulesPatch)cfg.mergeWith(new IniFile(opts.rulesPatch));
 const graphics=art.clone().mergeWith(new IniFile('[PLANT]\nFoundation=1x1\n[SCOUT]\n'));
 const game=GameFactory.create(new MapFile(VirtualFile.fromBytes(opts.mapBytes??generated(),'spawnmap.ini')) as any,
  {getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false},cfg,graphics,
  new IniFile(),new IniFile(),[],opts.seed??77,opts.sequence??1,{gameMode:0,gameSpeed:5,credits:1000,unitCount:0,maxSlots:2,shortGame:false,cratesAppear:false,superWeapons:false,
    humanPlayers:[{name:'Amber',countryId:1,colorId:4,startPos:0,teamId:0},{name:'Blue',countryId:0,colorId:1,startPos:1,teamId:1}],aiPlayers:[]} as any,
  {getById:()=>({type:GameModeType.Battle})},true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
 const blue=game.getPlayerByName('Blue'),amber=game.getPlayerByName('Amber');game.init(blue);game.start();
 const first=(x:number,y:number)=>game.world.getAllObjects().find((o:any)=>o.name==='SCOUT'&&o.tile?.rx===x&&o.tile?.ry===y) as any;
 const scout=first(22,21),blueDecoy=first(24,22),amberDecoy=first(26,24);
 if(!scout||!blueDecoy||!amberDecoy||scout.owner!==blue||blueDecoy.owner!==blue||amberDecoy.owner!==amber||
    [scout,blueDecoy,amberDecoy].some(o=>!o.isInfantry()||o.zone!==ZoneType.Ground||o.isDestroyed||!o.isSpawned))
  throw Error('Independent mixed fixture startup mover differs');
 const unitState=(o:any)=>({id:o.id,name:o.name,owner:o.owner.name,cell:[o.tile.rx,o.tile.ry],zone:o.zone,
    hp:o.healthTrait.getHitPoints(),world:[o.position.worldPosition.x,o.position.worldPosition.y,o.position.worldPosition.z],
    task:o.unitOrderTrait.getCurrentTask()?.constructor.name??null});
 const f=new ActionFactory(),queues=[new ActionQueue(),new ActionQueue()];new ActionFactoryReg().register(f,game,blue.name);
 const players=[amber,blue];
 if(players.some((p,i)=>game.getPlayerNumber(p)!==i)||game.rules.getBuilding('PLANT').index!==1)
  throw Error('Independent fixture binding differs from actual canonical world');
 const apis=players.map((p,i)=>new ActionsApi(game as any,f,queues[i],p)),placements:any[]=[],rejections:any[]=[];
 game.events.subscribe(EventType.BuildingPlace,(e:any)=>{if(e.target?.name==='PLANT')placements.push({tick:game.currentTick,id:e.target.id,player:e.target.owner.name,price:e.target.purchaseValue,cell:[e.target.tile.rx,e.target.tile.ry]});});
 game.events.subscribe(EventType.BuildingFailedPlace,(e:any)=>{if(e.name==='PLANT')rejections.push({tick:game.currentTick,player:e.player.name,cell:[e.tile.rx,e.tile.ry]});});
 const observe=()=>({tick:game.currentTick,hash:game.getHash(),nextId:game.nextObjectId.value,
  scouts:[scout,blueDecoy,amberDecoy].map(unitState),
  players:players.map(p=>({name:p.name,credits:p.credits,queue:p.production.getQueue(QueueType.Structures).captureState(),built:p.getUnitsBuilt(ObjectType.Building),
   plants:p.getOwnedObjects().filter(o=>o.name==='PLANT').map((o:any)=>({id:o.id,owner:o.owner.name,price:o.purchaseValue,cell:[o.tile.rx,o.tile.ry],status:o.buildStatus,hp:o.healthTrait.getHitPoints()}))})),
  placements:placements.slice(),rejections:rejections.slice()});
 function independentActions(tick:number,mode:Mode){
  const intent=inputs(mode).find(x=>x.tick===tick);
  if(intent){
   const slot=players.findIndex(p=>p.name===intent.player);
   if(intent.kind==='produce')apis[slot].queueForProduction(QueueType.Structures,ObjectType.Building,'PLANT',1);
   else if(intent.kind==='place') apis[slot].placeBuilding('PLANT',...intent.cell!);
   else apis[slot].orderUnits([scout.id],OrderType.Move,...intent.cell!,false);
  }
  return queues.map(q=>q.dequeueAll());
 }
 function mappedActions(tick:number,wires:readonly Wire[]){
  const result=[[],[]] as any[][];
  for(const cmd of wires.filter(w=>w.tick===tick)){
   const a=f.create(cmd.type);a.unserialize(cmd.bytes);a.player=players[cmd.enginePlayer];result[cmd.enginePlayer].push(a);
  }
  return result;
 }
 return {game,players,f,observe,independentActions,mappedActions,movers:[scout,blueDecoy,amberDecoy]};
}
const names=['Amber','Blue'];
// Ordinary normal-project actions, or independently projected engine action bytes,
// use the same real LAN serializer, parser, turn manager and replay recorder.
// Only the transport is deterministic local in-memory data; do not call this wire parity.
export function runLan(mode:Mode,wires?:readonly Wire[]|((game:ReturnType<typeof makeWorld>['game'])=>readonly Wire[])){
 const w=makeWorld(),replay=new Replay(),rec=new ReplayRecorder(w.game,replay),s=new Serializer();
 replay.engineVersion='fixture/1';replay.modHash='fixture-mixed-ground';replay.gameId='offline-authored';replay.gameOpts=w.game.gameOpts;
 let local:Uint8Array|undefined,actions:any[][]=[];
 const fake={
  submitLocalTurn(tick:number,bytes:Uint8Array){local=bytes;return String(tick)},
  tryConsumeTurn(tick:number){if(!local)throw Error('Missing local turn');const own=local;local=undefined;
   return {tick,controlPeerId:'Blue',dropPeerIds:[],batches:names.map((name,i)=>({peerId:name,actionData:i===1?own:s.serializePlayerActions(actions[i].map(a=>({id:a.actionType,params:a.serialize()})))}))}},
  getHumanAssignment(peer:string){return names.includes(peer)?{name:peer}:undefined}
 };
 const manager=new LanLockstepTurnManager(w.game,w.players[1],{dequeueAll:()=>actions[1]},w.f,fake as any,undefined,undefined,rec);
 const trace=[w.observe()];
 try{
  const resolved=typeof wires==='function'?wires(w.game):wires;
  for(let i=0;i<turns;i++){actions=resolved===undefined?w.independentActions(i,mode):w.mappedActions(i,resolved);if(!manager.doGameTurn(i))throw Error('Fixture stalled');trace.push(w.observe())}
  replay.finish(turns);return {trace,encoded:replay.serialize(),records:replay.actionRecords.map(a=>({tick:a.tick,player:a.playerId,type:a.actionType,bytes:[...a.data]}))};
 }finally{w.game.dispose()}
}
export function runCold(encoded:string){
 const w=makeWorld(),r=new Replay();r.unserialize(encoded);
 const p=new ReplayTurnManager(w.game,r,w.f),trace=[w.observe()];
 try{
  for(let i=0;i<turns;i++){if(!p.doGameTurn(i))throw Error('Fixture replay ended early');trace.push(w.observe())}
  if(p.doGameTurn(turns)||!p.isFinished())throw Error('Missing terminal checkpoint');
  return trace;
 }finally{w.game.dispose()}
}
