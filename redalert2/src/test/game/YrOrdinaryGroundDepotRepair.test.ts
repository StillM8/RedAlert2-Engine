import {expect,test} from "bun:test";
import {startGroundDepot,runGroundDepot,prepareGroundDepot,groundDepotContent,type GroundDepotVariant,type GroundDepotMode} from "../helpers/YrOrdinaryGroundDepotRepairScenario";
import {ORDINARY_PAID_DEPOT_REPAIR_KEY as key} from "@/game/gameobject/task/OrdinaryPaidDepotRepairType";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";

const exact=(a:unknown,b:unknown)=>expect(JSON.stringify(a)).toBe(JSON.stringify(b));
const cases=[
 ["funded-exact",10,2,10,740,300],["funded-fractional",10,2,10,680,300],
 ["funded-different-fee",10,16,10,340,235],["insufficient",0,0,0,1,200],
 ["underfunded-fractional",0,0,0,1,200],["near-full",6,2,1,698,300],
 ["default-funded-tank",5,2,20,260,300],["default-underfunded-tank",0,0,0,1,200],
 ["default-native-rate-funded-tank",5,2,20,260,300],["default-native-rate-underfunded-tank",0,0,0,1,200],
 ["default-min-fee-tank",5,1,20,900,300],["default-exact-bank-tank",5,2,1,0,205],
] as const;
for(const [mode,amount,fee,n,bank,hp] of cases)test("actual selected ordinary paid ground depot whole pulse "+mode,()=>{
 const v={mode},r=runGroundDepot(v),cfg=groundDepotContent(v),first=r.pulses[0];
 expect(r.final).toMatchObject({credits:bank,actor:{hp,price:cfg.cost},profile:"yr-ordinary-positive-blast-armor-v1"});
 expect(r.events.births).toHaveLength(1);expect(r.events.births[0]).toMatchObject({value:cfg.cost,paid:true,spawned:true});
 expect(r.events.damages).toHaveLength(1);expect(r.events.damages[0]).toMatchObject({amount:cfg.damageHp,hp:cfg.maxHp-cfg.damageHp,target:r.events.births[0].id});
 expect(r.docked.actor!).toMatchObject({id:r.events.births[0].id,hp:cfg.maxHp-cfg.damageHp,dock:r.docked.host.id,idle:true,reserved:null});
 expect(r.docked.actor?.paid?.price).toBe(cfg.cost);expect(r.docked.actor?.marked).toMatchObject({actor:r.docked.actor?.id,host:r.docked.host.id,slot:0});
 expect(r.pulses).toHaveLength(n);
 if(n){expect(first).toMatchObject({deltaHp:amount,fee,lease:{version:1,docked:[r.docked.actor!.id],reserved:[null]}});
  expect(r.prepared.credits-r.final.credits).toBe(fee*n);
  expect(r.events.repairs.filter(x=>x.type==="start")).toHaveLength(1);
  for(const p of r.pulses)expect([p.deltaHp,p.fee]).toEqual([amount,fee]);
 }else{
  expect(r.events.repairs).toEqual([]);expect(r.final.actor?.dock).toBe(r.docked.host.id);expect(r.final.host.lastSuccess).toBe(false);
 }
 if(hp===cfg.maxHp)expect(r.final.actor).toMatchObject({idle:true,dock:null,tile:[29,29],marked:null});
 if(mode==="default-native-rate-funded-tank")expect(r.pulses.slice(0,4).map(p=>[p.tick,p.clock])).toEqual([[203,14.399999999999999],[219,13.799999999999997],[234,14.199999999999996],[250,13.599999999999994]]);
 console.log("GROUND_DEPOT",JSON.stringify({mode,first,final:r.final,pulses:r.pulses,events:r.events,records:r.records}));
}, mode === "default-underfunded-tank" || mode === "default-exact-bank-tank" ? 30_000 : undefined);
test("actual ordinary paid dry dock waits for legitimate passive income, then whole native pulses",()=>{
 const r=runGroundDepot({mode:"default-income-tank"});
 expect(r.docked).toMatchObject({tick:202,credits:1,actor:{hp:200,dock:1}});
 for(const row of r.rows.slice(202,250))expect(row).toMatchObject({credits:1,actor:{hp:200,dock:r.docked.host.id,id:r.docked.actor!.id}});
 expect(r.pulses.slice(0,2)).toMatchObject([{tick:250,deltaHp:0,fee:-50,credits:51,hp:200},{tick:253,deltaHp:5,fee:2,credits:49,hp:205}]);
 expect(r.final).toMatchObject({credits:61,actor:{hp:300,id:r.docked.actor!.id,dock:null,idle:true}});
 expect(r.events.births[0]).toMatchObject({value:700,paid:true});expect(r.records).toHaveLength(7);
});
for(const v of [
 ...(["legacy","mod","ra2","npatch","phobos","mo"] as const).map(profile=>({mode:"default-funded-tank" as const,profile})),
 {mode:"default-funded-tank",engineerPolicy:"ares-authored"},{mode:"default-funded-tank",engineerPolicy:"ares-skirmish-choice"},
 {mode:"default-discount-tank"},{mode:"default-noncanonical-cost"},{mode:"default-fractional-step"},
 {mode:"default-special-waterbound"},{mode:"default-special-grinding"},{mode:"default-special-absorb"},{mode:"default-special-rawflag"}
] as GroundDepotVariant[])test("held original actual ordinary ground depot unsupported price/profile "+JSON.stringify(v),()=>{
 const r=runGroundDepot(v),fee=v.mode==="default-discount-tank"?1:2;
 expect(r.pulses[0]).toMatchObject({deltaHp:3,fee});expect(r.final.actor?.hp).toBe(300);
 expect(r.docked.actor?.marked).toBeNull();
 if(v.mode==="default-discount-tank")expect(r.events.births[0]).toMatchObject({value:350,paid:true});
});
for(const v of (["legacy","mod","ra2","npatch","phobos","mo"] as const).map(profile=>({mode:"default-underfunded-tank" as const,profile})))
test("held actual alternate-profile partial affordability "+v.profile,()=>{
 const r=runGroundDepot(v);expect(r.pulses).toHaveLength(1);expect(r.pulses[0]).toMatchObject({deltaHp:1,fee:1});
 expect(r.final).toMatchObject({credits:0,actor:{hp:201,dock:r.docked.host.id,marked:null}});
});
for(const [mode,amount,fee,hp] of [["free",10,0,300],["multidock",10,2,300],["custom-rally",10,2,300],["preplaced",10,2,300],
 ["unaffordable-whole-hp",undefined,undefined,200],["affordable-whole-hp",1,2,201]] as const)
test("held actual other service route "+mode,()=>{
 const r=runGroundDepot({mode});expect(r.final.actor?.hp).toBe(hp);
 expect(r.docked.actor?.marked).toBeNull();
 if(amount!==undefined)expect(r.pulses[0]).toMatchObject({deltaHp:amount,fee});else expect(r.pulses).toEqual([]);
 if(mode==="preplaced")expect(r.events.births).toEqual([]);
});
function parsed(r:ReturnType<typeof startGroundDepot>){const p=new Replay();p.unserialize(r.save());return p;}
function stepTo(r:ReturnType<typeof startGroundDepot>,tick:number){while(r.game.currentTick<tick)r.step();}
function hostRow(r:ReturnType<typeof startGroundDepot>){return captureWorldState(r.game).objects.find((o:any)=>o.id===r.depot.id)!;}
for(const [mode,tick,fee,step] of [["default-funded-tank",208,2,5],["funded-fractional",209,2,10],["funded-different-fee",208,16,10],["default-min-fee-tank",208,1,5]] as const)
test("actual selected native integer pulse existing exact clock cold restore "+mode,()=>{
 const v={mode},a=startGroundDepot(v);let b:ReturnType<typeof startGroundDepot>|undefined;
 try{
  a.prepare();stepTo(a,tick);const before=a.read(),world=captureWorldState(a.game),ext=captureExtensionState(a.game),row=hostRow(a);
  const clock=row.core[key] as any;expect(clock).toBeDefined();expect(clock.math).toMatchObject({fee,step,period:9});
  expect(clock.pulse).toMatchObject({fee,amount:step,actor:before.actor!.id,host:before.host.id});
  b=startGroundDepot(v,parsed(a));stepTo(b,tick);
  exact(b.read(),before);exact(captureWorldState(b.game),world);exact(captureExtensionState(b.game),ext);
  for(let i=0;i<600;i++){a.step();b.step();exact(b.read(),a.read());if(a.read().actor!.hp===a.units()[0].healthTrait.maxHitPoints&&a.read().actor!.idle&&!a.read().actor!.dock)break;}
  expect(b.read().actor?.hp).toBe(a.units()[0].healthTrait.maxHitPoints);
 }finally{b?.dispose();a.dispose();}
});
for(const [mode,tick] of [["default-funded-tank",202],["default-underfunded-tank",230],["default-native-rate-funded-tank",250],
 ["default-native-rate-underfunded-tank",250],["default-income-tank",260],["default-exact-bank-tank",220],["near-full",205]] as const)
test("selected marked unqualified active depot phase remains strict held "+mode+" "+tick,()=>{
 const v={mode},a=startGroundDepot(v);let b:ReturnType<typeof startGroundDepot>|undefined;
 try{
  a.prepare();stepTo(a,tick);const before=a.read(),world=captureWorldState(a.game),rec=parsed(a);
  expect(before.actor?.marked).toBeDefined();expect(before.actor?.marked).not.toBeNull();
  expect(hostRow(a).core[key]).toBeUndefined();
  expect(()=>a.restore(world)).toThrow(/unqualified ordinary paid depot/);exact(a.read(),before);
  b=startGroundDepot(v,rec);expect(()=>stepTo(b!,tick)).toThrow(/unqualified ordinary paid depot/);
  exact(b.read(),before);
 }finally{b?.dispose();a.dispose();}
});
for(const mode of ["default-funded-tank","default-native-rate-funded-tank","default-income-tank","funded-different-fee"] as const)
test("selected real settled depot checkpoint and continued readback "+mode,()=>{
 const v={mode},a=startGroundDepot(v);let b:ReturnType<typeof startGroundDepot>|undefined;
 try{
  a.prepare();a.until(()=>a.units()[0].healthTrait.getHitPoints()===a.units()[0].healthTrait.maxHitPoints&&a.units()[0].unitOrderTrait.isIdle()&&!a.read().actor?.dock);
  const tick=a.game.currentTick,before=a.read(),world=captureWorldState(a.game),ext=captureExtensionState(a.game);
  expect(before.actor?.marked).toBeNull();b=startGroundDepot(v,parsed(a));stepTo(b,tick);exact(b.read(),before);
  exact(captureWorldState(b.game),world);exact(captureExtensionState(b.game),ext);for(let i=0;i<30;i++){a.step();b.step();exact(b.read(),a.read());}
 }finally{b?.dispose();a.dispose();}
});
test("actual successful native pulse checkpoint rejects forged fee, amount, owner, clock and omission before mutation",()=>{
 const v={mode:"default-funded-tank"} as const,a=startGroundDepot(v);
 try{
  a.prepare();stepTo(a,208);const before=a.read(),w=captureWorldState(a.game),rec=parsed(a);
  for(const mutate of [(c:any)=>c.math.fee++, (c:any)=>c.pulse.amount++, (c:any)=>c.owner++, (c:any)=>c.cooldownTicks++, (_c:any,row:any)=>delete row.core[key]]){
   const forged=structuredClone(w),row=forged.objects.find((r:any)=>r.id===a.depot.id)!;mutate(row.core[key],row);
   expect(()=>a.restore(forged)).toThrow(/ordinary paid depot/);exact(a.read(),before);
   const bad=Object.assign(new Replay(),rec,{worldState:forged});const b=startGroundDepot(v,bad);
   try{expect(()=>stepTo(b,208)).toThrow(/ordinary paid depot/);exact(b.read(),before);}finally{b.dispose();}
  }
 }finally{a.dispose();}
});
for(const mode of ["default-funded-tank","default-underfunded-tank","default-native-rate-funded-tank","default-income-tank","funded-different-fee","default-discount-tank","default-min-fee-tank"] as const)
test("actual independent recorded ground repair pure replay "+mode,()=>{
 const v={mode},a=startGroundDepot(v);let b:ReturnType<typeof startGroundDepot>|undefined,turns:ReplayTurnManager|undefined;
 try{
  const rows=[a.read()],step=()=>{a.step();rows.push(a.read());};prepareGroundDepot(v,a.game,a.api,a,step);
  while(a.game.currentTick<850){step();const r=a.read();if(r.actor?.hp===a.units()[0].healthTrait.maxHitPoints&&!r.actor?.dock&&r.actor?.idle)break;}
  const tape=new Replay();Object.assign(tape,{gameOpts:a.replay.gameOpts,name:a.replay.name,actionRecords:[...a.replay.actionRecords],eventRecords:[...a.replay.eventRecords],hashCheckpoints:[...a.replay.hashCheckpoints]});
  tape.finish(a.game.currentTick);const read=new Replay();read.unserialize(tape.serialize());
  b=startGroundDepot(v,undefined,true);const f=new ActionFactory();new ActionFactoryReg().register(f,b.game,undefined);
  turns=new ReplayTurnManager(b.game,read,f);turns.init();exact(b.read(),rows[0]);for(let i=1;i<rows.length;i++){turns.doGameTurn(0);exact(b.read(),rows[i]);}
  turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);exact(b.births,a.births);exact(b.damages,a.damages);exact(b.repairs,a.repairs);
 }finally{turns?.dispose();b?.dispose();a.dispose();}
}, mode === "default-underfunded-tank" || mode === "default-discount-tank" ? 30_000 : undefined);
