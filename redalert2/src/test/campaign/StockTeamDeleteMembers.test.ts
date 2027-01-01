import {expect,test} from "bun:test";
import {startDeleteMission} from "@/test/helpers/StockTeamDeleteMembers";
test("stock courier moves to actual cell then departs through noncombat removal",()=>{
 const m=startDeleteMission();try{
 const initial=m.read();const rows=[initial];while(!m.read().ended&&m.game.currentTick<300){m.step();rows.push(m.read());}
 const final=m.read();console.log("TEAM_NATIVE_DELETE_ACTUAL",JSON.stringify({initial,arrived:rows.find(r=>r.arrived),final,events:m.events}));
 expect(initial.actors.length).toBe(1);expect(final.arrived).toBe(true);expect(final.actors[0]).toMatchObject({disposed:true,spawned:false,targetable:false,occupied:false,world:false,owned:false,destroyed:false,hp:initial.actors[0].hp});
 expect(initial.actors[0].targetable).toBe(true);expect(final.infantryOwned).toBe(initial.infantryOwned-1);expect(final.other).toEqual(initial.other);expect(final.survivor).toEqual(initial.survivor);expect(final.lost).toBe(initial.lost);expect(final.kills).toBe(initial.kills);expect(final.score).toBe(initial.score);expect(final.credits).toBe(initial.credits);
 expect(m.events).toHaveLength(1);expect(m.events[0]).toMatchObject({event:"unspawn",id:initial.actors[0].id});
 expect(final.outcome).toEqual({victory:true,scripted:true,next:"ridge.map"});
 }finally{m.dispose();}
});

import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
import type {DeleteMission} from "@/test/helpers/StockTeamDeleteMembers";
for(const [program,scope] of [["bad-arg","stock"],["tail","stock"],["bad-waypoint","stock"],["multi","stock"],["vehicle","stock"],["armed","stock"],["depart","legacy"],["depart","phobos"],["depart","npatch"],["depart","multiplayer"],["plain","stock"]] as const)test(`held ${program}/${scope} never deletes or grants objective`,()=>{
 const m=startDeleteMission(program,scope);try{const before=m.read();m.step(150);const after=m.read();expect(before.actors.length).toBeGreaterThan(0);
 expect(after.actors.every(a=>a.world&&a.owned&&!a.disposed&&!a.destroyed)).toBe(true);expect(after.outcome).toBeNull();expect(after.survivor).toEqual(before.survivor);expect(m.events).toEqual([]);
 }finally{m.dispose();}
});
function reach(m:DeleteMission,pc:number){for(let i=0;i<180;i++){m.step();const row=m.read(),run=row.team.scripts?.[0];if(run?.pc===pc&&(pc!==0||run.lastOrderTick!==null))return row;}throw Error("missing departure cursor");}
function record(m:DeleteMission){const r=new Replay();r.unserialize(m.checkpoint(true));return r;}
test("strict replay-proven settled departure cursor resumes and cannot be forged or omitted",()=>{
 const m=startDeleteMission();let cold:DeleteMission|undefined;try{
 const at=reach(m,1);expect(at.arrived).toBe(true);expect(at.actors[0].tasks).toEqual([]);expect(at.actors[0].world).toBe(true);
 const world=captureWorldState(m.game),ext=captureExtensionState(m.game);
 for(const edit of [(w:any)=>delete w.teamState.scripts,(w:any)=>w.teamState.scripts[0].pc=0,(w:any)=>w.teamState.scripts[0].steps[1].argument=1]){
  const bad=structuredClone(world);edit(bad);expect(()=>restoreWorldState(m.game,bad,{strict:true})).toThrow(/stock team cell script|Invalid campaign team script/);
  expect(captureWorldState(m.game)).toEqual(world);expect(m.read()).toEqual(at);
 }
 cold=startDeleteMission("depart","stock",record(m));cold.step(at.tick);expect(cold.read()).toEqual(at);expect(captureWorldState(cold.game)).toEqual(world);expect(captureExtensionState(cold.game)).toEqual(ext);
 while(!m.read().ended&&m.game.currentTick<300){m.step();cold.step();expect(cold.read()).toEqual(m.read());}expect(m.read().outcome?.victory).toBe(true);expect(cold.events).toEqual(m.events);
 }finally{cold?.dispose();m.dispose();}
});
test("actual in-flight departure save remains held before any deletion",()=>{
 const m=startDeleteMission();let cold:DeleteMission|undefined;try{const at=reach(m,0);expect(at.actors[0].tasks).toEqual(["MoveTask"]);const r=record(m);
 expect(()=>{cold=startDeleteMission("depart","stock",r);cold.step(at.tick);}).toThrow(/active stock team departure/);expect(m.read()).toEqual(at);
 }finally{cold?.dispose();m.dispose();}
});
test("actual interrupted local move never authorizes deleting a still-live courier",()=>{
 const m=startDeleteMission();try{reach(m,0);m.actions.orderUnits([m.actors[0].id],OrderType.Stop);m.step(150);
 expect(m.read().outcome).toBeNull();expect(m.read().actors[0]).toMatchObject({world:true,owned:true,disposed:false,destroyed:false});expect(m.events).toEqual([]);expect(m.read().team.scripts).toBeUndefined();
 }finally{m.dispose();}
});
test("recorded real departure and terminal mission reproduce every tick in observer playback",()=>{
 const m=startDeleteMission();let v:DeleteMission|undefined,t:ReplayTurnManager|undefined;try{
 const rows=[m.read()];while(!m.read().ended&&m.game.currentTick<300){m.step();rows.push(m.read());}const terminal=m.read();expect(terminal.ended).toBe(true);const r=new Replay();Object.assign(r,{gameOpts:m.replay.gameOpts,name:m.replay.name,actionRecords:[...m.replay.actionRecords],eventRecords:[...m.replay.eventRecords],hashCheckpoints:[...m.replay.hashCheckpoints]});r.finish(terminal.tick);
 const copy=new Replay();copy.unserialize(r.serialize());v=startDeleteMission("depart","stock",undefined,true);const f=new ActionFactory();new ActionFactoryReg().register(f,v.game,undefined);t=new ReplayTurnManager(v.game,copy,f);t.init();
 expect(v.read()).toEqual(rows[0]);for(let i=1;i<rows.length;i++){t.doGameTurn(0);expect(v.read()).toEqual(rows[i]);}t.doGameTurn(0);expect(t.isFinished()).toBe(true);expect(v.events).toEqual(m.events);expect(v.read().outcome?.victory).toBe(true);
 }finally{t?.dispose();v?.dispose();m.dispose();}
});
