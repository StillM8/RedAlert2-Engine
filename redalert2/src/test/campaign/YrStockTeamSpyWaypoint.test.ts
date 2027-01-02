import {test,expect} from "bun:test";
import {observeSpyWaypoint,startSpyWaypoint,type SpyVariant} from "../helpers/YrStockTeamSpyWaypointScenario";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {hasOfferedUnsupportedStockCampaignTeamSnapshot} from "@/game/state/StockCampaignPaidAiDemandPreflight";
const same=(a:unknown,b:unknown)=>expect(JSON.stringify(a)).toBe(JSON.stringify(b));
const digest=(r:ReturnType<typeof observeSpyWaypoint>)=>({initial:r.rows[0],firstTask:r.rows.find(x=>x.actors.some(o=>o.tasks.length)),final:r.rows.at(-1),events:r.events,records:r.records});
test("Native Script15 should complete genuine ordinary spy infiltration and cash objective",()=>{
 const r=observeSpyWaypoint(),d=digest(r);console.log("SPY_WAYPOINT_AUTONOMOUS",JSON.stringify(d));
 expect(d.firstTask?.tick).toBe(17);
 expect(d.firstTask?.team.scripts?.[0]).toMatchObject({team:"SPYTEAM",pc:0,lastOrderTick:16,members:[5],spyWaypoint:{actor:5,actorOwner:0,target:2,targetOwner:1,waypoint:2,issueTick:16}});
 expect(d.firstTask?.actors[0].tasks).toEqual(["InfiltrateBuildingTask"]);
 expect(r.rows.some(a=>a.occupants.length===2&&a.actors[0].tile[0]===23&&a.team.scripts?.[0].spyWaypoint)).toBe(true);
 expect(d.events).toEqual([{kind:"enter",tick:134,target:2,actor:5,banks:[10,200]},
 {kind:"unspawn",tick:134,actor:5,banks:[10,200]},{kind:"infiltration",tick:134,target:2,actor:5,owner:"Guard",banks:[110,100]}]);
 expect(d.final?.tick).toBe(135);expect(d.final?.team).toEqual({version:1,teams:[]});expect(d.records).toEqual([]);
 expect(d.final?.target).toEqual(d.initial.target);expect(d.final?.decoy).toEqual(d.initial.decoy);
 expect(d.final?.actors[0]).toMatchObject({spawned:false,world:false,owned:false,destroyed:false,hp:100});
 expect(d.initial.banks).toEqual([10,200]);expect(d.final?.banks).toEqual([110,100]);expect(d.final?.flag).toBe(true);expect(d.final?.result?.victory).toBe(true);
});
test("same true ordinary manual typed spy order proves legal infiltration and independent objective",()=>{
 const r=observeSpyWaypoint({kind:"manual",noMarker:true}),d=digest(r);console.log("SPY_WAYPOINT_MANUAL",JSON.stringify(d));
 expect(d.initial.banks).toEqual([10,200]);expect(d.events.filter(e=>e.kind==="infiltration")).toHaveLength(1);
 expect(d.final?.banks).toEqual([110,100]);expect(d.final?.flag).toBe(true);expect(d.final?.result?.victory).toBe(true);
 expect(d.final?.target).toEqual(d.initial.target);expect(d.final?.decoy).toEqual(d.initial.decoy);expect(d.final?.actors[0]).toMatchObject({spawned:false,world:false,owned:false,destroyed:false,hp:100});
});
for(const v of [{kind:"friendly"},{kind:"nonspyable"},{kind:"empty"},{kind:"ambiguous"},{kind:"nonbuilding"},{kind:"bad-waypoint"},{kind:"tail"},{kind:"multi"},{kind:"missing"},{kind:"nonagent"},{kind:"noninfiltrate"},{kind:"reinforcement"},{kind:"sparse"},{kind:"nonstorage"},{profile:"ra2"},{profile:"mod"},{profile:"mo"},{profile:"npatch"},{profile:"phobos"},{profile:"legacy"},{noMarker:true}] as SpyVariant[])
test("current held "+JSON.stringify(v),()=>{
 const r=observeSpyWaypoint(v,160),d=digest(r);console.log("SPY_WAYPOINT_HELD",JSON.stringify({v,...d}));
 expect(r.rows.every(row=>!row.team.scripts&&!row.team.detachedSpyWaypoint)).toBe(true);expect(d.final?.flag).toBe(false);expect(d.final?.ended).toBe(false);expect(d.final?.banks).toEqual(d.initial.banks);expect(d.events).toEqual([]);
});
for(const kind of ["actor-loss","actor-transfer","target-loss","target-transfer","target-hostile-transfer","cancel","stop","retarget"] as const)test("real interruption cannot award original spy objective: "+kind,()=>{
 const r=observeSpyWaypoint({kind},260),end=r.rows.at(-1)!;
 expect(r.rows[17].team.scripts?.[0]?.spyWaypoint).toBeDefined();
 expect(end.team).toEqual({version:1,teams:[]});expect(end.flag).toBe(false);expect(end.ended).toBe(false);
 expect(r.events.filter(e=>e.kind==="enter"||e.kind==="infiltration"&&e.target===r.rows[0].target.id)).toEqual([]);
 if(kind!=="actor-loss")expect(r.rows.some(row=>row.team.detachedSpyWaypoint?.length===1)).toBe(true);
 if(kind==="actor-loss")expect(r.events[0]).toMatchObject({kind:"destroy",tick:60,id:5});
 if(kind==="target-loss")expect(r.events[0]).toMatchObject({kind:"destroy",tick:60,id:2});
 if(kind==="actor-transfer")expect(end.actors[0].owner).toBe("Guard");
 if(kind==="target-transfer")expect(end.target.owner).toBe("Commander");
 if(kind==="target-hostile-transfer"){expect(end.target.owner).toBe("Support");expect(end.targetHostile).toBe(true);expect(end.supportBank).toBe(200);}
 if(kind==="retarget"){
   expect(end.banks).toEqual([110,100]);expect(r.events.find(e=>e.kind==="infiltration")).toMatchObject({target:3,actor:6});
 }else{expect(end.banks).toEqual([10,200]);expect(r.events.filter(e=>e.kind==="infiltration")).toEqual([]);}
});
test("competing ordinary same-team request never duplicates real assignment or effect",()=>{
 const r=observeSpyWaypoint({kind:"compete"}),end=r.rows.at(-1)!;
 expect(r.rows.every(row=>(row.team.scripts?.length??0)<=1)).toBe(true);
 expect(r.events.filter(e=>e.kind==="infiltration")).toHaveLength(1);expect(end.banks).toEqual([110,100]);expect(end.result?.victory).toBe(true);
});
test("normal local paid spy delivered and settled at factory before Action4, consumes only that real paid actor",()=>{
 const r=observeSpyWaypoint({kind:"paid"}),end=r.rows.at(-1)!;
 expect(r.rows[0].actors).toEqual([]);expect(r.rows[0].banks).toEqual([300,200]);
 expect(r.events).toEqual([{kind:"paidBirth",tick:74,id:6,paid:true,price:100,hp:100},
 {kind:"enter",tick:117,target:2,actor:6,banks:[200,200]},
 {kind:"unspawn",tick:117,actor:6,banks:[200,200]},
 {kind:"infiltration",tick:117,target:2,actor:6,owner:"Guard",banks:[300,100]}]);
 expect(r.rows.find(row=>row.team.scripts?.length)?.team.scripts?.[0].members).toEqual([6]);
 expect(end.tick).toBe(118);expect(end.banks).toEqual([300,100]);expect(end.result?.victory).toBe(true);expect(r.records).toHaveLength(2);
});
test("active/detached actual task and forged/omitted identity fail closed before mutation or construction",()=>{
 const live=startSpyWaypoint({kind:"cancel"});let cold:ReturnType<typeof startSpyWaypoint>|undefined;
 try{
  const initial=live.read(),before=captureWorldState(live.game),rec=new Replay();rec.unserialize(live.checkpoint(true));
  live.step(17);const active=live.read();expect(active.team.scripts?.[0]?.spyWaypoint).toBeDefined();
  expect(()=>captureWorldState(live.game)).toThrow(/active stock team spy waypoint/i);
  expect(()=>restoreWorldState(live.game,before,{strict:true})).toThrow(/active stock team spy waypoint/i);same(live.read(),active);
  for(const variant of ["active","missing","mislabel","detached"]){
    const forged=structuredClone(before);const ts=forged.teamState as any;
    if(variant==="detached")ts.detachedSpyWaypoint=[{...active.team.scripts![0].spyWaypoint,team:"SPYTEAM",instance:0,detachedTick:20}];
    else{ts.scripts=structuredClone(active.team.scripts);if(variant==="missing")delete ts.scripts[0].spyWaypoint;if(variant==="mislabel")ts.scripts[0].steps=[{action:3,argument:2}];}
    expect(hasOfferedUnsupportedStockCampaignTeamSnapshot(forged)).toBe(true);
    expect(()=>startSpyWaypoint({kind:"cancel"},Object.assign(new Replay(),rec,{worldState:forged}))).toThrow(/active stock team spy waypoint/i);
  }
  cold=startSpyWaypoint({kind:"cancel"},rec);same(cold.read(),initial);
  for(let i=0;i<20&&cold.game.currentTick<17;i++)cold.step();same(cold.read(),active);
  while(live.game.currentTick<160){live.step();cold.step();same(live.read(),cold.read());
    if(live.read().team.detachedSpyWaypoint)expect(()=>captureWorldState(live.game)).toThrow(/active stock team spy waypoint/i);
  }
  expect(live.read().team.detachedSpyWaypoint).toBeUndefined();expect(()=>captureWorldState(live.game)).not.toThrow();
 }finally{cold?.dispose();live.dispose();}
});
for(const variant of [{},{kind:"paid"},{kind:"cancel"},{kind:"retarget"},{kind:"manual",noMarker:true}] as SpyVariant[])test("independent real recorded replay exact world/RNG/full rows and effects "+JSON.stringify(variant),()=>{
 const live=startSpyWaypoint(variant);let viewer:ReturnType<typeof startSpyWaypoint>|undefined,turns:ReplayTurnManager|undefined;
 try{
  const rows=[live.read()];while(!live.read().ended&&live.game.currentTick<260){live.act();live.step();rows.push(live.read());}
  const tape=new Replay();Object.assign(tape,{gameOpts:live.replay.gameOpts,name:live.replay.name,actionRecords:[...live.replay.actionRecords],eventRecords:[...live.replay.eventRecords],hashCheckpoints:[...live.replay.hashCheckpoints]});tape.finish(live.game.currentTick);
  const copy=new Replay();copy.unserialize(tape.serialize());viewer=startSpyWaypoint(variant,undefined,true);
  const fac=new ActionFactory();new ActionFactoryReg().register(fac,viewer.game,undefined);turns=new ReplayTurnManager(viewer.game,copy,fac);turns.init();
  same(viewer.read(),rows[0]);for(let i=1;i<rows.length;i++){turns.doGameTurn(0);same(viewer.read(),rows[i]);}
  turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);same(viewer.events,live.events);
 }finally{turns?.dispose();viewer?.dispose();live.dispose();}
});
test("settled actual consumed actor no longer needs active hold; cold checkpoint reaches genuine objective",()=>{
 const live=startSpyWaypoint({kind:"settled"});let cold:ReturnType<typeof startSpyWaypoint>|undefined;
 try{
  live.step(150);const before=live.read();expect(before.banks).toEqual([110,100]);expect(before.flag).toBe(true);expect(before.ended).toBe(false);
  expect(before.team).toEqual({version:1,teams:[]});
  const rec=new Replay();rec.unserialize(live.checkpoint(true));cold=startSpyWaypoint({kind:"settled"},rec);
  for(let i=0;i<155&&cold.game.currentTick<150;i++)cold.step();
  same(cold.read(),before);
  while(!live.read().ended){live.act();cold.act();live.step();cold.step();same(cold.read(),live.read());}
  expect(live.read().result?.victory).toBe(true);
 }finally{cold?.dispose();live.dispose();}
});
