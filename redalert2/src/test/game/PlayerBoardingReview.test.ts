import {expect,test} from "bun:test";
import {hiddenAreaBattle} from "../helpers/AresTunnelContainmentBattle";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
type Battle=ReturnType<typeof hiddenAreaBattle>;
function get(b:Battle) {
 const by=(name:string)=>(b.game.world.getAllObjects() as any[]).filter(o=>o.name===name);
 const rider=by("RIDER")[0],riders=by("RIDER"),carrier=by("CARRIER")[0],cargo=by("CARGO")[0];
 const start=(ids=[rider.id])=>b.actions.orderUnits(ids,OrderType.EnterTransport,carrier.id);
 const state=()=>carrier.transportTrait.captureState();
 const rows=()=>({hash:b.game.getHash(),cargo:b.cargoRead(),riders:riders.map(r=>({id:r.id,present:b.game.world.hasObjectId(r.id),spawned:r.isSpawned,dead:r.isDestroyed,tile:[r.tile.rx,r.tile.ry]}))});
 return {rider,riders,carrier,cargo,start,state,rows};
}
test("actual outside-range order enters one seat, unloads and replay catches up to mid-approach",()=>{
 const b=hiddenAreaBattle({oneSeat:true});let cold:Battle|undefined;
 try {
  const {rider,carrier,start,state,rows}=get(b);
  expect(Math.abs(rider.tile.ry-carrier.tile.ry)).toBeGreaterThan(1);
  start();b.step(8);
  expect(state().loadQueueUnitIds).toEqual([rider.id]);expect(rider.isSpawned).toBe(true);
  const r=new Replay();r.unserialize(b.snapshot());cold=hiddenAreaBattle({oneSeat:true},r);cold.step(8);
  const c=get(cold);expect(c.rows()).toEqual(rows());
  for(let i=0;i<65;i++){b.step();cold.step();expect(c.rows()).toEqual(rows());}
  expect(state().heldUnitIds).toEqual([rider.id]);expect(state().loadQueueUnitIds).toEqual([]);
  expect(b.game.world.hasObjectId(rider.id)).toBe(false);
  b.unload();expect(rider.isSpawned).toBe(true);expect(b.game.world.hasObjectId(rider.id)).toBe(true);expect(state().heldUnitIds).toEqual([]);
 }finally{cold?.dispose();b.dispose();}
},30000);
for(const variant of ["move","stop","rider-death","host-death","host-transfer","full-simultaneous"] as const)test("normal order interrupted or competing: "+variant,()=>{
 const cfg={oneSeat:true,twoRiders:variant==="full-simultaneous"};
 const b=hiddenAreaBattle(cfg);
 try{
  const {rider,riders,carrier,start,state}=get(b);start(riders.map(r=>r.id));b.step(8);
  expect(state().loadQueueUnitIds).toContain(rider.id);
  if(variant==="move")b.actions.orderUnits([carrier.id],OrderType.Move,28,23);
  if(variant==="stop")b.actions.orderUnits([rider.id],OrderType.Stop);
  if(variant==="rider-death")b.game.destroyObject(rider);
  if(variant==="host-death")b.game.destroyObject(carrier);
  if(variant==="host-transfer")b.game.changeObjectOwner(carrier,b.game.getPlayerByName("Guard")!);
  b.step(160);
  const st=state();console.log(variant,JSON.stringify({st,riders:riders.map(r=>({id:r.id,spawned:r.isSpawned,dead:r.isDestroyed})),hostOwner:carrier.owner.name,hostDead:carrier.isDestroyed,hostPresent:b.game.world.hasObjectId(carrier.id),riderIdle:rider.unitOrderTrait.isIdle()}));
  if(variant==="host-death"){expect(carrier.isDestroyed).toBe(true);expect(b.game.world.hasObjectId(carrier.id)).toBe(false);expect(rider.unitOrderTrait.isIdle()).toBe(true);}
  expect(st.loadQueueUnitIds).toEqual([]);
  expect(new Set(st.heldUnitIds).size).toBe(st.heldUnitIds.length);
  if(variant==="full-simultaneous"){
   expect(st.heldUnitIds).toHaveLength(1);
   expect(riders.filter(r=>r.isSpawned)).toHaveLength(1);
  }else expect(st.heldUnitIds).toEqual([]);
 }finally{b.dispose();}
},30000);
test("authored ring of blocking buildings, no phantom boarding",()=>{
 const b=hiddenAreaBattle({blocked:true});
 try{
  const {start,state,rider}=get(b);start();b.step(160);
  console.log("blocked path",JSON.stringify({queue:state(),spawned:rider.isSpawned,idle:rider.unitOrderTrait.isIdle()}));
  expect(state().heldUnitIds).toEqual([]);expect(rider.isSpawned).toBe(true);
 }finally{b.dispose();}
},30000);
test("full carrier refuses second later player order; unload yields only one object",()=>{
 const b=hiddenAreaBattle({oneSeat:true,twoRiders:true});
 try{
  const {start,state,riders}=get(b);start();b.step(100);expect(state().heldUnitIds).toEqual([riders[0].id]);
  start([riders[1].id]);b.step(100);expect(state().heldUnitIds).toEqual([riders[0].id]);expect(state().loadQueueUnitIds).toEqual([]);
  expect(riders[1].isSpawned).toBe(true);b.unload();
  expect(riders.every(r=>r.isSpawned&&b.game.world.hasObjectId(r.id))).toBe(true);
  expect(b.game.world.getAllObjects().filter(o=>o.id===riders[0].id)).toHaveLength(1);
  expect(state().heldUnitIds).toEqual([]);
 }finally{b.dispose();}
},30000);
test("unrelated empty holder: missing optional trait allowed by new boarding-only preflight; cross-holder reference rejected",async()=>{
 const b=hiddenAreaBattle({extraCarrier:true});
 try{
  const {start,state,rider,carrier}=get(b);start();b.step(8);
  const world=captureWorldState(b.game);const other=(b.game.world.getAllObjects() as any[]).find(o=>o.name==="CARRIER"&&o!==carrier);
  expect(other).toBeDefined();
  const saved=world.objects.find(o=>o.id===other.id)!;const key=other.transportTrait.deterministicStateKey??other.transportTrait.constructor.name;
  const entry=saved.traits.find(t=>t.key===key)!;expect(entry).toBeDefined();
  const {preflightPlayerGroundBoarding}=await import("@/game/state/PlayerGroundBoardingPreflight");
  const resolve=(id:number)=>b.game.world.getAllObjects().find(o=>o.id===id);
  const keys=(t:any)=>t.deterministicStateKey??t.stateKey??t.constructor.name;
  const invoke=(value:typeof world)=>preflightPlayerGroundBoarding(value,b.game,resolve,o=>captureWorldState(b.game).objects.find(x=>x.id===o.id)!,keys,true);
  const copy=JSON.parse(JSON.stringify(world)) as typeof world;
  copy.objects.find(o=>o.id===other.id)!.traits=copy.objects.find(o=>o.id===other.id)!.traits.filter(t=>t.key!==key);
  expect(()=>invoke(copy)).not.toThrow();
  (entry.state as any).heldUnitIds=[rider.id];const hash=b.game.getHash();
  expect(()=>invoke(world)).toThrow(/another holder/);expect(()=>b.restore(world)).toThrow();expect(b.game.getHash()).toBe(hash);
  expect(state().loadQueueUnitIds).toEqual([rider.id]);
 }finally{b.dispose();}
},30000);

test("forged replay-known path, actor position, and wrong tick rejected before change",()=>{
 const b=hiddenAreaBattle({oneSeat:true});
 try{
  const {start,rider,state}=get(b);start();b.step(8);
  const good=captureWorldState(b.game),hash=b.game.getHash();
  const stateAt=(s:typeof good)=>s.objects.find(o=>o.id===rider.id)!.traits.find(t=>(t.state as any)?.tasks?.[0]?.type==="player-ground-enter-transport")!.state as any;
  for(const [label,mutate] of [
   ["target", (s:typeof good)=>stateAt(s).tasks[0].children[0].targetTile.rx++],
   ["position",(s:typeof good)=>s.objects.find(o=>o.id===rider.id)!.position!.rx++],
   ["tick",(s:typeof good)=>s.tick++],
  ] as const){
   const bad=JSON.parse(JSON.stringify(good));mutate(bad);
   expect(()=>b.restore(bad)).toThrow(/player ground boarding/i);
   expect(b.game.getHash()).toBe(hash);
   expect(state().loadQueueUnitIds).toEqual([rider.id]);
   console.log("rejected",label);
  }
 }finally{b.dispose();}
},30000);
for(const tick of [1,2,25,46])test("replay-known stationary first rider at tick "+tick,()=>{
 const b=hiddenAreaBattle({oneSeat:true});let cold:Battle|undefined;
 try{
  const {start,rows,state,rider}=get(b);start();b.step(tick);
  const r=new Replay();r.unserialize(b.snapshot());cold=hiddenAreaBattle({oneSeat:true},r);cold.step(tick);
  expect(cold.game.getHash()).toBe(b.game.getHash());expect(cold.cargoRead()).toEqual(b.cargoRead());
  for(let i=0;i<55;i++){cold.step();b.step();expect(cold.game.getHash()).toBe(b.game.getHash());expect(cold.cargoRead()).toEqual(b.cargoRead());}
  expect(state().heldUnitIds).toEqual([rider.id]);expect(state().loadQueueUnitIds).toEqual([]);
  console.log("strict tick",tick,"continuation",b.game.currentTick,JSON.stringify(rows().cargo.ordinary));
 }finally{cold?.dispose();b.dispose();}
},30000);
import {EnterTransportTask} from "@/game/gameobject/task/EnterTransportTask";
for(const mode of ["moving host","simultaneous queue","already held","autonomous","AI owner","allied host","vehicle passenger"] as const)test("unsupported active boarding checkpoint fails closed: "+mode,()=>{
 const b=hiddenAreaBattle({twoRiders:mode==="simultaneous queue"||mode==="already held"});
 try{
  const {rider,riders,carrier,cargo,start,state}=get(b);
  let actor=rider;
  if(mode==="already held"){
   start();b.until(()=>carrier.transportTrait.units.includes(rider));
   actor=riders[1];start([actor.id]);b.step(2);
  }else if(mode==="autonomous"){actor.unitOrderTrait.addTask(new EnterTransportTask(b.game,carrier));b.step(2);}
  else if(mode==="AI owner"){b.local.isAi=true;actor.unitOrderTrait.addTask(EnterTransportTask.forPlayerOrder(b.game,carrier));b.step(2);}
  else if(mode==="allied host"){
   const other=b.game.getPlayerByName("Guard")!;b.game.changeObjectOwner(carrier,other);
   b.game.alliances.forceAlliance(b.local,other);
   expect(b.game.areFriendly(rider,carrier)).toBe(true);
   start();b.step(2);
  }else if(mode==="vehicle passenger"){actor=cargo;start([actor.id]);b.step(2);}
  else{
   start(riders.map(r=>r.id));b.step(1);
   if(mode==="moving host"){b.actions.orderUnits([carrier.id],OrderType.Move,28,23);b.step(1);}
   else b.step(1);
  }
  const task=actor.unitOrderTrait.getCurrentTask();
  expect(task).toBeInstanceOf(EnterTransportTask);
  expect(task!.getDeterministicState().type).toBe("unclassified-task");
  const hash=b.game.getHash(),saved=captureWorldState(b.game),queue=state();
  expect(()=>b.restore(saved)).toThrow(/unclassified-task|boarding|unsupported/i);
  expect(b.game.getHash()).toBe(hash);
  expect(state()).toEqual(queue);
  console.log("unsupported active checkpoint",mode,JSON.stringify(queue));
 }finally{b.dispose();}
},30000);
