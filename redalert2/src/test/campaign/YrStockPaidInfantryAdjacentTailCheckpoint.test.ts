import {test,expect} from "bun:test";
import {startBuildInfantry,type BuildInfantryVariant} from "../helpers/YrStockBuildInfantryEventScenario";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {FactoryType} from "@/game/rules/TechnoRules";
import {ObjectType} from "@/engine/type/ObjectType";
import {PAID_INFANTRY_EXIT_TASK} from "@/game/gameobject/task/PaidInfantryExitType";
import {PAID_INFANTRY_TAIL_EXIT_TASK} from "@/game/gameobject/task/PaidInfantryTailExitType";
import {PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK} from "@/game/gameobject/task/PaidInfantryAdjacentTailExitType";
type Scenario=ReturnType<typeof startBuildInfantry>;
const same=(a:unknown,b:unknown)=>expect(JSON.stringify(a)).toBe(JSON.stringify(b));
const actorOf=(x:Scenario)=>x.refs.find(a=>a.name==="SCOUT");
const taskOf=(x:Scenario)=>actorOf(x)?.unitOrderTrait.getCurrentTask() as any;
const hostOf=(x:Scenario)=>x.local.production.getPrimaryFactory(FactoryType.InfantryType) as any;
const rnode=(n:any)=>n?{point:[n.tile.rx,n.tile.ry],keys:Object.keys(n).sort(),onBridgeUndefined:n.onBridge===undefined}:null;
const exactRead=(x:Scenario)=>{
 const a=actorOf(x),t=taskOf(x),m=a?.moveTrait as any,h=hostOf(x),f=h.factoryTrait;
 return {base:x.read(),sameOwner:a?a.owner===x.local:false,host:{id:h.id,status:f.status,member:f.deliveringUnit?.id??null,delivery:f.deliveryRally?{point:[f.deliveryRally.rallyPoint.rx,f.deliveryRally.rallyPoint.ry],node:rnode(f.deliveryRally.rallyNode)}:null,retry:f.exitRetryTicks},
   built:x.local.getUnitsBuilt(ObjectType.Infantry),task:t?{state:t.getDeterministicState(),rally:rnode(t.rallyPoint),
     nodeInPath:t.path?.indexOf(t.rallyPoint)??-1,nodeInLines:t.targetLinesConfig?.pathNodes.indexOf(t.rallyPoint)??-1,
     nodeIsWaypoint:t.rallyPoint===m.currentWaypoint,nodeIsReserved:m.reservedPathNodes?.includes(t.rallyPoint)??false,
     waypointIndex:t.path?.indexOf(m.currentWaypoint)??-1,reservedIndices:m.reservedPathNodes?.map((n:any)=>t.path?.indexOf(n)??-1),lineAlias:t.targetLinesConfig?.pathNodes===t.path,
     ignored:t.options?.ignoredBlockers?.map((o:any)=>o.id)??null,ignoredOwn:Object.prototype.hasOwnProperty.call(t.options??{},"ignoredBlockers"),
     pathFinderIgnored:t.options?.pathFinderIgnoredBlockers?.map((o:any)=>o.id)??null,pathFinderIgnoredOwn:Object.prototype.hasOwnProperty.call(t.options??{},"pathFinderIgnoredBlockers")}:null,move:m?.captureState()??null};
};
const stepTo=(x:Scenario,tick:number)=>{while(x.game.currentTick<tick&&!x.read().ended){const before=x.game.currentTick;x.act();x.step();if(x.game.currentTick!==before+1)throw Error("Authored turn did not advance");}};
const actualState=(x:Scenario)=>taskOf(x)?.getDeterministicState();
const makeReplay=(x:Scenario)=>{const r=new Replay();r.unserialize(x.checkpoint(true));return r;};
const actualDescriptor=(w:any,id=6)=>{
 const a=w.objects.find((o:any)=>o.id===id);
 return a.traits.flatMap((q:any)=>q.state?.tasks??[]).find((t:any)=>t.type===PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK);
};
for(const closeEnough of [0,1,2])test("actual paid released adjacent final tail cold resume and complete independent tape "+closeEnough,()=>{
 const v:BuildInfantryVariant={kind:"overwrite",closeEnough},live=startBuildInfantry(v);
 let cold:Scenario|undefined,viewer:Scenario|undefined,turns:ReplayTurnManager|undefined;
 try{
  const rows=[exactRead(live)],saved=new Map<number,{rec:Replay;world:any;ext:any}>();
  let realTask:any,originalNode:any,realActor:any;
  while(live.game.currentTick<360){live.act();live.step();const tick=live.game.currentTick;
   if(tick===155){realTask=taskOf(live);realActor=actorOf(live);originalNode=realTask.rallyPoint;
     expect(realTask.paidActor).toBe(realActor);expect(realTask.paidPrice).toBe(100);
     expect(hostOf(live).factoryTrait.deliveryRally.rallyNode).toBe(originalNode);
   }
   if(tick===162){expect(taskOf(live)).toBe(realTask);expect(hostOf(live).factoryTrait.deliveringUnit).toBe(realActor);}
   if(tick===163){expect(taskOf(live)).toBe(realTask);expect(hostOf(live).factoryTrait.deliveringUnit).toBeUndefined();}
   const r=exactRead(live);rows.push(r);
   if([194,197,200].includes(tick)){
    expect(taskOf(live)).toBe(realTask);expect(taskOf(live).rallyPoint).toBe(originalNode);
    const state=actualState(live);expect(state).toMatchObject({type:PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK,
      phase:"released-adjacent-final-tail",actor:6,host:2,price:100,ignoredBlockersAbsent:true,
      pathFinderIgnoredBlockersAbsent:true,delivery:{factory:2,member:null,status:0,retryTicks:90,deliveryRally:null},
      releaseReceipt:{version:1,factory:2,member:6,owner:0,price:100,blocker:5,tick:162,
       defaultRally:{rx:25,ry:22},rally:{rx:26,ry:23},releasedFrom:{rx:26,ry:21},firstWaypoint:{rx:26,ry:22}},
      options:{strictCloseEnough:false,closeEnoughTiles:closeEnough,ignoredBlockerIds:[],pathFinderIgnoredBlockerIds:[]},
      path:[{rx:26,ry:23}],plainMoveState:{binding:{waypointIndex:0,reservedIndices:[],sharedLinePath:true}}});
    expect(r.task).toMatchObject({nodeInPath:-1,nodeInLines:-1,nodeIsWaypoint:false,nodeIsReserved:false,waypointIndex:0,reservedIndices:[],lineAlias:true,ignored:null,ignoredOwn:true,pathFinderIgnored:null,pathFinderIgnoredOwn:false});
    expect((r.move as any).locomotorState.endPauseFrames).toBe(tick===200?0:1);
    const rec=makeReplay(live),world=captureWorldState(live.game),ext=captureExtensionState(live.game);
    expect(actualDescriptor(world)).toBeDefined();saved.set(tick,{rec,world,ext});
   }
  }
  expect(realTask.status).toBe(2);expect(live.read().actors.at(-1)).toMatchObject({id:6,tile:[26,23],idle:true,price:100});
  expect(live.read().banks[0]).toBe(100);expect(live.events.filter(e=>e.kind==="factory")).toHaveLength(2);
  for(const [tick,{rec,world,ext}] of saved){
   cold=startBuildInfantry(v,rec);let replayedNode:any,replayedActor:any,replayedHost:any;
   while(cold.game.currentTick<tick){cold.step();if(cold.game.currentTick===156){replayedActor=actorOf(cold);replayedNode=taskOf(cold).rallyPoint;replayedHost=hostOf(cold);}}
   expect(actorOf(cold)).toBe(replayedActor);expect(taskOf(cold).rallyPoint).toBe(replayedNode);expect(hostOf(cold)).toBe(replayedHost);
   same(exactRead(cold),rows[tick]);same(captureWorldState(cold.game),world);same(captureExtensionState(cold.game),ext);
   while(cold.game.currentTick<360){cold.step();same(exactRead(cold),rows[cold.game.currentTick]);}
   same(captureWorldState(cold.game),captureWorldState(live.game));same(captureExtensionState(cold.game),captureExtensionState(live.game));cold.dispose();cold=undefined;
   // The actual viewer checkpoint restore follows its own turn manager.
   viewer=startBuildInfantry(v,undefined,true);
   const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.game,undefined);turns=new ReplayTurnManager(viewer.game,rec,f);turns.init();
   for(let i=1;i<=tick;i++){turns.doGameTurn(0);same(exactRead(viewer),rows[i]);}
   turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);same(exactRead(viewer),rows[tick]);same(captureWorldState(viewer.game),world);
   turns.dispose();turns=undefined;viewer.dispose();viewer=undefined;
  }
  const tape=new Replay();Object.assign(tape,{gameOpts:live.replay.gameOpts,name:live.replay.name,actionRecords:[...live.replay.actionRecords],eventRecords:[...live.replay.eventRecords],hashCheckpoints:[...live.replay.hashCheckpoints]});tape.finish(live.game.currentTick);
  const copy=new Replay();copy.unserialize(tape.serialize());viewer=startBuildInfantry(v,undefined,true);
  const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.game,undefined);turns=new ReplayTurnManager(viewer.game,copy,f);turns.init();
  same(exactRead(viewer),rows[0]);for(let i=1;i<rows.length;i++){turns.doGameTurn(0);same(exactRead(viewer),rows[i]);}
  turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);same(viewer.events,live.events);
 }finally{turns?.dispose();viewer?.dispose();cold?.dispose();live.dispose();}
});
test("in-flight genuine earlier adjacent frontiers remain unsupported; first default exit stays on its original codec",()=>{
 const v:BuildInfantryVariant={kind:"overwrite"},live=startBuildInfantry(v);
 try{
  stepTo(live,75);const first=live.refs.find(a=>a.name==="RANGER"),types=new Set<string>();
  while(live.game.currentTick<110){const type=first?.unitOrderTrait.getCurrentTask()?.getDeterministicState().type;if(type)types.add(type);live.act();live.step();}
  expect(types.has(PAID_INFANTRY_EXIT_TASK)).toBe(true);expect(types.has(PAID_INFANTRY_TAIL_EXIT_TASK)).toBe(true);expect(types.has(PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK)).toBe(false);
  for(const tick of [155,162,163,182,193]){stepTo(live,tick);expect(actualState(live)?.type).toBe("unclassified-move-subclass");const rec=makeReplay(live);let cold:Scenario|undefined;
   try{expect(()=>{cold=startBuildInfantry(v,rec);while(cold.game.currentTick<tick)cold.step();}).toThrow(/unclassified-move-subclass/);}
   finally{cold?.dispose();}
  }
 }finally{live.dispose();}
});
for(const v of [{profile:"legacy"},{profile:"ra2"},{profile:"mod"},{profile:"mo"},{profile:"npatch"},{profile:"phobos"},{closeEnough:3}] as BuildInfantryVariant[])
 test("held actual unselected profile or unproved CloseEnough "+JSON.stringify(v),()=>{
  const x=startBuildInfantry({kind:"overwrite",...v});try{stepTo(x,197);expect(actualState(x)?.type).toBe("unclassified-move-subclass");expect(x.events.filter(e=>e.kind==="factory")).toHaveLength(2);const rec=makeReplay(x);let cold:Scenario|undefined;
    try{expect(()=>{cold=startBuildInfantry({kind:"overwrite",...v},rec);while(cold.game.currentTick<197)cold.step();}).toThrow(/unclassified-move-subclass/);}
    finally{cold?.dispose();}
  }finally{x.dispose();}
 });
for(const tailControl of ["retarget","stop","blocker-move","queue-next"] as const)test("real ordinary changed exit/owner occupancy or queue is not a new codec "+tailControl,()=>{
 const x=startBuildInfantry({kind:"overwrite",tailControl});try{
  stepTo(x,194);const before=actualState(x);
  if(["retarget","stop"].includes(tailControl))expect(before?.type).toBe(PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK);
  else expect(before?.type).not.toBe(PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK);
  stepTo(x,197);expect(actualState(x)?.type).not.toBe(PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK);
  stepTo(x,250);expect(x.read().actors.some(a=>a.id===6)).toBe(true);
  console.log("ADJACENT_HELD",JSON.stringify({tailControl,before:before?.type,after:exactRead(x),events:x.events,records:x.replay.actionRecords.map(a=>[a.tick,a.actionType,[...a.data]])}));
 }finally{x.dispose();}
});
test("adjacent tail strict forged world/extension/receipt and missing either envelope refuse without original mutation",()=>{
 const v:BuildInfantryVariant={kind:"overwrite"},live=startBuildInfantry(v);
 try{stepTo(live,197);const before=exactRead(live),world=captureWorldState(live.game),ext=captureExtensionState(live.game),rec=makeReplay(live);
 const cases=["receipt-owner","receipt-blocker","receipt-node","receipt-tick","target","path","path-alias","ignored-flag","blocker-body","missing-type","move-extension","production-extension","missing-world","missing-extension"];
 for(const mode of cases){
  let w=structuredClone(world) as any,e=structuredClone(ext) as any;const t=actualDescriptor(w);
  if(mode==="receipt-owner")t.releaseReceipt.owner=1;
  if(mode==="receipt-blocker")t.releaseReceipt.blocker=678;
  if(mode==="receipt-node")t.releaseReceipt.rally.rx++;
  if(mode==="receipt-tick")t.releaseReceipt.tick--;
  if(mode==="target")t.targetTile.rx++;
  if(mode==="path")t.path[0].rx++;
  if(mode==="path-alias")t.plainMoveState.binding.reservedIndices=[0];
  if(mode==="ignored-flag")t.ignoredBlockersAbsent=false;
  if(mode==="blocker-body")w.objects.find((o:any)=>o.id===5).position.rx++;
  if(mode==="missing-type")t.type="unclassified-move-subclass";
  if(mode==="move-extension")e.moveStates.find((r:any)=>r.objectId===6).state.currentWaypoint.rx++;
  if(mode==="production-extension")e.players.find((r:any)=>r.playerListIndex===0).productionState.queues.find((q:any)=>q.type===2).status=99;
  if(mode==="missing-world")w=undefined;
  if(mode==="missing-extension")e=undefined;
  const re= /paid infantry|adjacent tail|unclassified-move-subclass/i;
  if(w && !["move-extension","production-extension","missing-extension"].includes(mode)){
   expect(()=>restoreWorldState(live.game,w,{strict:true})).toThrow(re);same(exactRead(live),before);same(captureWorldState(live.game),world);
  }
  if(["move-extension","production-extension"].includes(mode)){expect(()=>restoreExtensionState(live.game,e,{strict:true})).toThrow(re);same(exactRead(live),before);same(captureExtensionState(live.game),ext);}
  const bad=Object.assign(new Replay(),rec,{worldState:w,extensionState:e});
  let cold:Scenario|undefined,viewer:Scenario|undefined,turns:ReplayTurnManager|undefined;
  try{
   expect(()=>{cold=startBuildInfantry(v,bad);while(cold.game.currentTick<197)cold.step();}).toThrow(re);
   viewer=startBuildInfantry(v,undefined,true);const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.game,undefined);turns=new ReplayTurnManager(viewer.game,bad,f);turns.init();
   for(let i=0;i<197;i++)turns.doGameTurn(0);
   const replayed=exactRead(viewer);expect(()=>turns!.doGameTurn(0)).toThrow(re);same(exactRead(viewer),replayed);
  }finally{turns?.dispose();viewer?.dispose();cold?.dispose();}
 }
 }finally{live.dispose();}
});
