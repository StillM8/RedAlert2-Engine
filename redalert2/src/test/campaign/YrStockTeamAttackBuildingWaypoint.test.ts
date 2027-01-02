import {expect,test} from "bun:test";
import {observeBuildingWaypoint,startBuildingWaypoint,type BuildingWaypointVariant} from "@/test/helpers/YrStockTeamAttackBuildingWaypointScenario";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {hasOfferedUnsupportedStockCampaignTeamSnapshot} from "@/game/state/StockCampaignPaidAiDemandPreflight";
const same=(a:unknown,b:unknown)=>expect(JSON.stringify(a)).toBe(JSON.stringify(b));
type Result=ReturnType<typeof observeBuildingWaypoint>;
const hit=(r:Result)=>r.events.filter(e=>e.kind==="hit");
const actualKill=(r:Result)=>r.events.filter(e=>e.kind==="destroy"&&e.id===r.rows[0].target?.id);
test("Script59 exact sole hostile building receives the real ordinary weapon/task and true terminal",()=>{
 const r=observeBuildingWaypoint(),a=r.rows[0],end=r.rows.at(-1)!;
 expect(a.occupants).toEqual([[1,"DEPOT"]]);expect(a.air).toEqual([]);expect(r.rows[17].actors[0].tasks).toEqual(["AttackTask"]);
 expect(r.rows[17].team.scripts?.[0]).toMatchObject({steps:[{action:59,argument:2},{action:39,argument:8}],pc:0,lastOrderTick:16,members:[5],attackWaypoint:{actor:5,target:1,destroyedTick:null}});
 expect(hit(r).map(e=>[e.tick,e.actor,e.damage,e.hp])).toEqual([[96,5,30,60],[114,5,30,30],[132,5,30,0]]);
 expect(actualKill(r)).toEqual([{kind:"destroy",tick:132,id:1,actor:5,incidental:false}]);
 expect(end).toMatchObject({tick:135,flag:true,loss:true,ended:true,result:{victory:true,scripted:true,next:"ridge.map"},target:{hp:0,destroyed:true,disposed:true,world:false},team:{version:1,teams:[]}});
 expect(end.decoy).toEqual(a.decoy);expect(r.records).toEqual([]);
 console.log("SCRIPT59_BUILDING",JSON.stringify({first:r.rows[17],hits:hit(r),kill:actualKill(r),final:end}));
});
test("ordinary genuinely purchased human RANGER recruits to same Script59 building path",()=>{
 const r=observeBuildingWaypoint({kind:"paid"}),end=r.rows.at(-1)!;
 expect(r.events.filter(e=>e.kind==="paidBirth")).toEqual([{kind:"paidBirth",tick:74,id:6,paid:true,price:100}]);
 expect(r.rows[0].bank).toBe(300);expect(end.bank).toBe(200);
 expect(r.rows.some(x=>x.actors[0]?.tasks.includes("ExitFactoryTask"))).toBe(true);
 expect(r.rows[96].team.scripts?.[0]).toMatchObject({members:[6],steps:[{action:59,argument:2},{action:39,argument:8}]});
 expect(hit(r).map(e=>[e.tick,e.actor,e.damage,e.hp])).toEqual([[97,6,30,60],[115,6,30,30],[133,6,30,0]]);
 expect(end).toMatchObject({tick:136,actors:[{id:6,hp:100,idle:true,purchase:100}],flag:true,loss:true,result:{victory:true}});
 expect(r.records.map(e=>[e.tick,e.type])).toEqual([[20,10],[95,16]]);
});
for(const kind of ["empty","nonbuilding","friendly-nonbuilding"] as const)test("native building-only null resolution continues without any attack "+kind,()=>{
 const r=observeBuildingWaypoint({kind}),a=r.rows[0],skip=r.rows[17],end=r.rows.at(-1)!;
 expect(a.occupants).toEqual(kind==="empty"?[]:[[6,"ALLY"]]);expect(a.air).toEqual([]);
 const expected=kind==="empty"?null:{id:6,type:3,name:"ALLY",owner:kind==="friendly-nonbuilding"?0:1};
 expect(skip.team.scripts?.[0]).toMatchObject({steps:[{action:59,argument:2},{action:39,argument:8}],pc:1,lastOrderTick:null,members:[5],
  attackWaypointSkip:{actor:5,actorOwner:0,actorCell:[19,19],waypoint:2,cell:[24,23],occupant:expected,resolvedTick:16}});
 expect(skip.team.scripts?.[0].attackWaypoint).toBeUndefined();expect(skip.flag).toBe(false);
 expect(end).toMatchObject({tick:18,flag:true,loss:false,ended:true,result:{victory:true,scripted:true,next:"ridge.map"},team:{version:1,teams:[]}});
 expect(end.target).toEqual(a.target);expect(end.nonbuilding).toEqual(a.nonbuilding);expect(end.decoy).toEqual(a.decoy);expect(end.actors).toEqual(a.actors);
 expect(r.rows.every(x=>x.actors.every(o=>o.idle&&!o.tasks.length))).toBe(true);
 expect(r.events).toEqual([]);expect(r.records).toEqual([]);
 console.log("SCRIPT59_NULL",JSON.stringify({kind,skip,final:end}));
});
for(const kind of ["building","empty","nonbuilding"] as const)test("current Script1 control stays distinct "+kind,()=>{
 const r=observeBuildingWaypoint({kind,script:1}),end=r.rows.at(-1)!;
 if(kind==="building"){expect(end.tick).toBe(135);expect(end.result?.victory).toBe(true);expect(hit(r).map(e=>[e.damage,e.hp])).toEqual([[30,60],[30,30],[30,0]]);}
 else {expect(end.tick).toBe(320);expect(end.flag).toBe(false);expect(end.ended).toBe(false);expect(end.target).toEqual(r.rows[0].target);expect(end.nonbuilding).toEqual(r.rows[0].nonbuilding);expect(r.events).toEqual([]);}
 expect(r.rows.every(x=>!x.team.scripts?.[0]?.attackWaypointSkip)).toBe(true);
});
for(const v of [{kind:"bad-waypoint"},{kind:"ambiguous"},{kind:"friendly"},{kind:"unarmed"},{kind:"finite"},{kind:"multi"},{kind:"missing"},{kind:"reinforcement"},{kind:"sparse"},{kind:"unknown-tail"},{kind:"terrain"},{kind:"overlay"},{kind:"air"},{kind:"air-building"},{profile:"ra2"},{profile:"mod"},{profile:"mo"},{profile:"npatch"},{profile:"phobos"},{profile:"legacy"},{noMarker:true}] as BuildingWaypointVariant[])
test("held unsupported exact occupation, program/actor/profile "+JSON.stringify(v),()=>{
 const r=observeBuildingWaypoint(v,180),a=r.rows[0],end=r.rows.at(-1)!;
 expect(end.flag).toBe(false);expect(end.ended).toBe(false);expect(end.target).toEqual(a.target);expect(r.events).toEqual([]);expect(r.records).toEqual([]);
 expect(r.rows.every(x=>!x.team.scripts&&!x.team.pendingPaidAiDemand)).toBe(true);
 if(v.kind==="terrain")expect(a.occupants).toEqual([[1,"ROCKPROBE"]]);
 if(v.kind==="overlay")expect(a.occupants).toEqual([[1,"TileOverlay0"]]);
 if(v.kind==="air-building")expect(a.occupants).toEqual([[1,"DEPOT"],[6,"AIRPROBE"]]);
 if(v.kind==="missing")expect(end.team.teams).toEqual([{id:"ATTACKTEAM",memberIds:[3,4]}]);
});
for(const kind of ["air-overflight","air-building-overflight"] as const)test("genuine ordinary airborne transit blocks whole-cell resolver "+kind,()=>{
 const r=observeBuildingWaypoint({kind},180),a=r.rows[0],end=r.rows.at(-1)!;
 const entry=r.rows[57];expect(entry.air).toEqual([[6,"AIRPROBE"]]);
 expect(entry.ground).toEqual(kind==="air-overflight"?[]:[[1,"DEPOT"]]);
 expect(entry.occupants).toEqual(kind==="air-overflight"?[[6,"AIRPROBE"]]:[[1,"DEPOT"],[6,"AIRPROBE"]]);
 expect(r.records.map(e=>[e.tick,e.type])).toEqual([[1,8],[1,9],[57,16]]);
 expect(r.rows[58].air).toEqual([[6,"AIRPROBE"]]);expect(r.rows.every(x=>!x.team.scripts&&!x.flag&&!x.ended)).toBe(true);
 expect(end.target).toEqual(a.target);expect(r.events).toEqual([]);
});
for(const kind of ["move-actor","move-occupant","transfer-occupant","replace-empty"] as const)test("actual null resolution changed witness aborts flag "+kind,()=>{
 const r=observeBuildingWaypoint({kind},180),a=r.rows[0],end=r.rows.at(-1)!;
 const skip=r.rows.find(x=>x.team.scripts?.[0]?.attackWaypointSkip);
 expect(skip?.tick).toBe(kind==="move-actor"||kind==="move-occupant"?17:61);
 expect(end.flag).toBe(false);expect(end.ended).toBe(false);expect(end.target).toEqual(a.target);expect(end.team.scripts).toBeUndefined();
 expect(hit(r)).toEqual([]);
 if(kind==="move-actor"){expect(end.actors[0].tile).toEqual([21,23]);expect(r.records.map(e=>[e.tick,e.type])).toEqual([[17,8],[17,9]]);}
 if(kind==="move-occupant"){expect(end.nonbuilding?.tile).toEqual([25,24]);expect(r.records.map(e=>[e.tick,e.type])).toEqual([[17,8],[17,9]]);}
 if(kind==="transfer-occupant"){expect(end.nonbuilding?.owner).toBe("Commander");expect(r.events).toEqual([{kind:"owner",tick:60,id:6,from:"Guard",to:"Commander"}]);}
 if(kind==="replace-empty"){expect(skip?.team.scripts?.[0]?.attackWaypointSkip?.occupant).toBeNull();expect(skip?.occupants).toEqual([[6,"ALLY"]]);expect(r.events).toEqual([{kind:"spawn",tick:60,id:6,tile:[24,23]}]);}
});
for(const kind of ["actor-loss","target-loss","actor-transfer","target-transfer"] as const)test("actual building attack interruption prevents later flag "+kind,()=>{
 const r=observeBuildingWaypoint({kind},180),end=r.rows.at(-1)!;
 expect(r.rows[17].actors[0].tasks).toEqual(["AttackTask"]);expect(end.flag).toBe(false);expect(end.ended).toBe(false);expect(end.team.scripts).toBeUndefined();
 if(kind==="actor-loss")expect(end.actors).toEqual([]);
 if(kind==="target-loss"){expect(end.target?.destroyed).toBe(true);expect(actualKill(r)).toEqual([{kind:"destroy",tick:60,id:1,actor:null,incidental:false}]);}
 if(kind==="actor-transfer")expect(end.actors[0].owner).toBe("Guard");
 if(kind==="target-transfer")expect(end.target?.owner).toBe("Commander");
});
for(const kind of ["building","empty","nonbuilding"] as const)test("active Script59 including exact null decision cannot be saved or fabricated "+kind,()=>{
 const x=startBuildingWaypoint({kind});let cold:ReturnType<typeof startBuildingWaypoint>|undefined;
 try{
   const initial=x.read(),world=captureWorldState(x.game),r=new Replay();r.unserialize(x.checkpoint(true));
   x.step(17);const at=x.read();expect(at.team.scripts?.[0]).toBeDefined();
   expect(()=>captureWorldState(x.game)).toThrow(/active stock team waypoint attack/i);
   expect(()=>restoreWorldState(x.game,world,{strict:true})).toThrow(/active stock team waypoint attack/i);same(x.read(),at);
   const forged=structuredClone(world);(forged.teamState as any).scripts=at.team.scripts;
   expect(hasOfferedUnsupportedStockCampaignTeamSnapshot(forged)).toBe(true);
   const mismarked=structuredClone(forged);(mismarked.teamState as any).scripts[0].steps=[{action:3,argument:2},{action:39,argument:8}];
   expect(hasOfferedUnsupportedStockCampaignTeamSnapshot(mismarked)).toBe(true);
   expect(()=>startBuildingWaypoint({kind},Object.assign(new Replay(),r,{worldState:forged}))).toThrow(/active stock team waypoint attack/i);
   cold=startBuildingWaypoint({kind},r);same(cold.read(),initial);for(let i=0;i<20&&cold.game.currentTick<17;i++)cold.step();
   same(cold.read(),at);while(!x.read().ended){x.step();cold.step();same(x.read(),cold.read());}expect(x.read().result?.victory).toBe(true);
 }finally{cold?.dispose();x.dispose();}
});
for(const kind of ["building","paid","empty","nonbuilding","friendly-nonbuilding","move-actor","move-occupant","transfer-occupant","replace-empty","air-building-overflight","settled-empty"] as const)
test("full genuine recorded replay reproduces exact canonical state "+kind,()=>{
 const live=startBuildingWaypoint({kind});let viewer:ReturnType<typeof startBuildingWaypoint>|undefined,turns:ReplayTurnManager|undefined;
 try{
  const rows=[live.read()];while(!live.read().ended&&live.game.currentTick<180){live.act();live.step();rows.push(live.read());}
  const tape=new Replay();Object.assign(tape,{gameOpts:live.replay.gameOpts,name:live.replay.name,actionRecords:[...live.replay.actionRecords],eventRecords:[...live.replay.eventRecords],hashCheckpoints:[...live.replay.hashCheckpoints]});tape.finish(live.game.currentTick);
  const copy=new Replay();copy.unserialize(tape.serialize());viewer=startBuildingWaypoint({kind},undefined,true);
  const factory=new ActionFactory();new ActionFactoryReg().register(factory,viewer.game,undefined);turns=new ReplayTurnManager(viewer.game,copy,factory);turns.init();
  same(viewer.read(),rows[0]);for(let i=1;i<rows.length;i++){turns.doGameTurn(0);same(viewer.read(),rows[i]);}
  turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);same(viewer.events,live.events);
 }finally{turns?.dispose();viewer?.dispose();live.dispose();}
});
