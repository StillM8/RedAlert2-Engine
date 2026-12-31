// Fixture-only authored ordinary structure native-format rehearsal.
// It supplies ordinary ActionsApi intents independently of any YRRP planner.
// The caller injects at most one explicitly bound project action each tick.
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
GamePackageVersion=Fixture Production 1.0
Side=0
Color=1
IsSpectator=False
Scenario=spawnmap.ini
UIGameMode=Battle
UIMapName=Native ordinary structure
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
Name=Native ordinary structure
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
`;
export const generated=()=>new TextEncoder().encode(mapText());
// Native heap=42, actual project internal building index=1. Native house 3 maps
// to engine Blue, not a numeric alias. Names are independently authored.
export const fixtureBindings={
 format:'ra2-native-ordinary-structures-1',
 package:'Fixture Production 1.0',map:'Native ordinary structure',seed:77,
 recordedStart:{gameMode:4,uniqueIdCounter:0,seed:77,randomNext1:0,randomNext2:0,randomizerTable:Array(250).fill(0) as number[],gameSpeed:5},
 houses:[{stock:3,engine:1,name:'Blue'},{stock:2,engine:0,name:'Amber'}],
 types:[{nativeRtti:7,nativeHeap:42,name:'PLANT',engineIndex:1,ordinaryLandStructures:true}],
 cells:[{x:19,y:22,ordinaryGround:true},{x:20,y:22,ordinaryGround:true}]
} as const;
export type Wire={tick:number;enginePlayer:number;type:ActionType;bytes:Uint8Array};
type Intent={tick:number;player:string;kind:'produce'|'place';cell?:[number,number]};
// This list is *not* generated from writer bytes or from a bound plan.
const positive:Intent[]=[
 {tick:10,player:'Blue',kind:'produce'},
 {tick:120,player:'Blue',kind:'place',cell:[19,22]}
];
const controls:Intent[]=[
 {tick:10,player:'Blue',kind:'produce'},
 {tick:11,player:'Blue',kind:'place',cell:[19,22]}, // premature
 {tick:80,player:'Amber',kind:'place',cell:[19,22]}, // no ticket
 {tick:90,player:'Blue',kind:'place',cell:[20,22]}, // occupied by own yard
 {tick:120,player:'Blue',kind:'place',cell:[19,22]}
];
export function makeWorld(mapBytes=generated()){
 const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.5
MultipleFactory=1
MaximumQueuedObjects=5
BuildupTime=0.03
[BuildingTypes]
1=PLANT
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
 const graphics=art.clone().mergeWith(new IniFile('[PLANT]\nFoundation=1x1'));
 const game=GameFactory.create(new MapFile(VirtualFile.fromBytes(mapBytes,'spawnmap.ini')) as any,
  {getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false},cfg,graphics,
  new IniFile(),new IniFile(),[],77,1,{gameMode:0,gameSpeed:5,credits:1000,unitCount:0,maxSlots:2,shortGame:false,cratesAppear:false,superWeapons:false,
    humanPlayers:[{name:'Amber',countryId:1,colorId:4,startPos:0,teamId:0},{name:'Blue',countryId:0,colorId:1,startPos:1,teamId:1}],aiPlayers:[]} as any,
  {getById:()=>({type:GameModeType.Battle})},true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
 const blue=game.getPlayerByName('Blue'),amber=game.getPlayerByName('Amber');game.init(blue);game.start();
 const f=new ActionFactory(),queues=[new ActionQueue(),new ActionQueue()];new ActionFactoryReg().register(f,game,blue.name);
 const players=[amber,blue];
 if(players.some((p,i)=>game.getPlayerNumber(p)!==i)||game.rules.getBuilding('PLANT').index!==1)
  throw Error('Independent fixture binding differs from actual canonical world');
 const apis=players.map((p,i)=>new ActionsApi(game as any,f,queues[i],p)),placements:any[]=[],rejections:any[]=[];
 game.events.subscribe(EventType.BuildingPlace,(e:any)=>{if(e.target?.name==='PLANT')placements.push({tick:game.currentTick,id:e.target.id,player:e.target.owner.name,price:e.target.purchaseValue,cell:[e.target.tile.rx,e.target.tile.ry]});});
 game.events.subscribe(EventType.BuildingFailedPlace,(e:any)=>{if(e.name==='PLANT')rejections.push({tick:game.currentTick,player:e.player.name,cell:[e.tile.rx,e.tile.ry]});});
 const observe=()=>({tick:game.currentTick,hash:game.getHash(),nextId:game.nextObjectId.value,
  players:players.map(p=>({name:p.name,credits:p.credits,queue:p.production.getQueue(QueueType.Structures).captureState(),built:p.getUnitsBuilt(ObjectType.Building),
   plants:p.getOwnedObjects().filter(o=>o.name==='PLANT').map((o:any)=>({id:o.id,owner:o.owner.name,price:o.purchaseValue,cell:[o.tile.rx,o.tile.ry],status:o.buildStatus,hp:o.healthTrait.getHitPoints()}))})),
  placements:placements.slice(),rejections:rejections.slice()});
 // Legacy YRRP fixtures retain their literal tick10/120 schedule. The
 // separate authored projection may choose a later natural completed-yard
 // tick for its one independent ordinary Produce input.
 function independentActions(tick:number,withControls:boolean,ordinaryProduceTick=10){
  const intent=(withControls?controls:positive).find(x=>!withControls&&x.kind==='produce'?ordinaryProduceTick===tick:x.tick===tick);
  if(intent){
   const slot=players.findIndex(p=>p.name===intent.player);
   if(intent.kind==='produce')apis[slot].queueForProduction(QueueType.Structures,ObjectType.Building,'PLANT',1);
   else apis[slot].placeBuilding('PLANT',...intent.cell!);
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
 return {game,players,f,observe,independentActions,mappedActions};
}
const names=['Amber','Blue'];
// Ordinary normal-project actions, or independently projected engine action bytes,
// use the same real LAN serializer, parser, turn manager and replay recorder.
// Only the transport is deterministic local in-memory data; do not call this wire parity.
export function runLan(withControls:boolean,wires?:readonly Wire[]|((game:ReturnType<typeof makeWorld>['game'])=>readonly Wire[])){
 const w=makeWorld(),replay=new Replay(),rec=new ReplayRecorder(w.game,replay),s=new Serializer();
 replay.engineVersion='fixture/1';replay.modHash='fixture-production';replay.gameId='offline-authored';replay.gameOpts=w.game.gameOpts;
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
  for(let i=0;i<turns;i++){actions=resolved===undefined?w.independentActions(i,withControls):w.mappedActions(i,resolved);if(!manager.doGameTurn(i))throw Error('Fixture stalled');trace.push(w.observe())}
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
