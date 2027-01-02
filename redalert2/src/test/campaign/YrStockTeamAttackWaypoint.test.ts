import {expect,test} from "bun:test";
import {observeAttackWaypoint,startAttackWaypoint,type AttackVariant} from "@/test/helpers/YrStockTeamAttackWaypointScenario";
import {ActionType} from "@/game/action/ActionType";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {hasOfferedUnsupportedStockCampaignTeamSnapshot} from "@/game/state/StockCampaignPaidAiDemandPreflight";
function sameRows(a:unknown,b:unknown){expect(JSON.stringify(a)).toBe(JSON.stringify(b));}
const hits=(r:ReturnType<typeof observeAttackWaypoint>)=>r.events.filter(e=>e.kind==="hit");
const deaths=(r:ReturnType<typeof observeAttackWaypoint>)=>r.events.filter(e=>e.kind==="destroy");
test("native waypoint building attack is the real single actor task, recorded kill, settled flag and scripted victory",()=>{
 const r=observeAttackWaypoint(),end=r.rows.at(-1)!;
 expect(r.rows[17].team.scripts?.[0]).toMatchObject({team:"ATTACKTEAM",pc:0,lastOrderTick:16,members:[5],attackWaypoint:{actor:5,actorOwner:0,target:1,targetOwner:1,weapon:"WaypointProbe",destroyedTick:null}});
 expect(r.rows[17].actors[0].tasks).toEqual(["AttackTask"]);
 expect(hits(r).map(h=>[h.tick,h.id,h.actor,h.weapon,h.damage,h.hp])).toEqual([[96,1,5,"WaypointProbe",30,60],[114,1,5,"WaypointProbe",30,30],[132,1,5,"WaypointProbe",30,0]]);
 expect(deaths(r)).toEqual([{kind:"destroy",tick:132,id:1,actor:5,incidental:false}]);
 expect(r.rows.slice(0,-2).every(row=>!row.flag&&!row.ended)).toBe(true);
 expect(end).toMatchObject({tick:135,bank:10,team:{version:1,teams:[]},actors:[{id:5,hp:100,idle:true,tasks:[]}],target:{id:1,hp:0,destroyed:true,disposed:true,world:false},flag:true,loss:true,result:{victory:true,scripted:true,next:"ridge.map"}});
 expect(end.decoy).toEqual(r.initial.decoy);expect(r.records).toEqual([]);
 console.log("AUTONOMOUS_ATTACK",JSON.stringify({first:r.rows[17],hits:hits(r),deaths:deaths(r),final:end}));
});
test("a genuine human paid RANGER exits ordinary factory, recruits via authored trigger and wins with real damage",()=>{
 const r=observeAttackWaypoint({kind:"paid"}),end=r.rows.at(-1)!;
 const births=r.events.filter(e=>e.kind==="paidBirth");
 expect(births).toHaveLength(1);expect(births[0]).toMatchObject({id:6,paid:true,price:100,hp:100});
 expect(r.initial.bank).toBe(300);expect(end.bank).toBe(200);
 expect(r.rows.some(x=>x.actors[0]?.tasks.includes("ExitFactoryTask"))).toBe(true);
 expect(r.rows[96].team.scripts?.[0]?.members).toEqual([6]);
 expect(hits(r).map(h=>[h.tick,h.actor,h.hp])).toEqual([[97,6,60],[115,6,30],[133,6,0]]);
 expect(end).toMatchObject({tick:136,actors:[{id:6,hp:100,idle:true,purchase:100}],flag:true,loss:true,result:{victory:true}});
 expect(r.records.map(a=>[a.tick,a.type])).toEqual([[20,ActionType.UpdateQueue],[95,ActionType.CampaignSelection]]);
 console.log("PAID_ATTACK",JSON.stringify({births,first:r.rows[96],hits:hits(r),final:end,records:r.records}));
});
for(const kind of ["manual","manual-objective"] as const)test("ordinary manually ordered attack remains independent "+kind,()=>{
 const r=observeAttackWaypoint({kind,noMarker:true}),end=r.rows.at(-1)!;
 expect(hits(r).map(h=>[h.tick,h.damage,h.hp])).toEqual([[109,30,60],[127,30,30],[145,30,0]]);
 expect(deaths(r)).toEqual([{kind:"destroy",tick:145,id:1,actor:5,incidental:false}]);
 expect(end.target.destroyed).toBe(true);expect(end.loss).toBe(true);expect(end.flag).toBe(false);
 expect(end.decoy).toEqual(r.initial.decoy);expect(end.result?.victory??false).toBe(kind==="manual-objective");
 expect(r.records.filter(a=>a.type===ActionType.OrderUnits)).toHaveLength(1);
});
// ScriptType59 now has its separate actual building/null continuation qualification.
for(const v of [{kind:"bad-waypoint"},{kind:"unknown-tail"},{kind:"empty"},{kind:"friendly"},{kind:"unarmed"},{kind:"multi"},{kind:"reinforcement"},{kind:"no-flag"},{kind:"finite"},{kind:"nonbuilding"},{kind:"sparse"},{profile:"legacy"},{profile:"ra2"},{profile:"mod"},{profile:"mo"},{profile:"phobos"},{profile:"npatch"},{noMarker:true}] as AttackVariant[])
test("unsupported program, actor, target or compatibility held "+JSON.stringify(v),()=>{
 const r=observeAttackWaypoint(v),end=r.rows.at(-1)!;
 expect(r.rows.every(x=>!x.team.scripts&&!x.flag&&!x.ended&&!x.loss)).toBe(true);
 expect(end.target).toEqual(r.initial.target);expect(end.decoy).toEqual(r.initial.decoy);
 expect(hits(r)).toEqual([]);expect(deaths(r)).toEqual([]);expect(r.records).toEqual([]);
 expect(end.actors.length).toBe(v.kind==="multi"?2:1);expect(end.actors.every(a=>a.hp===100&&a.idle)).toBe(true);
});
test("authored waypoint with two actual ground objects never chooses an arbitrary target",()=>{
 const x=startAttackWaypoint({kind:"ambiguous"});try{
    expect(x.game.map.getGroundObjectsOnTile(x.target.tile).map(o=>[o.id,o.name])).toEqual([[1,"DEPOT"],[6,"ALLY"]]);
    x.step(320);const end=x.read();
    expect(end.target.hp).toBe(90);expect(end.flag).toBe(false);expect(end.loss).toBe(false);
    expect(end.team.scripts).toBeUndefined();expect(x.events).toEqual([]);
 }finally{x.dispose();}
});
test("missing ordinary member retains prior actual legacy Action4 recruitment without fabricated team demand",()=>{
 const r=observeAttackWaypoint({kind:"missing"}),end=r.rows.at(-1)!;
 expect(end.actors).toEqual([]);expect(end.team).toEqual({version:1,teams:[{id:"ATTACKTEAM",memberIds:[3,4]}]});
 expect(end.hash).toBe(669477209);expect(end.target.hp).toBe(90);expect(end.flag).toBe(false);
 expect(r.rows.every(row=>!row.team.scripts&&!row.team.pendingPaidAiDemand&&!row.ended)).toBe(true);expect(r.records).toEqual([]);
});
for(const kind of ["actor-loss","target-loss","actor-transfer","target-transfer","stop","retarget","foreign-kill"] as const)test("actual interruption or wrong kill never finishes objective "+kind,()=>{
 const r=observeAttackWaypoint({kind}),end=r.rows.at(-1)!;
 expect(r.rows[17].actors[0].tasks).toEqual(["AttackTask"]);
 expect(end.team.scripts).toBeUndefined();expect(end.flag).toBe(false);expect(end.ended).toBe(false);
 if(kind==="actor-loss"){expect(end.actors).toEqual([]);expect(deaths(r)).toEqual([{kind:"destroy",tick:60,id:5,actor:null,incidental:false}]);}
 if(kind==="target-loss")expect(deaths(r)).toEqual([{kind:"destroy",tick:60,id:1,actor:null,incidental:false}]);
 if(kind==="actor-transfer")expect(end.actors[0].owner).toBe("Guard");
 if(kind==="target-transfer")expect(end.target.owner).toBe("Commander");
 if(kind==="stop")expect(end.target.hp).toBe(90);
 if(kind==="retarget"){expect(end.target.hp).toBe(90);expect(end.decoy.destroyed).toBe(true);expect(deaths(r)[0].id).toBe(2);}
 if(kind==="foreign-kill"){expect(end.target.destroyed).toBe(true);expect(end.loss).toBe(true);expect(deaths(r)).toEqual([{kind:"destroy",tick:30,id:1,actor:6,incidental:false}]);}
});
test("active attack and forged or omitted identity refuse before snapshot mutation; pre-attack checkpoint resumes",()=>{
 const live=startAttackWaypoint();let cold:ReturnType<typeof startAttackWaypoint>|undefined;
 try{
  const initial=live.read(),before=captureWorldState(live.game),rec=new Replay();rec.unserialize(live.checkpoint(true));
  live.step(17);const active=live.read();
  expect(active.team.scripts?.[0]?.attackWaypoint).toBeDefined();
  expect(()=>captureWorldState(live.game)).toThrow(/active stock team waypoint attack/i);
  expect(()=>restoreWorldState(live.game,before,{strict:true})).toThrow(/active stock team waypoint attack/i);
  sameRows(live.read(),active);
  const forged=structuredClone(before);(forged.teamState as any).scripts=active.team.scripts;
  expect(hasOfferedUnsupportedStockCampaignTeamSnapshot(forged)).toBe(true);
  const mismarked=structuredClone(forged);(mismarked.teamState as any).scripts[0].steps=[{action:3,argument:2},{action:39,argument:8}];
  expect(hasOfferedUnsupportedStockCampaignTeamSnapshot(mismarked)).toBe(true);
  expect(()=>restoreWorldState(live.game,forged,{strict:true})).toThrow(/active stock team waypoint attack/i);
  expect(()=>startAttackWaypoint({},Object.assign(new Replay(),rec,{worldState:forged}))).toThrow(/active stock team waypoint attack/i);
  sameRows(live.read(),active);
  cold=startAttackWaypoint({},rec);sameRows(cold.read(),initial);for(let i=0;i<20&&cold.game.currentTick<17;i++)cold.step();sameRows(cold.read(),active);
  while(!live.read().ended){live.step();cold.step();sameRows(cold.read(),live.read());}
  expect(live.read().result?.victory).toBe(true);
 }finally{cold?.dispose();live.dispose();}
});
for(const variant of [{},{kind:"paid"}] as AttackVariant[])test("full actual replay reproduces exact canonical rows "+JSON.stringify(variant),()=>{
 const live=startAttackWaypoint(variant);let viewer:ReturnType<typeof startAttackWaypoint>|undefined,turns:ReplayTurnManager|undefined;
 try{
  const rows=[live.read()];while(!live.read().ended&&live.game.currentTick<320){live.act(variant.kind);live.step();rows.push(live.read());}
  const tape=new Replay();Object.assign(tape,{gameOpts:live.replay.gameOpts,name:live.replay.name,actionRecords:[...live.replay.actionRecords],eventRecords:[...live.replay.eventRecords],hashCheckpoints:[...live.replay.hashCheckpoints]});tape.finish(live.game.currentTick);
  const copy=new Replay();copy.unserialize(tape.serialize());
  viewer=startAttackWaypoint(variant,undefined,true);const factory=new ActionFactory();new ActionFactoryReg().register(factory,viewer.game,undefined);turns=new ReplayTurnManager(viewer.game,copy,factory);turns.init();
  sameRows(viewer.read(),rows[0]);for(let i=1;i<rows.length;i++){turns.doGameTurn(0);sameRows(viewer.read(),rows[i]);}
  turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);sameRows(viewer.events,live.events);
  expect(viewer.read().result?.victory).toBe(true);
 }finally{turns?.dispose();viewer?.dispose();live.dispose();}
});
