import {expect,test} from "bun:test";
import {runApplyDamage,type ApplyDamageProbe} from "../helpers/AresApplyDamage";

// These deliberately hold out-of-scope configurations at their prior
// authored project behavior. They do not certify native special damage.
const cases:readonly [string,ApplyDamageProbe][]=[
 ["particle",{delivery:"instant",route:"particles"}],
 ["wave",{delivery:"travel",route:"sonic"}],
 ["area",{delivery:"instant",route:"area"}],
 ["mixed-npatch",{delivery:"instant",profile:"npatch"}],
 ["mixed-phobos",{delivery:"instant",profile:"phobos"}],
];
for(const [name,params] of cases)test("held ApplyDamage route "+name,()=>{
 const off=runApplyDamage({...params,flag:"no"}),stock=runApplyDamage(params);
 console.log("APPLY_DAMAGE_HELD "+name+" "+JSON.stringify({off,stock}));
 expect(off.live).toEqual(stock.live);expect(off.records).toEqual(stock.records);expect(off.events).toEqual(stock.events);
 for(const r of [off,stock]){
  expect(r.live).toHaveLength(241);expect(r.cold).toEqual(r.live);expect(r.coldEvents).toEqual(r.events);
  expect(r.events.shots.map(s=>s.weapon)).toEqual(["AuthoredProbe","AuthoredControl"]);
  expect(r.events.spawns).toHaveLength(2);expect(r.live.at(-1)!.shooters.map(s=>s.ammo)).toEqual([1,1]);
 }
},20000);

test("unrecognized ordinary ApplyDamage spelling falls back to ordinary prior damage",()=>{
 const invalid=runApplyDamage({delivery:"instant",flag:"off"}),omitted=runApplyDamage({delivery:"instant"});
 console.log("APPLY_DAMAGE_HELD invalid-off "+JSON.stringify({off:invalid,stock:omitted}));
 expect(invalid.live).toEqual(omitted.live);expect(invalid.records).toEqual(omitted.records);
 expect(invalid.events).toEqual(omitted.events);expect(invalid.cold).toEqual(invalid.live);
 expect(invalid.live.at(-1)!.target.hp).toBe(166);
},20000);
