import {expect,test} from "bun:test";
import {observeBuildingsCleared,startBuildingsCleared,type ClearedVariant} from "../helpers/YrStockBuildingsClearedScenario";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";

const same=(a:unknown,b:unknown)=>expect(JSON.stringify(a)).toBe(JSON.stringify(b));
const cases=[
 ["capture",60,true],["delayed",241,true],["initial",1,true],["remaining",360,false],["no-act",360,false],
 ["destroy",110,true],["transfer-back",360,false],["recapture",307,true],["destroy-rebuilt",360,false],
] as const;
for(const [kind,tick,won] of cases)test("real standing Event10 ordinary campaign "+kind,()=>{
 const x=observeBuildingsCleared({kind,persistent:kind==="destroy-rebuilt"}),r=x.rows.at(-1)!;
 expect(r).toMatchObject({tick,flag:won,ended:won});
 expect(r.result?.victory??false).toBe(won);expect(r.guard.some(a=>a.name==="MECHANIC"&&a.world&&a.owned&&a.hp===50)).toBe(true);
 const capture=x.events.filter(e=>e.kind==="BuildingCapture"),death=x.events.filter(e=>e.kind==="ObjectDestroy");
 if(["capture","delayed","remaining","transfer-back","recapture"].includes(kind)){
   expect(capture[0]).toMatchObject({tick:59,id:capture[0].id,name:"DEPOT",owner:"Commander",previous:"Guard",hp:90});
   expect(capture[0].id).toBe(x.rows[0].guard.find(o=>o.name==="DEPOT")!.id);
   expect(x.events.find(e=>e.kind==="EnterObject")?.id).toBe(capture[0].id);
   expect(death).toEqual([]);expect(x.records[0][0]).toBe(20);
   expect(x.rows[60].lead.find(o=>o.name==="DEPOT")).toMatchObject({id:capture[0].id,world:true,owned:true,hp:90});
 }
 if(kind==="initial")expect(x.events).toEqual([]);
 if(kind==="delayed"){
   expect(x.rows[239].watch?.disabled).toBe(true);expect(x.rows[240].watch?.disabled).toBe(true);expect(x.rows[241].watch).toBeNull();
 }
 if(kind==="remaining")expect(r.guard.some(a=>a.name==="DECOY"&&a.world&&a.owned)).toBe(true);
 if(["destroy","destroy-rebuilt"].includes(kind))
   expect(death).toEqual([{kind:"ObjectDestroy",tick:109,id:x.rows[0].guard[0].id,name:"DEPOT",owner:"Guard",previous:null,hp:0}]);
 if(kind==="destroy-rebuilt"){
   expect(x.rows[110].guard.every(a=>a.name!=="DEPOT"&&a.name!=="DECOY")).toBe(true);
   expect(x.events.find(e=>e.kind==="ObjectSpawn")).toMatchObject({tick:150,name:"DECOY",owner:"Guard",hp:180});
   expect(x.rows[240].confirm).toBe(false);expect(x.rows[241].confirm).toBe(true);expect(r.guard.some(a=>a.name==="DECOY"&&a.world)).toBe(true);
   expect(x.rows[110].watch?.conditionProgress?.find((c:any)=>c.eventType===10)?.state).toEqual({allDestroyed:false});
   expect(r.watch?.eventMarks??[]).not.toContain(0);
 }
 if(kind==="transfer-back"||kind==="recapture"){
   const transfer=x.events.find(e=>e.kind==="ObjectOwnerChange"&&e.tick===120);
   expect(transfer).toMatchObject({id:capture[0].id,owner:"Guard",previous:"Commander",hp:90});
   expect(x.rows[121].guard.find(a=>a.name==="DEPOT")).toMatchObject({id:capture[0].id,world:true,hp:90});
   expect(x.rows[240].confirm).toBe(false);expect(x.rows[241].confirm).toBe(true);expect(x.rows[241].flag).toBe(false);
   if(kind==="recapture")expect(capture[1]).toMatchObject({tick:306,id:capture[0].id,owner:"Commander",previous:"Guard",hp:90});
 }
 console.log("EVENT10",JSON.stringify({kind,tick,flag:r.flag,events:x.events,records:x.records}));
});
const held:ClearedVariant[]=[
 ...(["legacy","mod","ra2","npatch","phobos","mo"] as const).map(profile=>({profile})),
 ...["Guard","01","99"].map(reference=>({reference})),
 ...(["dontScore","insignificant","undeploy"] as const).map(special=>({special})),
 {duplicateCountry:true},{solo:false},{multiEngineer:true},
];
for(const v of held)test("non-admitted Event10 preserves ordinary legacy capture result "+JSON.stringify(v),()=>{
 const x=observeBuildingsCleared(v),r=x.rows.at(-1)!;
 expect(r).toMatchObject({tick:360,flag:false,ended:false});
 if(v.multiEngineer){
   expect(x.events.map(e=>[e.kind,e.tick])).toEqual([["EnterObject",59],["ObjectUnspawn",59]]);
   expect(r.guard.find(o=>o.name==="DEPOT")).toMatchObject({owner:"Guard",hp:67,world:true,owned:true});
 }else expect(x.events.find(e=>e.kind==="BuildingCapture")).toMatchObject({tick:59,name:"DEPOT",owner:"Commander",previous:"Guard"});
});
test("native explicit different country reference uses its own absent buildings, not the trigger's assumed opponent",()=>{
 const x=observeBuildingsCleared({reference:"0"});expect(x.rows.at(-1)).toMatchObject({tick:1,flag:true,ended:true});
 expect(x.rows.at(-1)!.guard.some(a=>a.name==="DEPOT"&&a.world)).toBe(true);expect(x.events).toEqual([]);
});
for(const kind of ["capture","initial","delayed","destroy","transfer-back","recapture","destroy-rebuilt","remaining"] as const)
test("full recorded pure replay of ordinary campaign Event10 "+kind,()=>{
 const v={kind,persistent:kind==="destroy-rebuilt"},live=startBuildingsCleared(v);
 let viewer:ReturnType<typeof startBuildingsCleared>|undefined,turns:ReplayTurnManager|undefined;
 try{
   const rows=[live.read()];while(!live.read().ended&&live.game.currentTick<360){live.act();live.step();rows.push(live.read());}
   const tape=new Replay();Object.assign(tape,{gameOpts:live.replay.gameOpts,name:live.replay.name,
      actionRecords:[...live.replay.actionRecords],eventRecords:[...live.replay.eventRecords],hashCheckpoints:[...live.replay.hashCheckpoints]});
   tape.finish(live.game.currentTick);const parsed=new Replay();parsed.unserialize(tape.serialize());
   viewer=startBuildingsCleared(v,undefined,true);
   const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.game,undefined);turns=new ReplayTurnManager(viewer.game,parsed,f);turns.init();
   same(viewer.read(),rows[0]);for(let i=1;i<rows.length;i++){turns.doGameTurn(0);same(viewer.read(),rows[i]);}
   turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);same(viewer.events,live.events);
 }finally{turns?.dispose();viewer?.dispose();live.dispose();}
});
for(const [kind,tick] of [["delayed",80],["transfer-back",180],["recapture",180],["destroy-rebuilt",200],["remaining",80]] as const)
test("settled actual ownership checkpoint and cold replay "+kind,()=>{
 const v={kind,persistent:kind==="destroy-rebuilt"},live=startBuildingsCleared(v);let cold:ReturnType<typeof startBuildingsCleared>|undefined;
 try{
  while(live.game.currentTick<tick){live.act();live.step();}
  const before=live.read(),world=captureWorldState(live.game),extension=captureExtensionState(live.game),rec=new Replay();rec.unserialize(live.checkpoint(true));
  expect(before.watch?.conditionProgress?.find((c:any)=>c.eventType===10)?.state).toEqual({allDestroyed:false});
  cold=startBuildingsCleared(v,rec);while(cold.game.currentTick<tick)cold.step();
  same(cold.read(),before);same(captureWorldState(cold.game),world);same(captureExtensionState(cold.game),extension);
  while(!live.read().ended&&live.game.currentTick<360){live.act();cold.act();live.step();cold.step();same(cold.read(),live.read());}
 }finally{cold?.dispose();live.dispose();}
});
test("standing Event10 cannot install forged destruction latch or event mark",()=>{
 const v={kind:"destroy-rebuilt",persistent:true} as const,live=startBuildingsCleared(v);
 try{
  while(live.game.currentTick<200){live.act();live.step();}
  const before=live.read(),world=captureWorldState(live.game),extension=captureExtensionState(live.game),rec=new Replay();rec.unserialize(live.checkpoint(true));
  for(const mode of ["latch","mark"]){
   const forged=structuredClone(extension) as any,row=forged.triggerState.instances.find((i:any)=>i.id==="CLEARWATCH");
   if(mode==="latch")row.conditionProgress.find((c:any)=>c.eventType===10).state.allDestroyed=true;
   else row.eventMarks=[0];
   expect(()=>restoreExtensionState(live.game,forged,{strict:true})).toThrow(/Invalid condition progress|standing Buildings Cleared/);
   same(live.read(),before);same(captureWorldState(live.game),world);
   const bad=Object.assign(new Replay(),rec,{extensionState:forged});let cold:ReturnType<typeof startBuildingsCleared>|undefined;
   try{expect(()=>{cold=startBuildingsCleared(v,bad);while(cold.game.currentTick<200)cold.step();}).toThrow(/Invalid condition progress|standing Buildings Cleared/);}
   finally{cold?.dispose();}
  }
 }finally{live.dispose();}
});
