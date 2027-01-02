import {test,expect} from "bun:test";
import {observeBunker,startBunker,type BunkerVariant} from "../helpers/YrStockTeamBattleBunkerScenario";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {hasOfferedUnsupportedStockCampaignTeamSnapshot} from "@/game/state/StockCampaignPaidAiDemandPreflight";
const same=(a:unknown,b:unknown)=>expect(JSON.stringify(a)).toBe(JSON.stringify(b));
const digest=(r:ReturnType<typeof observeBunker>)=>({initial:r.rows[0],firstTask:r.rows.find(x=>x.actor?.tasks.length),final:r.rows.at(-1),events:r.events,records:r.records});
for(const kind of ["normal","armed"] as const)test("native ordinary bunker script actual same actor entry, real dynamic weapon, genuine tagged mission "+kind,()=>{
 const r=observeBunker({kind}),d=digest(r),end=d.final!;
 console.log("BUNKER_AUTONOMOUS",JSON.stringify({kind,...d}));
 expect(d.initial.host?.occupants).toEqual([]);expect(d.initial.host?.hp).toBe(400);expect(d.initial.actor?.hp).toBe(100);
 expect(d.initial.actor?.primary).toBe(kind==="armed"?"WalkingProbe":null);
 expect(d.firstTask?.tick).toBe(17);expect(d.firstTask?.team.scripts?.[0]).toMatchObject({team:"BUNKERTEAM",pc:0,lastOrderTick:16,members:[5],battleBunker:{actor:5,owner:0,host:2,issueTick:16}});
 expect(d.firstTask?.actor?.tasks).toEqual(["GarrisonBuildingTask"]);
 expect(r.rows.some(a=>a.cell?.length===2&&a.actor?.tile[0]===23&&a.team.scripts?.[0].battleBunker)).toBe(true);
 expect(d.events).toEqual([{kind:"entry",tick:134,host:2,actor:5},{kind:"unspawn",tick:134,id:5}]);
 expect(end).toMatchObject({tick:135,bank:10,team:{version:1,teams:[]},host:{id:2,owner:"Commander",hp:400,occupants:[5],capacity:2,temporary:false,weapon:{id:5,name:"UrbanProbe"},primary:"UrbanProbe"},actor:{id:5,owner:"Commander",hp:100,world:false,owned:true,destroyed:false,limbo:true,idle:true,tasks:[]},flag:true,result:{victory:true,scripted:true,next:"ridge.map"}});
 expect(end.actor?.primary).toBe(kind==="armed"?"WalkingProbe":null);expect(d.records).toEqual([]);
});
for(const kind of ["manual","armed-manual"] as const)test("independent actual ordinary manual route unchanged "+kind,()=>{
 const r=observeBunker({kind,noMarker:true}),d=digest(r),end=d.final!;
 expect(d.firstTask?.tick).toBe(31);expect(d.events).toEqual([{kind:"entry",tick:147,host:2,actor:5},{kind:"unspawn",tick:147,id:5}]);
 expect(end).toMatchObject({tick:148,bank:10,host:{id:2,owner:"Commander",hp:400,occupants:[5],capacity:2,temporary:false,weapon:{id:5,name:"UrbanProbe"},primary:"UrbanProbe"},actor:{id:5,hp:100,world:false,owned:true,idle:true,tasks:[],limbo:true},flag:true,result:{victory:true}});
 expect(d.records).toHaveLength(2);expect(r.rows.every(row=>!row.team.scripts&&!row.team.detachedBattleBunker)).toBe(true);
});
const holds=[{kind:"no-target"},{kind:"tech-level"},{kind:"hostile"},{kind:"two-owned"},{kind:"nonoccupier"},{kind:"unknown-tail"},{kind:"wrong-arg"},{kind:"noncanonical"},{kind:"missing"},{kind:"reinforcement"},{kind:"sparse"},{kind:"red"},{kind:"ambiguous"},{kind:"allied"},{kind:"neutral"},{kind:"two-actors"},{kind:"secondary"},{profile:"ra2"},{profile:"mod"},{profile:"mo"},{profile:"npatch"},{profile:"phobos"},{profile:"legacy"},{noMarker:true}] as BunkerVariant[];
for(const v of holds)test("unsupported exact native roster/actor/occupation/program/profile held "+JSON.stringify(v),()=>{
 const r=observeBunker(v,160),d=digest(r);expect(d.final?.flag).toBe(false);expect(d.final?.ended).toBe(false);expect(d.events).toEqual([]);
 expect(r.rows.every(row=>!row.team.scripts&&!row.team.detachedBattleBunker)).toBe(true);expect(d.final?.host).toEqual(d.initial.host);
 if(v.kind==="reinforcement")expect(d.final?.actor).toMatchObject({name:"SENTRY",world:true,owned:true,hp:100,limbo:false});
});
for(const kind of ["actor-loss","actor-transfer","host-loss","host-transfer","roster-capture","cancel","stop","retarget"] as const)test("actual interruption cannot enter original host or award objective "+kind,()=>{
 const r=observeBunker({kind},260),end=r.rows.at(-1)!;
 expect(r.rows[17].team.scripts?.[0]?.battleBunker).toBeDefined();expect(end.flag).toBe(false);expect(end.ended).toBe(false);
 expect(end.team).toEqual({version:1,teams:[]});expect(end.host?.occupants).toEqual([]);expect(end.bank).toBe(10);
 expect(r.events.filter(e=>e.kind==="entry"&&e.host===r.rows[0].host?.id)).toEqual([]);
 if(kind!=="actor-loss")expect(r.rows.some(row=>row.team.detachedBattleBunker?.length===1)).toBe(true);
 if(kind==="actor-loss")expect(r.events[0]).toMatchObject({kind:"destroy",tick:60,id:5});
 if(kind==="host-loss")expect(r.events[0]).toMatchObject({kind:"destroy",tick:60,id:2});
 if(kind==="actor-transfer")expect(end.actor?.owner).toBe("Guard");
 if(kind==="host-transfer")expect(end.host?.owner).toBe("Guard");
 if(kind==="roster-capture")expect(r.events[0]).toMatchObject({kind:"owner",tick:60,id:3,from:"Guard",to:"Commander"});
 if(kind==="retarget"){expect(end.alternate?.occupants).toEqual([6]);expect(r.events).toEqual([{kind:"entry",tick:187,host:3,actor:6},{kind:"unspawn",tick:187,id:6}]);}
});
test("competing ordinary same-team request never duplicates entrant or effect",()=>{
 const r=observeBunker({kind:"compete"}),end=r.rows.at(-1)!;
 expect(r.rows.every(row=>(row.team.scripts?.length??0)<=1&&row.team.teams.every(t=>!t.memberIds.includes(5)))).toBe(true);
 expect(r.events).toEqual([{kind:"entry",tick:134,host:2,actor:5},{kind:"unspawn",tick:134,id:5}]);expect(end.host?.occupants).toEqual([5]);expect(end.result?.victory).toBe(true);
});
for(const kind of ["occupied","full","obstruct"] as const)test("genuine other ordinary occupant obstructs bound admission/approach, no arbitrary extra entrant "+kind,()=>{
 const r=observeBunker({kind}),end=r.rows.at(-1)!;expect(end.actor).toMatchObject({world:true,owned:true,limbo:false,hp:100});
 expect(end.host?.occupants).toEqual([6]);expect(end.host?.weapon).toEqual({id:6,name:"UrbanProbe"});
 expect(r.events.filter(e=>e.kind==="entry")).toEqual([{kind:"entry",tick:kind==="obstruct"?80:25,host:2,actor:6}]);
 if(kind==="obstruct"){expect(r.rows[17].team.scripts?.[0]?.battleBunker).toBeDefined();expect(r.rows.some(a=>a.team.detachedBattleBunker?.length)).toBe(true);expect(end.result?.victory).toBe(true);}
 else{expect(r.rows.every(a=>!a.team.scripts&&!a.team.detachedBattleBunker)).toBe(true);expect(end.flag).toBe(false);expect(end.host?.capacity).toBe(kind==="full"?0:2);}
});
test("actual paid armed actor delivered and settles before Action4 then real host entry",()=>{
 const r=observeBunker({kind:"paid"}),end=r.rows.at(-1)!;
 expect(r.rows[0].actor).toBeNull();expect(r.rows[0].bank).toBe(300);
 expect(r.events).toEqual([{kind:"paidBirth",tick:74,id:6,paid:true,price:100,hp:100},{kind:"entry",tick:117,host:2,actor:6},{kind:"unspawn",tick:117,id:6}]);
 expect(r.rows.find(row=>row.team.scripts)?.team.scripts?.[0].members).toEqual([6]);expect(end).toMatchObject({tick:118,bank:200,host:{occupants:[6],capacity:2,primary:"UrbanProbe",weapon:{id:6,name:"UrbanProbe"}},actor:{id:6,primary:"WalkingProbe",hp:100,owned:true,world:false,limbo:true},result:{victory:true}});expect(r.records).toHaveLength(2);
});
test("actual settled ordinary occupied bunker and dynamic weapon existing strict state codec",()=>{
 const live=startBunker({kind:"settled"});let cold:ReturnType<typeof startBunker>|undefined;
 try{
  live.step(150);const before=live.read();expect(before.host?.occupants).toEqual([5]);expect(before.host?.primary).toBe("UrbanProbe");
  expect(before.actor).toMatchObject({world:false,owned:true,limbo:true,idle:true,tasks:[],hp:100});expect(before.flag).toBe(true);expect(before.ended).toBe(false);
  expect(before.team).toEqual({version:1,teams:[]});
  const world=captureWorldState(live.game),rec=new Replay();rec.unserialize(live.checkpoint(true));
  console.log("BUNKER_SETTLED_STATE",JSON.stringify({before,worldObjects:(world as any).objects?.filter((o:any)=>o.id===2||o.id===5),teamState:world.teamState}));
  cold=startBunker({kind:"settled"},rec);for(let i=0;i<155&&cold.game.currentTick<150;i++)cold.step();
  same(cold.read(),before);
  while(!live.read().ended){live.act();cold.act();live.step();cold.step();same(cold.read(),live.read());}
  expect(live.read().result?.victory).toBe(true);
 }finally{cold?.dispose();live.dispose();}
});
test("real active/detached actual bunker task save and forged offered state refuse before mutation",()=>{
 const live=startBunker({kind:"cancel"});let cold:ReturnType<typeof startBunker>|undefined;
 try{
  const initial=live.read(),before=captureWorldState(live.game),rec=new Replay();rec.unserialize(live.checkpoint(true));
  live.step(17);const active=live.read();expect(active.team.scripts?.[0]?.battleBunker).toBeDefined();
  expect(()=>captureWorldState(live.game)).toThrow(/active stock team battle bunker/i);
  expect(()=>restoreWorldState(live.game,before,{strict:true})).toThrow(/active stock team battle bunker/i);same(live.read(),active);
  for(const variant of ["active","missing","mislabel","detached"]){
    const forged=structuredClone(before);const ts=forged.teamState as any;
    if(variant==="detached")ts.detachedBattleBunker=[{...active.team.scripts![0].battleBunker,team:"BUNKERTEAM",instance:0,detachedTick:20}];
    else{ts.scripts=structuredClone(active.team.scripts);if(variant==="missing")delete ts.scripts[0].battleBunker;if(variant==="mislabel")ts.scripts[0].steps=[{action:3,argument:2}];}
    expect(hasOfferedUnsupportedStockCampaignTeamSnapshot(forged)).toBe(true);
    expect(()=>startBunker({kind:"cancel"},Object.assign(new Replay(),rec,{worldState:forged}))).toThrow(/active stock team battle bunker/i);
  }
  cold=startBunker({kind:"cancel"},rec);same(cold.read(),initial);
  for(let i=0;i<20&&cold.game.currentTick<17;i++)cold.step();same(cold.read(),active);
  while(live.game.currentTick<160){live.step();cold.step();same(live.read(),cold.read());if(live.read().team.detachedBattleBunker)expect(()=>captureWorldState(live.game)).toThrow(/active stock team battle bunker/i);}
  expect(live.read().team.detachedBattleBunker).toBeUndefined();expect(()=>captureWorldState(live.game)).not.toThrow();
 }finally{cold?.dispose();live.dispose();}
});
test("actual same trigger cancellation and competing new team cannot adopt still-live detached entrant",()=>{
 const r=observeBunker({kind:"cancel-compete"},320);
 const overlap=r.rows.filter(row=>row.team.detachedBattleBunker?.length&&(row.team.scripts?.some(s=>s.team==="OTHERTEAM"&&s.members.includes(row.actor!.id))||row.team.teams.some(s=>s.id==="OTHERTEAM"&&s.memberIds.includes(row.actor!.id))));
 console.log("DETACHED_RECRUIT_GREEN",JSON.stringify({first:overlap[0],end:r.rows.at(-1),events:r.events,records:r.records,overlap:overlap.map(row=>row.tick)}));
 expect(overlap).toEqual([]);expect(r.rows.at(-1)?.otherFlag).toBe(false);
});
test("actual later competing team accepted only after exact original task settled",()=>{
 const r=observeBunker({kind:"cancel-compete-later"},320);
 const detached=r.rows.filter(row=>row.team.detachedBattleBunker?.length),other=r.rows.find(row=>row.team.scripts?.some(s=>s.team==="OTHERTEAM"));
 console.log("DETACHED_RECRUIT_LATER",JSON.stringify({first:detached[0],last:detached.at(-1),other,end:r.rows.at(-1),events:r.events}));
 expect(detached.length).toBeGreaterThan(0);expect(other?.tick).toBe(121);expect(detached.at(-1)!.tick).toBeLessThan(121);expect(r.rows.at(-1)?.otherFlag).toBe(true);expect(r.rows.at(-1)?.flag).toBe(false);
});
for(const variant of [{},{kind:"armed"},{kind:"paid"},{kind:"cancel"},{kind:"retarget"},{kind:"obstruct"},{kind:"cancel-compete-later"},{kind:"armed-manual",noMarker:true}] as BunkerVariant[])test("independent actual replay exact world, RNG, scalar trajectories and effects "+JSON.stringify(variant),()=>{
 const live=startBunker(variant);let viewer:ReturnType<typeof startBunker>|undefined,turns:ReplayTurnManager|undefined;
 try{
  const rows=[live.read()];while(!live.read().ended&&live.game.currentTick<260){live.act();live.step();rows.push(live.read());}
  const tape=new Replay();Object.assign(tape,{gameOpts:live.replay.gameOpts,name:live.replay.name,actionRecords:[...live.replay.actionRecords],eventRecords:[...live.replay.eventRecords],hashCheckpoints:[...live.replay.hashCheckpoints]});tape.finish(live.game.currentTick);
  const copy=new Replay();copy.unserialize(tape.serialize());viewer=startBunker(variant,undefined,true);
  const fac=new ActionFactory();new ActionFactoryReg().register(fac,viewer.game,undefined);turns=new ReplayTurnManager(viewer.game,copy,fac);turns.init();
  same(viewer.read(),rows[0]);for(let i=1;i<rows.length;i++){turns.doGameTurn(0);same(viewer.read(),rows[i]);}
  turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);same(viewer.events,live.events);
 }finally{turns?.dispose();viewer?.dispose();live.dispose();}
});
