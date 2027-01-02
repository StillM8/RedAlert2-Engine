import {test,expect} from "bun:test";
import {observeBuildInfantry,startBuildInfantry,type BuildInfantryVariant} from "../helpers/YrStockBuildInfantryEventScenario";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";

const same=(a:unknown,b:unknown)=>expect(JSON.stringify(a)).toBe(JSON.stringify(b));
const cases=[
 ["free",360,300,false,null,[["spawn",15,"RANGER"]]],
 ["paid",75,200,true,[{owner:0,typeIndex:1}],[["spawn",74,"RANGER"],["factory",74,"RANGER"]]],
 ["delayed",241,200,true,[{owner:0,typeIndex:1}],[["spawn",74,"RANGER"],["factory",74,"RANGER"]]],
 ["overwrite",360,100,false,[{owner:0,typeIndex:3}],[["spawn",74,"RANGER"],["factory",74,"RANGER"],["spawn",154,"SCOUT"],["factory",154,"SCOUT"]]],
 ["free-other",241,200,true,[{owner:0,typeIndex:1}],[["spawn",74,"RANGER"],["factory",74,"RANGER"],["spawn",180,"SCOUT"]]],
 ["cancel",360,300,false,null,[]],
 ["cancel-after",241,200,true,[{owner:0,typeIndex:1}],[["spawn",74,"RANGER"],["factory",74,"RANGER"]]],
 ["wrong-type",360,200,false,[{owner:0,typeIndex:3}],[["spawn",74,"SCOUT"],["factory",74,"SCOUT"]]],
 ["preplaced",360,300,false,null,[]],
 ["reentry",360,300,false,null,[["unspawn",127,"RANGER"],["spawn",150,"RANGER"]]],
 ["ai-paid",360,10,false,null,[["spawn",63,"RANGER"],["factory",63,"RANGER"]]],
 ["ai-both",360,10,false,[{owner:1,typeIndex:1}],[["spawn",63,"RANGER"],["factory",63,"RANGER"]]],
] as const;
for(const [kind,tick,bank,flag,latch,eventRows] of cases)test("real campaign Build Infantry last actual factory type "+kind,()=>{
 const r=observeBuildInfantry({kind}),end=r.rows.at(-1)!;
 console.log("BUILD_INFANTRY_CASE",JSON.stringify({kind,tick:end.tick,banks:end.banks,flag:end.flag,guardFlag:end.guardFlag,latch:end.latch,events:r.events,records:r.records}));
 expect(end.tick).toBe(tick);expect(end.banks[0]).toBe(bank);expect(end.flag).toBe(flag);expect(end.ended).toBe(flag);expect(end.result?.victory??false).toBe(flag);
 same(end.latch,latch);same(r.events.map(e=>[e.kind,e.tick,e.name]),eventRows);
 for(const e of r.events.filter(e=>e.kind==="factory"))expect(e).toMatchObject({paid:true,price:100});
 if(kind==="ai-paid"||kind==="ai-both"){expect(end.banks[1]).toBe(100);expect(end.guardFlag).toBe(kind==="ai-both");}
 if(kind==="delayed"||kind==="free-other"||kind==="cancel-after"){
   expect(r.rows[75]?.watch?.disabled).toBe(true);expect(r.rows[239]?.watch?.disabled).toBe(true);
 }
 if(kind==="reentry"){expect(r.events[0]?.id).toBe(r.events[1]?.id);expect(r.rows[128]?.host?.occupants).toEqual([6]);expect(end.actors[0]?.world).toBe(true);}
});
for(const profile of ["legacy","mod","ra2","npatch","phobos","mo"] as const)test("held other profile still uses old spawn condition "+profile,()=>{
 const r=observeBuildInfantry({kind:"free",profile}),e=r.rows.at(-1)!;
 expect(e.tick).toBe(17);expect(e.flag).toBe(true);expect(e.latch).toBeNull();expect(r.events.filter(x=>x.kind==="factory")).toEqual([]);
});
test("held noncanonical authored event does not infer a native index",()=>{
 const r=observeBuildInfantry({kind:"free",noncanonical:true});expect(r.rows.at(-1)).toMatchObject({tick:17,flag:true,latch:null});
});
for(const kind of ["free","paid","delayed","overwrite","free-other","cancel","cancel-after","reentry","ai-both"] as const)test("full pure recorded actual replay trajectory "+kind,()=>{
 const live=startBuildInfantry({kind});let viewer:ReturnType<typeof startBuildInfantry>|undefined,turns:ReplayTurnManager|undefined;
 try{
  const rows=[live.read()];while(!live.read().ended&&live.game.currentTick<360){live.act();live.step();rows.push(live.read());}
  const tape=new Replay();Object.assign(tape,{gameOpts:live.replay.gameOpts,name:live.replay.name,actionRecords:[...live.replay.actionRecords],eventRecords:[...live.replay.eventRecords],hashCheckpoints:[...live.replay.hashCheckpoints]});tape.finish(live.game.currentTick);
  const copy=new Replay();copy.unserialize(tape.serialize());viewer=startBuildInfantry({kind},undefined,true);
  const fac=new ActionFactory();new ActionFactoryReg().register(fac,viewer.game,undefined);turns=new ReplayTurnManager(viewer.game,copy,fac);turns.init();
  same(viewer.read(),rows[0]);for(let i=1;i<rows.length;i++){turns.doGameTurn(0);same(viewer.read(),rows[i]);}
  turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);same(viewer.events,live.events);
 }finally{turns?.dispose();viewer?.dispose();live.dispose();}
});
test("settled real paid latch is strict replay-bound, including missing whole envelope and wrong type/owner/duplicate",()=>{
 const live=startBuildInfantry({kind:"delayed"});let cold:ReturnType<typeof startBuildInfantry>|undefined;
 try{
   while(live.game.currentTick<200){live.act();live.step();}
   const before=live.read(),world=captureWorldState(live.game),extension=captureExtensionState(live.game),rec=new Replay();rec.unserialize(live.checkpoint(true));
   same(before.latch,[{owner:0,typeIndex:1}]);same((extension.triggerState as any).stockBuiltInfantry,before.latch);
   for(const mode of ["wrong-type","wrong-owner","duplicate","extra-key","omitted-row","omitted-trigger","omitted-extension"]){
      const forged=structuredClone(extension) as any;
      if(mode==="wrong-type")forged.triggerState.stockBuiltInfantry[0].typeIndex=3;
      if(mode==="wrong-owner")forged.triggerState.stockBuiltInfantry[0].owner=1;
      if(mode==="duplicate")forged.triggerState.stockBuiltInfantry.push({...forged.triggerState.stockBuiltInfantry[0]});
      if(mode==="extra-key")forged.triggerState.stockBuiltInfantry[0].forged=true;
      if(mode==="omitted-row")delete forged.triggerState.stockBuiltInfantry;
      if(mode==="omitted-trigger")delete forged.triggerState;
      if(mode!=="omitted-extension"){
        expect(()=>restoreExtensionState(live.game,forged,{strict:true})).toThrow(/Build Infantry latch/);
        same(live.read(),before);same(captureWorldState(live.game),world);
      }
      const bad=Object.assign(new Replay(),rec,{extensionState:mode==="omitted-extension"?undefined:forged});
      let failed:ReturnType<typeof startBuildInfantry>|undefined;
      try{expect(()=>{failed=startBuildInfantry({kind:"delayed"},bad);while(failed.game.currentTick<200)failed.step();}).toThrow(/Build Infantry latch/);}
      finally{failed?.dispose();}
   }
   cold=startBuildInfantry({kind:"delayed"},rec);while(cold.game.currentTick<200)cold.step();same(cold.read(),before);
   while(!live.read().ended){live.step();cold.step();same(live.read(),cold.read());}
   expect(cold.read().result?.victory).toBe(true);
 }finally{cold?.dispose();live.dispose();}
});
test("no actual replayed latch and alternate profiles cannot install offered row",()=>{
 for(const variant of [{kind:"free"},{kind:"free",profile:"ra2"}] as BuildInfantryVariant[]){
   const x=startBuildInfantry(variant);try{const before=x.read(),ext=captureExtensionState(x.game) as any;ext.triggerState.stockBuiltInfantry=[{owner:0,typeIndex:1}];expect(()=>restoreExtensionState(x.game,ext,{strict:true})).toThrow(/Build Infantry latch/);same(x.read(),before);}finally{x.dispose();}
 }
});
