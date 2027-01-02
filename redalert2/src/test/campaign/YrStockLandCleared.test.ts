import {expect,test} from "bun:test";
import {observeLandCleared,startLandCleared,landClearedRules,type LandVariant} from "../helpers/YrStockLandClearedScenario";
import {stockCampaignLandClearedCount} from "@/game/rules/YrStockCampaignLandClearedPolicy";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";

const same=(a:unknown,b:unknown)=>expect(JSON.stringify(a)).toBe(JSON.stringify(b));
const cases=[
 ["transport-survivor",600,400,false],["delayed-transport",600,400,false],
 ["initial-zero",1,500,true],["initial-warship",1,500,true],["initial-delayed",362,500,true],
 ["ground-survivor",600,500,false],["infantry-survivor",600,500,false],
 ["ground-death",75,500,true],["infantry-death",39,500,true],
 ["ground-delayed",362,500,true],["infantry-delayed",362,500,true],
 ["ground-recreated",600,500,false],["infantry-recreated",600,500,false],
 ["transfer-ferry",167,400,true],["loaded-foot",600,350,false],["loaded-vehicle",600,350,false],
 ["late-special",600,400,false],["capacity-one",600,400,false],["capacity-five",600,400,false],
 ["armed-infantry-survivor",600,500,false],["armed-infantry-death",39,500,true],
] as const;
for(const [landCase,tick,bank,won] of cases)test("actual standing land house Event56 "+landCase,()=>{
 const x=observeLandCleared({landCase}),r=x.rows.at(-1)!;
 expect(r).toMatchObject({tick,bank,flag:won,ended:won});
 expect(r.result?.victory??false).toBe(won);
 expect(r.guard.some(a=>a.name==="DEPOT"&&a.world&&a.owned&&a.hp===200)).toBe(true);
 const birth=x.events.find(e=>e.kind==="FactoryProduceUnit"),deaths=x.events.filter(e=>e.kind==="ObjectDestroy");
 if(["transport-survivor","delayed-transport","capacity-one","capacity-five","late-special"].includes(landCase)){
  expect(birth).toMatchObject({name:"CUTTER",tick:74,paid:true,price:100,hp:600,owner:"Commander"});
  const attacker=r.lead.find(a=>a.id===birth!.id)!,target=x.rows[0].guard.find(a=>a.name==="PATROL")!;
  expect(attacker).toMatchObject({hp:560,world:true,owned:true});
  expect(deaths).toHaveLength(1);expect(deaths[0]).toMatchObject({name:"PATROL",tick:182,id:target.id,hp:0});
  expect(x.events.filter(e=>e.kind==="InflictDamage").map(e=>[e.tick,e.id,e.source,e.amount,e.hp])).toEqual([
    [146,target.id,attacker.id,40,80],[156,attacker.id,target.id,20,580],[164,target.id,attacker.id,40,40],
    [181,attacker.id,target.id,20,560],[182,target.id,attacker.id,40,0]]);
  const capacity=landCase==="capacity-one"?1:landCase==="capacity-five"?5:2;
  expect(r.guard.find(a=>a.name==="FERRY")).toMatchObject({hp:300,naval:true,passengers:capacity,capacity,world:true,owned:true,cargo:[]});
  if(landCase==="late-special")expect(x.events.find(e=>e.kind==="ObjectSpawn"&&e.tick===240)).toMatchObject({name:"FERRY",owner:"Guard"});
 }else if(landCase==="transfer-ferry"){
  const ferry=x.rows[0].guard.find(a=>a.name==="FERRY")!;
  expect(x.events.find(e=>e.kind==="ObjectOwnerChange")).toMatchObject({id:ferry.id,name:"FERRY",tick:165,hp:300,previous:"Guard",owner:"Commander"});
  expect(r.lead.find(a=>a.id===ferry.id)).toMatchObject({hp:300,owned:true,world:true});
  expect(r.guard.find(a=>a.name==="PATROL")).toMatchObject({hp:120,owned:true,world:true,passengers:0});
  expect(deaths).toEqual([]);
 }else if(landCase==="loaded-foot"||landCase==="loaded-vehicle"){
  expect(birth).toMatchObject({name:"FERRY",tick:75,paid:true,price:150,hp:300,owner:"Commander"});
  const a=r.lead.find(o=>o.id===birth!.id)!,rider=r.lead.find(o=>o.name===(landCase==="loaded-foot"?"MECHANIC":"VAN"))!;
  expect(a).toMatchObject({tile:[30,23],zone:2,world:true,owned:true,cargo:[rider.id],idle:true});
  expect(rider).toMatchObject({world:false,owned:true,spawned:false,limbo:true,inTransport:true});
  expect(x.events.find(e=>e.kind==="EnterObject")).toMatchObject({id:a.id,source:rider.id,tick:landCase==="loaded-foot"?347:362});
  expect(x.rows[540].watch?.disabled).toBe(true);expect(x.rows[541].watch?.disabled).toBe(false);
 }else if(landCase.endsWith("death")||landCase.endsWith("recreated")||landCase==="ground-delayed"||landCase==="infantry-delayed"){
  const infantry=landCase.includes("infantry"),name=infantry?"MECHANIC":"VAN";
  const target=x.rows[0].guard.find(o=>o.name===name)!;
  expect(deaths).toHaveLength(1);expect(deaths[0]).toMatchObject({id:target.id,name,owner:"Guard",tick:infantry?38:74,hp:0});
  expect(x.events.some(e=>e.kind==="InflictDamage"&&e.id===target.id&&e.hp===0)).toBe(true);
  expect(r.guard.find(o=>o.name==="TUG")).toMatchObject({world:true,owned:true,naval:true,passengers:0,hp:200});
  if(landCase.endsWith("recreated")){
   const rep=x.events.find(e=>e.kind==="ObjectSpawn"&&e.tick===240)!;
   expect(rep).toMatchObject({name,owner:"Guard",hp:infantry?50:160});
   expect(rep.id).not.toBe(target.id);expect(r.guard.find(o=>o.id===rep.id)).toMatchObject({world:true,owned:true});
   expect(r.confirm).toBe(true);expect(r.watch?.eventMarks??[]).not.toContain(0);
  }
 }else{
  expect(x.events).toEqual([]);expect(x.records).toEqual([]);
 }
 if(landCase.includes("survivor")&&landCase!=="transport-survivor"){
  const name=landCase.includes("infantry")?"MECHANIC":"VAN";
  expect(r.guard.find(o=>o.name===name)).toMatchObject({world:true,owned:true,hp:name==="VAN"?160:50});
 }
 if(landCase.startsWith("armed-infantry")){
  const section=landClearedRules({landCase}).getSection("MECHANIC")!;
  expect(section.get("Engineer")).toBe("no");expect(section.get("Primary")).toBe("ShoalProbe");
 }
 console.log("EVENT56",JSON.stringify({landCase,tick,bank,flag:r.flag,events:x.events,records:x.records}));
});
const held:LandVariant[]=[
 ...(["legacy","mod","ra2","npatch","phobos","mo"] as const).map(profile=>({landCase:"transport-survivor" as const,profile})),
 ...["Guard","01","99"].map(reference=>({landCase:"transport-survivor" as const,reference})),
 ...(["malformed-capacity","special-carrier","duplicate-country","malformed-naval","drive-held"] as const).map(landCase=>({landCase})),
 {landCase:"transport-survivor",solo:false},{landCase:"transport-survivor",engineerPolicy:"ares-authored"},{landCase:"transport-survivor",engineerPolicy:"ares-skirmish-choice"},
 {landCase:"special-building"},{landCase:"special-infantry"}
];
for(const v of held)test("initially unsupported Event56 retains legacy route "+JSON.stringify(v),()=>{
 const live=startLandCleared(v);try{
  const condition=(live.game.triggers as any).triggerInstances.get("CLEARWATCH").conditions.find((c:any)=>typeof c.usesStockStandingOwnership==="function");
  expect(condition.usesStockStandingOwnership()).toBe(false);
  while(!live.read().ended&&live.game.currentTick<600){live.act();live.step();}
  const r=live.read();
  // Exact unchanged outcome against independent old source verified by
  // the comparator, with explicit test expectations for ordinary legacy.
  const noVictory=v.reference==="99"||v.landCase==="special-building"||v.landCase==="special-infantry";
  expect(r).toMatchObject({tick:noVictory?600:183,flag:!noVictory,ended:!noVictory});
 }finally{live.dispose();}
});
test("optional stock multiEngineer checkbox retains selected standing Event56",()=>{
 const x=observeLandCleared({landCase:"transport-survivor",multiEngineer:true});
 expect(x.rows.at(-1)).toMatchObject({tick:600,flag:false,ended:false,bank:400});
});
for(const [landCase,ticks,expected] of [
 ["loaded-foot",[0,200,340,370,500,541,600],[1,2,undefined,2,2,2,2]],
 ["loaded-vehicle",[0,200,340,370,520,541,600],[2,3,undefined,undefined,undefined,undefined,undefined]],
 ["late-special",[0,183,241,300,600],[0,0,undefined,undefined,undefined]],
 ["ground-recreated",[0,183,241,300,600],[1,0,1,1,1]],
 ["infantry-recreated",[0,183,241,300,600],[1,0,1,1,1]]
] as const)test("actual live ownership counted/held through ordinary action "+landCase,()=>{
 const r=startLandCleared({landCase});try{
  const condition=(r.game.triggers as any).triggerInstances.get("CLEARWATCH").conditions.find((c:any)=>typeof c.usesStockStandingOwnership==="function");
  expect(condition.usesStockStandingOwnership()).toBe(true);
  const witness=condition.standingWitness;
  for(const [i,t] of ticks.entries()){
   while(r.game.currentTick<t){r.act();r.step();}
   expect(stockCampaignLandClearedCount(r.game,witness)).toBe(expected[i]);
   expect(r.read().flag).toBe(false);
  }
 }finally{r.dispose();}
});
for(const kind of ["transport-survivor","initial-warship","ground-delayed","infantry-delayed","ground-recreated","infantry-recreated","late-special","loaded-foot","loaded-vehicle","transfer-ferry"] as const)
test("full independent record-only land campaign replay "+kind,()=>{
 const v={landCase:kind},live=startLandCleared(v);let viewer:ReturnType<typeof startLandCleared>|undefined,turns:ReplayTurnManager|undefined;
 try{
  const rows=[live.read()];while(!live.read().ended&&live.game.currentTick<600){live.act();live.step();rows.push(live.read());}
  const tape=new Replay();Object.assign(tape,{gameOpts:live.replay.gameOpts,name:live.replay.name,
   actionRecords:[...live.replay.actionRecords],eventRecords:[...live.replay.eventRecords],hashCheckpoints:[...live.replay.hashCheckpoints]});
  tape.finish(live.game.currentTick);const parsed=new Replay();parsed.unserialize(tape.serialize());
  viewer=startLandCleared(v,undefined,true);const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.game,undefined);
  turns=new ReplayTurnManager(viewer.game,parsed,f);turns.init();
  same(viewer.read(),rows[0]);for(let i=1;i<rows.length;i++){turns.doGameTurn(0);same(viewer.read(),rows[i]);}
  turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);same(viewer.events,live.events);
 }finally{turns?.dispose();viewer?.dispose();live.dispose();}
});
for(const [kind,tick] of [["ground-delayed",300],["ground-recreated",300],["late-special",300],["infantry-recreated",300],["loaded-foot",500],["loaded-vehicle",520]] as const)
test("actual settled campaign Event56 strict cold replay "+kind,()=>{
 const v={landCase:kind},live=startLandCleared(v);let cold:ReturnType<typeof startLandCleared>|undefined;
 try{
  while(live.game.currentTick<tick){live.act();live.step();}
  const before=live.read(),world=captureWorldState(live.game),extension=captureExtensionState(live.game),rec=new Replay();rec.unserialize(live.checkpoint(true));
  expect(before.watch?.conditionProgress?.find((c:any)=>c.eventType===56)?.state).toEqual({allDestroyed:false});
  cold=startLandCleared(v,rec);while(cold.game.currentTick<tick)cold.step();
  same(cold.read(),before);same(captureWorldState(cold.game),world);same(captureExtensionState(cold.game),extension);
  while(!live.read().ended&&live.game.currentTick<600){live.act();cold.act();live.step();cold.step();same(cold.read(),live.read());}
 }finally{cold?.dispose();live.dispose();}
});
test("stock standing Event56 forged scalar and event mark rejected at actual replay boundary",()=>{
 const v={landCase:"ground-recreated"} as const,live=startLandCleared(v);
 try{
  while(live.game.currentTick<300){live.act();live.step();}
  const before=live.read(),world=captureWorldState(live.game),extension=captureExtensionState(live.game),rec=new Replay();rec.unserialize(live.checkpoint(true));
  for(const mode of ["latch","mark"]){
   const forged=structuredClone(extension) as any,row=forged.triggerState.instances.find((i:any)=>i.id==="CLEARWATCH");
   if(mode==="latch")row.conditionProgress.find((c:any)=>c.eventType===56).state.allDestroyed=true;
   else row.eventMarks=[0];
   expect(()=>restoreExtensionState(live.game,forged,{strict:true})).toThrow(/Invalid condition progress|standing Land Cleared/);
   same(live.read(),before);same(captureWorldState(live.game),world);
   const bad=Object.assign(new Replay(),rec,{extensionState:forged});let cold:ReturnType<typeof startLandCleared>|undefined;
   try{expect(()=>{cold=startLandCleared(v,bad);while(cold.game.currentTick<300)cold.step();}).toThrow(/Invalid condition progress|standing Land Cleared/);
    expect(cold).toBeDefined();same(cold!.read(),before);}
   finally{cold?.dispose();}
  }
 }finally{live.dispose();}
});
