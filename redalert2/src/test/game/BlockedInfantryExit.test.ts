import { test, expect } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { OrderType } from "@/game/order/OrderType";
import { ObjectType } from "@/engine/type/ObjectType";
import { TerrainType } from "@/engine/type/TerrainType";
import { QueueType, QueueStatus } from "@/game/player/production/ProductionQueue";
import { EventType } from "@/game/event/EventType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { rules, art, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";

type Layout = "normal" | "west-blocked" | "sealed";
function scenario(layout: Layout = "normal") {
 const cfg = rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=10
Power=1000
[BuildingTypes]
1=SHOP
2=BLOCKER
[SHOP]
BuildCat=Tech
Strength=200
Cost=100
TechLevel=1
Owner=Indigo,Ochre
Factory=InfantryType
GDIBarracks=yes
Adjacent=5
BaseNormal=yes
Power=0
[BLOCKER]
BuildCat=Power
Adjacent=5
Strength=300
Cost=80
TechLevel=1
Owner=Indigo,Ochre
BaseNormal=yes
Power=100
[InfantryTypes]
1=SCOUT
[SCOUT]
Strength=100
Cost=75
Speed=7
ROT=8
Sight=5
TechLevel=1
Owner=Indigo,Ochre
Prerequisite=SHOP
SpeedType=Foot
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
IsSelectableCombatant=yes
CanPassiveAquire=no
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
 const graphics=art.clone().mergeWith(new IniFile("[SHOP]\nFoundation=3x2\n[BLOCKER]\nFoundation=2x2\n[SCOUT]"));
 const extraCells = layout === "west-blocked" ? [[24,24],[24,25],[23,24],[23,25]] : layout === "sealed" ? [[24,21],[25,21],[26,21],[23,22],[23,23],[27,22],[27,23],[24,24]] : [];
 if (extraCells.length) {
   cfg.mergeWith(new IniFile("[BuildingTypes]\n3=OBSTACLE\n[OBSTACLE]\nStrength=500\nTechLevel=-1\nOwner=Indigo,Ochre\nBaseNormal=no"));
   graphics.mergeWith(new IniFile("[OBSTACLE]\nFoundation=1x1"));
 }
 const map=new MapFile().fromString(`[Basic]
Name=Authored infantry exit
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
[Structures]
0=Blue,DEPOT,256,23,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,29,26,0,None,0,0,1,Guard,0,0,0,0,0
${extraCells.map(([x,y],i)=>`${2+i}=Blue,OBSTACLE,256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`).join("\n")}`);
 const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
 const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Exit,fixture.ini,standard,yes"),()=>cfg);
 const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
 const opts={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]};
 const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
 const local=game.getPlayerByName("Blue");game.init(local);game.start();
 const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
 const replay=new Replay();replay.gameOpts=opts as any;replay.name="Authored exit";
 const turns=new SoloPlayTurnManager(game,local,queue,undefined,new ReplayRecorder(game,replay));turns.init();
 const api=new ActionsApi(game as any,factory,queue,local), construction=local.production.getQueue(QueueType.Structures), infantry=local.production.getQueue(QueueType.Infantry),worker=game.getConstructionWorker(local);
 const births:any[]=[];game.events.subscribe(EventType.FactoryProduceUnit,e=>{if(e.target.owner===local&&e.target.name==="SCOUT")births.push({tick:game.currentTick,id:e.target.id,value:e.target.purchaseValue});});
 const step=(k=1)=>{for(let i=0;i<k;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
 const until=(pred:()=>boolean,max=1200)=>{for(let i=0;i<max&&!pred();i++)step();if(!pred())throw Error("Fixture condition timeout at tick "+game.currentTick);};
 const get=(name:string)=>local.getOwnedObjects().find(x=>x.name===name) as any;
 const prepare=(name:string)=>{api.queueForProduction(QueueType.Structures,ObjectType.Building,name,1);step();expect(construction.currentSize).toBe(1);until(()=>construction.status===QueueStatus.Ready);};
 const place=(name:string,x:number,y:number)=>{const tile=game.map.tiles.getByMapCoords(x,y)!;const legal=worker.canPlaceAt(name,tile,{normalizedTile:true,paidPlacement:true});expect(legal).toBe(true);api.placeBuilding(name,x,y);step();expect(construction.currentSize).toBe(0);const object=get(name);expect(object?.tile.rx).toBe(x);expect(object?.tile.ry).toBe(y);return object;};
 const tile=(t:any)=>t?[t.rx,t.ry]:null;
 const view=()=>{const host=get("SHOP"),ft=host?.factoryTrait,u=get("SCOUT"),task=u?.unitOrderTrait.getCurrentTask(); const target=host?.rallyTrait.getRallyPoint();return {tick:game.currentTick,bank:local.credits,host:tile(host?.tile),gdiBarracks:host?.rules.gdiBarracks,visibleRally:tile(target),cachedRally:tile(ft?.deliveryRally?.rallyPoint),rallyNode:tile(ft?.deliveryRally?.rallyNode?.tile),factoryStatus:ft?.status,retry:ft?.exitRetryTicks,unit:tile(u?.tile),inside:!!u&&ft.unitIsInsideFactory(u,host,game),task:task?.constructor.name,taskTarget:tile(task?.targetTile),hasTasks:u?.unitOrderTrait.hasTasks(),births:births.slice(),infQueue:infantry.status,hash:game.getHash()};};
 return {game,local,api,construction,infantry,worker,births,step,until,prepare,place,get,view,replay,units:()=>local.getOwnedObjects().filter(o=>o.name==="SCOUT") as any[],order:(n=1)=>api.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SCOUT",n),rally:(x:number,y:number)=>api.orderUnits([get("SHOP").id],OrderType.Move,x,y),dispose(){turns.dispose();game.dispose();}};
}

// Exact previously observed untouched-build hashes for these authored layouts.
const controls = [
 {name:"normal",before:false,after:false,birthHash:1087753330,settledHash:1955802098,at:[25,24]},
 {name:"blocker-before-factory",before:true,after:false,birthHash:1604146645,settledHash:2018023951,at:[24,25]},
 {name:"blocker-before-infantry",before:false,after:true,birthHash:2923146613,settledHash:1952449738,at:[24,25]},
] as const;
for(const mode of controls) test("unchanged ordinary paid first exit: "+mode.name,()=>{
 const s=scenario();try{
  if(mode.before){s.prepare("BLOCKER");s.place("BLOCKER",25,24);s.step(30);}
  s.prepare("SHOP");s.place("SHOP",24,22);s.step(30);
  if(mode.after){s.prepare("BLOCKER");s.place("BLOCKER",25,24);s.step(30);}
  s.order();s.until(()=>s.births.length===1);
  expect(s.view()).toMatchObject({host:[24,22],gdiBarracks:true,visibleRally:[25,24],unit:[25,23],inside:true,task:"ExitFactoryTask",hash:mode.birthHash});
  s.step(300);
  expect(s.view()).toMatchObject({unit:[...mode.at],inside:false,factoryStatus:0,cachedRally:null,hash:mode.settledHash});
  expect(s.births).toHaveLength(1);
 }finally{s.dispose();}
},60_000);

function lateBlocked(layout:Layout="normal",quantity=1){
 const s=scenario(layout);
 try {
  s.prepare("SHOP");s.place("SHOP",24,22);s.step(30);s.prepare("BLOCKER");
  s.order(quantity);s.until(()=>s.births.length===1);
  expect(s.view()).toMatchObject({visibleRally:[25,24],cachedRally:[25,24],unit:[25,23],inside:true,task:"ExitFactoryTask",factoryStatus:1});
  s.place("BLOCKER",25,24);
  // The first exit died because an actual legal paid placement blocked its
  // destination, not because a test injected a task or unit.
  expect(s.view()).toMatchObject({cachedRally:[25,24],unit:[25,23],inside:true,hasTasks:false,factoryStatus:1});
  return s;
 } catch(error) { s.dispose(); throw error; }
}

function recoverTwo(){
 const s=lateBlocked("normal",2);try{
  const hashes:number[]=[];
  for(let i=0;i<350;i++){s.step();hashes.push(s.game.getHash());}
  const host=s.get("SHOP"),units=s.units();
  expect(s.births).toHaveLength(2);
  expect(new Set(s.births.map(v=>v.id)).size).toBe(2);
  expect(s.births.map(v=>v.value)).toEqual([75,75]);
  expect(units).toHaveLength(2);
  expect(units.every(u=>u.isSpawned&&!host.factoryTrait.unitIsInsideFactory(u,host,s.game))).toBe(true);
  expect(s.local.getUnitsBuilt(ObjectType.Infantry)).toBe(2);
  expect(s.local.credits).toBe(1000-100-80-150);
  expect(s.infantry.currentSize).toBe(0);
  expect(host.factoryTrait.status).toBe(0);
  return {hashes,births:s.births.slice(),locations:units.map(u=>[u.tile.rx,u.tile.ry])};
 } finally{s.dispose();}
}

test("legal late structure blocks cached infantry exit; deterministic alternate frees factory and delivers both paid tickets",()=>{
 const a=recoverTwo(),b=recoverTwo();expect(a).toEqual(b);
},60_000);

test("ordinary changed rally directs the already-paid trapped infantry through a clear adjacent edge",()=>{
 const s=lateBlocked();try{
  s.rally(27,22);s.step();
  expect(s.view()).toMatchObject({visibleRally:[27,22],cachedRally:[25,24],inside:true});
  s.step(300);
  expect(s.view()).toMatchObject({visibleRally:[27,22],cachedRally:null,unit:[27,22],inside:false,factoryStatus:0,bank:745});
  expect(s.births).toHaveLength(1);expect(s.local.getUnitsBuilt(ObjectType.Infantry)).toBe(1);
 }finally{s.dispose();}
},60_000);

test("all adjacent cells blocked: keep the same held paid member rather than fabricate an exit",()=>{
 const s=lateBlocked("sealed");try{
  s.step(300);
  expect(s.view()).toMatchObject({cachedRally:[25,24],unit:[25,23],inside:true,factoryStatus:1,bank:745});
  expect(s.births).toHaveLength(1);expect(s.local.getUnitsBuilt(ObjectType.Infantry)).toBe(1);
 }finally{s.dispose();}
},60_000);

test("unchanged ordinary paid first exit with preplaced west-south and south blockers",()=>{
 const s=scenario("west-blocked");try{
  s.prepare("BLOCKER");s.place("BLOCKER",25,24);s.step(30);
  s.prepare("SHOP");s.place("SHOP",24,22);s.step(30);
  s.order();s.until(()=>s.births.length===1);
  expect(s.view()).toMatchObject({visibleRally:[25,24],cachedRally:[27,26],unit:[25,23],inside:true,task:"ExitFactoryTask",hash:2741775458});
  s.step(300);
  expect(s.view()).toMatchObject({cachedRally:null,unit:[27,26],inside:false,factoryStatus:0,hash:2530417565});
  expect(s.births).toHaveLength(1);
 }finally{s.dispose();}
},60_000);
