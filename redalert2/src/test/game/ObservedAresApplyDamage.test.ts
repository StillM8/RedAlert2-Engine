import {expect,test} from "bun:test";
import {runApplyDamage,type ApplyDamageProbe} from "../helpers/AresApplyDamage";

// Source-derived ordinary direct projectile expectations from pinned Antares.
// Actual ordinary behavior, with unchanged controls held against the public base. No native timing
// or special wave/particle/warhead behavior is asserted.
for(const delivery of ["instant","travel"] as const)for(const flag of [undefined,"yes","no"] as const)test(
 `ordinary selected ${delivery} ApplyDamage=${flag??"omitted"}`,()=>{
 const r=runApplyDamage({delivery,flag});
 console.log("APPLY_DAMAGE_WORLD "+delivery+"-"+(flag??"omitted")+" "+JSON.stringify(r));
 expect(r.init).toMatchObject({campaign:false,players:[{name:"Blue",ai:false},{name:"Amber",ai:false}],
  extensions:["none","none"],target:"MARKER",source:"PROBE",control:"CONTROL",authoredFlag:flag??"",
  damage:23,flags:[false,false,false,false],ids:{source:3,control:4,target:5}});
 expect(r.live.map(s=>s.tick)).toEqual(Array.from({length:241},(_,i)=>i));
 expect(r.cold).toEqual(r.live);expect(r.coldEvents).toEqual(r.events);
 if(delivery==="travel"){
  expect([r.history?.resumeTick,r.history?.activeFlight]).toEqual([12,[8]]);
  expect(r.history?.trace).toEqual(r.live);expect(r.history?.events).toEqual(r.events);
 }
 expect(r.records).toEqual([
  {tick:0,player:0,type:8,bytes:[3,0,0,0]},
  {tick:0,player:0,type:9,bytes:[2,4,27,0,22,0,0,5,0,0,0]},
  {tick:120,player:0,type:8,bytes:[4,0,0,0]},
  {tick:120,player:0,type:9,bytes:[2,4,27,0,22,0,0,5,0,0,0]}]);
 expect(r.init.initial.target).toMatchObject({hp:200,projected:200,alive:true,cell:[27,22]});
 expect(r.events.shots.map(s=>[s.tick,s.id,s.weapon,s.ammo,s.cooldown])).toEqual([[0,3,"AuthoredProbe",1,1000],[120,4,"AuthoredControl",1,1000]]);
 expect(r.events.spawns.map(s=>[s.tick,s.id,s.projectile,s.source,s.cell])).toEqual(
  [[0,8,delivery==="instant"?"InstantProbe":"TravelProbe",3,[22,22]],[120,9,"InstantProbe",4,[22,23]]]);
 expect(r.events.deaths).toEqual([]);
 expect(r.live[120].shooters.map(s=>[s.ammo,s.hp,s.cell])).toEqual([[1,200,[22,22]],[2,200,[22,23]]]);
 expect(r.live.at(-1)!.shooters.map(s=>[s.ammo,s.hp,s.cell])).toEqual([[1,200,[22,22]],[1,200,[22,23]]]);
 expect([r.live[120].next,r.live.at(-1)!.next,r.live.at(-1)!.flight.length]).toEqual([9,10,0]);
 if(delivery==="travel"){
  const flight=r.live.filter(s=>s.flight.some(p=>p.id===8));
  expect(flight.map(s=>s.tick)).toEqual(Array.from({length:34},(_,i)=>i+1));
  expect(new Set(flight.flatMap(s=>s.flight.map(p=>p.cell.join(",")))).size).toBeGreaterThan(4);
  expect(flight.every(s=>s.target.hp===200)).toBe(true);
 }else expect(r.live.every(s=>s.flight.length===0)).toBe(true);
 const apply=flag!=="no",before=r.live[120].target,after=r.live.at(-1)!.target;
 const hits=r.events.hits.filter(h=>h.damage>0).map(h=>[h.tick,h.id,h.weapon,h.damage,h.hp]);
 // Native's documented condition zeroes actual conventional damage, not
 // targeting, FireOnce, ammo/ROF, projectile flight or another untagged weapon.
 // The actual finite-flight target projection is a consequence of the engine's
 // existing projected-HP model, not asserted native state.
 expect({launchProjected:r.events.spawns[0].projected,firstHp:before.hp,firstProjected:before.projected,
  finalHp:after.hp,finalProjected:after.projected,hits,alive:after.alive,cell:after.cell}).toEqual({
  launchProjected:apply&&delivery==="travel"?177:200,firstHp:apply?177:200,firstProjected:apply?177:200,
  finalHp:apply?166:189,finalProjected:apply?166:189,
  hits:[...(apply?[[delivery==="travel"?34:0,3,"AuthoredProbe",23,177]]:[]),[120,4,"AuthoredControl",11,apply?166:189]],
  alive:true,cell:[27,22]});
},20000);

test("ordinary opt-out with no player attack order changes no actor, ammunition or body",()=>{
 const r=runApplyDamage({delivery:"travel",flag:"no",noOrder:true});
 console.log("APPLY_DAMAGE_WORLD no-order "+JSON.stringify(r));
 expect(r.records).toEqual([]);expect(r.cold).toEqual(r.live);expect(r.coldEvents).toEqual(r.events);
 expect(r.events).toEqual({shots:[],spawns:[],hits:[],deaths:[],detonations:[]});
 expect(r.live.every(s=>s.target.hp===200&&s.target.projected===200&&s.target.alive&&
  s.shooters.every(x=>x.ammo===2&&x.hp===200)&&s.flight.length===0&&s.next===8)).toBe(true);
},20000);
