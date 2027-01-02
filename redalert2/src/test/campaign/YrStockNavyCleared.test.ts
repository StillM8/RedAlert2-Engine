import {expect,test} from "bun:test";
import {observeNavyCleared,startNavyCleared,navyClearedRules,type NavyVariant} from "../helpers/YrStockNavyClearedScenario";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";

const same=(a:unknown,b:unknown)=>expect(JSON.stringify(a)).toBe(JSON.stringify(b));
const cases=[
 ["transport",183,400,true],["no-transport",183,400,true],["delayed",362,400,true],["delayed-no-transport",362,400,true],
 ["initial",1,500,true],["initial-empty",1,500,true],["remaining",600,400,false],["unarmed-survivor",600,400,false],
 ["no-attack",600,400,false],["rebuilt",600,400,false],["late-special",600,400,false],
 ["loaded",542,350,true],["loaded-vehicle",600,350,false],["land-survivor",183,400,true],
 ["transfer",167,400,true],["capacity-one",183,400,true],["capacity-five",183,400,true],
] as const;
for(const [kind,tick,bank,won] of cases)test("actual standing naval house Event55 "+kind,()=>{
 const x=observeNavyCleared({kind}),r=x.rows.at(-1)!;
 expect(r).toMatchObject({tick,bank,flag:won,ended:won});
 expect(r.result?.victory??false).toBe(won);
 expect(r.guard.some(a=>a.name==="DEPOT"&&a.world&&a.owned&&a.hp===200)).toBe(true);
 expect(r.guard.some(a=>a.name==="MECHANIC"&&a.world&&a.owned&&a.hp===50)).toBe(true);
 const birth=x.events.find(e=>e.kind==="FactoryProduceUnit"),death=x.events.filter(e=>e.kind==="ObjectDestroy");
 const loaded=kind==="loaded"||kind==="loaded-vehicle",initial=kind==="initial"||kind==="initial-empty";
 if(initial){expect(x.events).toEqual([]);expect(x.records).toEqual([]);}
 else{
  expect(birth).toMatchObject({name:loaded?"FERRY":"CUTTER",tick:loaded?75:74,
   hp:loaded?300:600,owner:"Commander",paid:true,price:loaded?150:100});
  expect(x.records[0][0]).toBe(20);
  const a=r.lead.find(o=>o.id===birth!.id);
  expect(a).toMatchObject({world:true,owned:true,spawned:true,owner:"Commander",price:loaded?150:100});
  if(loaded){
   expect(death).toEqual([]);
   expect(a).toMatchObject({name:"FERRY",hp:300,tile:[30,23],zone:2,capacity:2,passengers:2,transport:true,idle:true});
   const rider=r.lead.find(o=>o.name===(kind==="loaded"?"MECHANIC":"VAN"));
   expect(a!.cargo).toEqual([rider!.id]);expect(rider).toMatchObject({world:false,owned:true,spawned:false,limbo:true,inTransport:true});
   const enter=x.events.find(e=>e.kind==="EnterObject");
   expect(enter).toMatchObject({id:a!.id,source:rider!.id,tick:kind==="loaded"?347:362});
   expect(x.rows[500].lead.find(o=>o.id===a!.id)).toMatchObject({tile:[30,23],idle:true,cargo:[rider!.id]});
   expect(x.rows[540].watch?.disabled).toBe(true);expect(x.rows[541].watch?.disabled).toBe(false);
   expect(r.guard.some(o=>o.name==="PATROL"&&o.hp===120&&o.world)).toBe(true);
  }else if(kind==="no-attack"||kind==="transfer"){
   expect(a?.hp).toBe(600);expect(death).toEqual([]);
   if(kind==="transfer"){
    const target=x.rows[0].guard.find(o=>o.name==="PATROL");
    expect(x.events.find(e=>e.kind==="ObjectOwnerChange")).toMatchObject({id:target!.id,tick:165,previous:"Guard",owner:"Commander",hp:120});
    expect(r.lead.find(o=>o.id===target!.id)).toMatchObject({name:"PATROL",world:true,owned:true,hp:120});
   }
  }else{
   expect(a?.hp).toBe(560);expect(x.records[1][0]).toBe(141);
   const target=x.rows[0].guard.find(o=>o.name==="PATROL"&&o.tile[0]===29);
   expect(death).toHaveLength(1);
   expect(death[0]).toMatchObject({id:target!.id,kind:"ObjectDestroy",tick:182,hp:0,owner:"Guard"});
   expect(x.events.filter(e=>e.kind==="InflictDamage").map(e=>[e.tick,e.id,e.source,e.amount,e.hp])).toEqual([
    [146,target!.id,a!.id,40,80],[156,a!.id,target!.id,20,580],[164,target!.id,a!.id,40,40],
    [181,a!.id,target!.id,20,560],[182,target!.id,a!.id,40,0]]);
  }
 }
 if(["transport","delayed","initial","remaining","unarmed-survivor","land-survivor","transfer","capacity-one","capacity-five"].includes(kind)){
  const ferry=r.guard.find(a=>a.name==="FERRY"),count=kind==="capacity-one"?1:kind==="capacity-five"?5:2;
  expect(ferry).toMatchObject({hp:300,naval:true,passengers:count,capacity:count,transport:true,cargo:[],owned:true,world:true,zone:2});
 }
 if(kind==="remaining"||kind==="unarmed-survivor"){
  expect(r.guard.some(o=>o.name===(kind==="remaining"?"PATROL":"TUG")&&o.passengers===0&&o.world)).toBe(true);
 }
 if(kind==="rebuilt"||kind==="late-special"){
  expect(x.rows[183].guard.every(a=>!a.naval)).toBe(true);
  expect(x.rows[183].watch?.conditionProgress?.find((c:any)=>c.eventType===55)?.state).toEqual({allDestroyed:false});
  const spawned=x.events.find(e=>e.kind==="ObjectSpawn"&&e.tick===240);
  expect(spawned).toMatchObject({name:kind==="rebuilt"?"PATROL":"FERRY",owner:"Guard",hp:kind==="rebuilt"?120:300});
  expect(r.guard.find(a=>a.id===spawned!.id)).toMatchObject({world:true,owned:true,zone:2});
  expect(r.confirm).toBe(true);expect(r.watch?.eventMarks??[]).not.toContain(0);
  if(kind==="late-special")expect(navyClearedRules({kind}).getSection("FERRY")!.get("Passengers")).toBe("02");
 }
 if(kind==="land-survivor")expect(r.guard.find(o=>o.name==="VAN")).toMatchObject({naval:false,world:true,owned:true,zone:0});
 console.log("EVENT55",JSON.stringify({kind,tick,bank,flag:r.flag,events:x.events,records:x.records}));
});
const held:NavyVariant[]=[
 ...(["legacy","mod","ra2","npatch","phobos","mo"] as const).map(profile=>({profile})),
 ...["Guard","01","99"].map(reference=>({reference})),
 ...(["special-carrier","duplicate-country","malformed-capacity","malformed-naval","drive-held"] as const).map(kind=>({kind})),
 {solo:false},{engineerPolicy:"ares-authored"},{engineerPolicy:"ares-skirmish-choice"}
];
for(const v of held)test("initial unsupported Event55 preserves prior real naval path "+JSON.stringify(v),()=>{
 const x=observeNavyCleared(v),r=x.rows.at(-1)!;
 expect(r).toMatchObject({tick:600,flag:false,ended:false,bank:400});
 expect(x.events.find(e=>e.kind==="FactoryProduceUnit")).toMatchObject({name:"CUTTER",tick:74,paid:true,price:100});
 expect(x.events.find(e=>e.kind==="ObjectDestroy")).toMatchObject({name:"PATROL",tick:182,owner:"Guard",hp:0});
 expect(r.guard.some(o=>o.name==="FERRY"&&o.world&&o.hp===300)).toBe(true);
});
test("stock legacy optional multiEngineer checkbox is not an alternate content policy",()=>{
 const x=observeNavyCleared({multiEngineer:true}),r=x.rows.at(-1)!;
 expect(r).toMatchObject({tick:183,flag:true,ended:true,bank:400,profile:"yr-ordinary-positive-blast-armor-v1"});
 expect(x.events.find(e=>e.kind==="FactoryProduceUnit")).toMatchObject({name:"CUTTER",tick:74,paid:true,price:100});
});
test("separate Event56 standing land objective counts the surviving transport",()=>{
 const x=observeNavyCleared({kind:"event56-transport"}),r=x.rows.at(-1)!;
 expect(r).toMatchObject({tick:600,flag:false,ended:false});
 expect(r.guard.find(a=>a.name==="FERRY")).toMatchObject({hp:300,world:true,capacity:2});
 expect(r.guard.some(a=>a.name==="MECHANIC")).toBe(false);
});
for(const kind of ["transport","initial","delayed","no-transport","rebuilt","late-special","loaded","loaded-vehicle","remaining","transfer"] as const)
test("full independent record-only naval campaign replay "+kind,()=>{
 const v={kind},live=startNavyCleared(v);let viewer:ReturnType<typeof startNavyCleared>|undefined,turns:ReplayTurnManager|undefined;
 try{
  const rows=[live.read()];while(!live.read().ended&&live.game.currentTick<600){live.act();live.step();rows.push(live.read());}
  const tape=new Replay();Object.assign(tape,{gameOpts:live.replay.gameOpts,name:live.replay.name,
   actionRecords:[...live.replay.actionRecords],eventRecords:[...live.replay.eventRecords],hashCheckpoints:[...live.replay.hashCheckpoints]});
  tape.finish(live.game.currentTick);const parsed=new Replay();parsed.unserialize(tape.serialize());
  viewer=startNavyCleared(v,undefined,true);const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.game,undefined);
  turns=new ReplayTurnManager(viewer.game,parsed,f);turns.init();
  same(viewer.read(),rows[0]);for(let i=1;i<rows.length;i++){turns.doGameTurn(0);same(viewer.read(),rows[i]);}
  turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);same(viewer.events,live.events);
 }finally{turns?.dispose();viewer?.dispose();live.dispose();}
});
for(const [kind,tick] of [["delayed",300],["rebuilt",300],["late-special",300],["remaining",300],["loaded",500],["loaded-vehicle",520]] as const)
test("actual settled paid vessel strict cold replay "+kind,()=>{
 const v={kind},live=startNavyCleared(v);let cold:ReturnType<typeof startNavyCleared>|undefined;
 try{
  while(live.game.currentTick<tick){live.act();live.step();}
  const before=live.read(),world=captureWorldState(live.game),extension=captureExtensionState(live.game),rec=new Replay();rec.unserialize(live.checkpoint(true));
  expect(before.watch?.conditionProgress?.find((c:any)=>c.eventType===55)?.state).toEqual({allDestroyed:false});
  cold=startNavyCleared(v,rec);while(cold.game.currentTick<tick)cold.step();
  same(cold.read(),before);same(captureWorldState(cold.game),world);same(captureExtensionState(cold.game),extension);
  while(!live.read().ended&&live.game.currentTick<600){live.act();cold.act();live.step();cold.step();same(cold.read(),live.read());}
 }finally{cold?.dispose();live.dispose();}
});
test("stock standing Event55 forged scalar and event mark rejected at actual replay boundary",()=>{
 const v={kind:"rebuilt"} as const,live=startNavyCleared(v);
 try{
  while(live.game.currentTick<300){live.act();live.step();}
  const before=live.read(),world=captureWorldState(live.game),extension=captureExtensionState(live.game),rec=new Replay();rec.unserialize(live.checkpoint(true));
  for(const mode of ["latch","mark"]){
   const forged=structuredClone(extension) as any,row=forged.triggerState.instances.find((i:any)=>i.id==="CLEARWATCH");
   if(mode==="latch")row.conditionProgress.find((c:any)=>c.eventType===55).state.allDestroyed=true;
   else row.eventMarks=[0];
   expect(()=>restoreExtensionState(live.game,forged,{strict:true})).toThrow(/Invalid condition progress|standing Navy Cleared/);
   same(live.read(),before);same(captureWorldState(live.game),world);
   const bad=Object.assign(new Replay(),rec,{extensionState:forged});let cold:ReturnType<typeof startNavyCleared>|undefined;
   try{expect(()=>{cold=startNavyCleared(v,bad);while(cold.game.currentTick<300)cold.step();}).toThrow(/Invalid condition progress|standing Navy Cleared/);
    expect(cold).toBeDefined();same(cold!.read(),before);}
   finally{cold?.dispose();}
  }
 }finally{live.dispose();}
});
