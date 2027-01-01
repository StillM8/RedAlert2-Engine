import {expect,test} from "bun:test";
import {observeTransportMission,startTransportMission,type TransportMission} from "@/test/helpers/StockTeamTransportScript";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
const by=(row:any,name:string)=>row.members.find((m:any)=>m.name===name);
const proof=(r:ReturnType<typeof observeTransportMission>)=>({firstLoaded:r.rows.find(x=>by(x,"VAN")?.hold.length),
 firstWait:r.rows.find(x=>x.team.scripts?.some(s=>s.steps[s.pc].action===43)),final:r.rows.at(-1),events:r.events});
test("native script 43,0 waits for actual full carrier and proceeds to real delivery/victory",()=>{
 const r=observeTransportMission("wait-full"),p=proof(r);
 console.log("TEAM_WAIT_FULL_ACTUAL",JSON.stringify(p));
 expect(p.firstLoaded).toBeDefined();expect(p.firstWait).toBeDefined();expect(p.final?.result).toEqual({victory:true,scripted:true,next:"ridge.map"});
 expect(p.events.filter((e:any)=>e.type==="enterObject")).toHaveLength(1);expect(p.events.filter((e:any)=>e.type==="leave")).toHaveLength(1);
 const host=by(p.firstLoaded,"VAN"),rider=by(p.firstLoaded,"MECHANIC");
 expect(host.hold).toEqual([rider.id]);expect(by(p.final,"VAN").id).toBe(host.id);expect(by(p.final,"MECHANIC")).toMatchObject({id:rider.id,owner:r.local,hp:rider.hp,spawned:true,limbo:false});
});
test("native script 43 waits indefinitely for one-seat-short actual loaded pair rather than move or grant objective",()=>{
 const r=observeTransportMission("wait-partial"),p=proof(r);
 console.log("TEAM_WAIT_PARTIAL_ACTUAL",JSON.stringify(p));
 expect(p.firstLoaded).toBeDefined();expect(p.firstWait).toBeDefined();
 const first=by(p.firstWait,"VAN"),held=by(p.firstWait,"MECHANIC");
 expect(held).toMatchObject({spawned:false,inWorld:false,limbo:true});
 expect(first.hold).toEqual([held.id]);
 const waiting=r.rows.filter(row=>row.tick>=p.firstWait!.tick);
 expect(waiting.length).toBeGreaterThan(200);
 expect(waiting.every(row=>!row.objective&&!row.ended&&row.team.scripts?.[0]?.steps[row.team.scripts[0].pc].action===43&&
  by(row,"VAN")?.pos.join(",")===first.pos.join(",")&&by(row,"VAN")?.hold[0]===held.id)).toBe(true);
 expect(p.events.filter((e:any)=>e.type==="leave")).toHaveLength(0);
});
test("invalid, misplaced, unmarked and alternate profile wait scripts remain refused",()=>{
 for(const [program,scope] of [["wait-arg","stock"],["wait-late","stock"],["wait-without-board","stock"],["wait-special","stock"],["wait-too-many","stock"],["wait-bad-size","stock"],["wait-full","legacy"],["wait-full","phobos"],["wait-full","npatch"],["wait-full","multiplayer"]] as const){
  const p=proof(observeTransportMission(program,scope,120));
  expect(p.firstWait).toBeUndefined();expect(p.firstLoaded).toBeUndefined();expect(p.final?.objective).toBe(false);
 }
});

function historyOnly(run:TransportMission):Replay{
 const record=new Replay();Object.assign(record,{gameOpts:run.replay.gameOpts,name:run.replay.name,
  actionRecords:[...run.replay.actionRecords],eventRecords:[...run.replay.eventRecords],hashCheckpoints:[...run.replay.hashCheckpoints]});
 record.finish(run.game.currentTick);const fresh=new Replay();fresh.unserialize(record.serialize());return fresh;
}
for(const program of ["wait-full","wait-partial"] as const)test("actual 43 wait campaign recording reproduces every row through bounded frontier: "+program,()=>{
 const live=startTransportMission(program);let viewer:TransportMission|undefined,turns:ReplayTurnManager|undefined;
 try{
  const rows=[live.read()];live.select("primary");
  while(!live.read().ended&&live.game.currentTick<250){live.step();rows.push(live.read());}
  expect(live.read().ended).toBe(program==="wait-full");const record=historyOnly(live);
  expect(record.actionRecords.map(r=>[r.tick,r.actionType])).toEqual([[0,16]]);
  viewer=startTransportMission(program,"stock",undefined,true);
  const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.game,undefined);turns=new ReplayTurnManager(viewer.game,record,f);turns.init();
  expect(viewer.read()).toEqual(rows[0]);for(let i=1;i<rows.length;i++){turns.doGameTurn(0);expect(viewer.read()).toEqual(rows[i]);}
  turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);expect(viewer.read()).toEqual(rows.at(-1));
 }finally{turns?.dispose();viewer?.dispose();live.dispose();}
});
for(const [program,tick] of [["wait-full",45],["wait-partial",60]] as const)test("settled 43 wait can resume strict cold without creating another rider or advancing a partial wait "+program,()=>{
 const live=startTransportMission(program);let cold:TransportMission|undefined;
 try{
  live.select("primary");live.step(tick);const boundary=live.read();
  expect(boundary.team.scripts?.[0]?.steps[boundary.team.scripts[0].pc].action).toBe(43);
  const record=new Replay();record.unserialize(live.checkpoint(true));
  cold=startTransportMission(program,"stock",record);cold.step(tick);
  expect(cold.read()).toEqual(boundary);expect(captureWorldState(cold.game)).toEqual(captureWorldState(live.game));
  if(program==="wait-partial"){
    const world=captureWorldState(live.game);
    const forged=structuredClone(world);(forged as any).teamState.scripts[0].pc=2;
    const omitted=structuredClone(world);delete (omitted as any).teamState.scripts;
    const restore=(state:any)=>restoreWorldState(live.game,state,{strict:true,
       unspawnObject:o=>live.game.restoreUnspawnedObject(o),spawnObject:(o,t)=>live.game.restoreSpawnedObject(o,t)});
    expect(()=>restore(forged)).toThrow(/stock team cell script/);expect(()=>restore(omitted)).toThrow(/stock team cell script/);
    expect(captureWorldState(live.game)).toEqual(world);expect(live.read()).toEqual(boundary);
  }
  expect(captureExtensionState(cold.game)).toEqual(captureExtensionState(live.game));
  while(!live.read().ended&&live.game.currentTick<250){live.step();cold.step();expect(cold.read()).toEqual(live.read());}
  expect(live.read().ended).toBe(program==="wait-full");expect(live.read().objective).toBe(program==="wait-full");
 }finally{cold?.dispose();live.dispose();}
});
test("43 program retains actual active boarding checkpoint refusal",()=>{
 const live=startTransportMission("wait-full");let cold:TransportMission|undefined;
 try{
  live.select("primary");for(let i=0;i<100&&!live.read().members.some(m=>m.load.length);i++)live.step();
  const row=live.read();expect(row.team.scripts?.[0]?.pc).toBe(0);expect(row.members.some(m=>m.tasks.includes("EnterTransportTask"))).toBe(true);
  const record=new Replay();record.unserialize(live.checkpoint(true));
  expect(()=>{cold=startTransportMission("wait-full","stock",record);cold.step(row.tick);}).toThrow(/active stock team boarding|unclassified-task/);
 }finally{cold?.dispose();live.dispose();}
});
