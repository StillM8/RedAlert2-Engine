import {EngineType} from "@/engine/EngineType";
import {test,expect} from "bun:test";
import {playLowPower,replayLowPower,type LowPowerCase} from "../helpers/YrOrdinaryLowPower";
function verify(c:LowPowerCase,option:{expectedSpendAt108?:number;readyUpper?:number;expectedCost?:number;expectedLegacyModifier?:number}){
 const r=playLowPower(c),structure=c.kind==="structure",q=structure?"sq":"iq",price=structure?400:option.expectedCost??600;
 expect(r.start.power).toBe(c.power??75);expect(r.start.drain).toBe(c.drain??100);
 expect(r.start.bank).toEqual([2000,2000]);if(option.expectedLegacyModifier!==undefined)expect(r.start.modifier).toBe(option.expectedLegacyModifier);
 expect(r.ready[q].item).toMatchObject({cost:price,spent:price,progress:1});expect(r.final[q].size).toBe(0);
 expect(r.final.bank).toEqual([2000-price,2000]);
 if(structure){expect(r.placed.plant).toMatchObject({hp:200,cost:400,spawned:true,ready:1,owner:"Blue"});expect(r.placed.power).toBe((c.power??75)+25);}
 else{expect(r.births).toEqual([{tick:r.ready.tick,id:r.final.worker!.id,paid:true,cost:price,hp:100}]);expect(r.final.worker).toMatchObject({hp:100,cost:price,spawned:true,owner:"Blue",idle:true});}
 if(option.expectedSpendAt108!==undefined){
  const partial=r.rows.find(row=>row.tick===r.begin+108)![q].item!;
  expect(partial.spent).toBeGreaterThanOrEqual(option.expectedSpendAt108-1);
  expect(partial.spent).toBeLessThanOrEqual(option.expectedSpendAt108);
 }
 if(option.readyUpper!==undefined)expect(r.ready.tick-r.begin).toBeLessThanOrEqual(option.readyUpper);
 expect(replayLowPower(c,r.serial)).toEqual(r.rows);
 return r;
}
test("stock ordinary 75/100 natural low-power paid infantry uses native normalized .75 rather than .5 rate",()=>verify({}, {expectedSpendAt108:200,readyUpper:325,expectedLegacyModifier:0.5}),60000);
test("stock ordinary 75/100 natural low-power paid structure progresses, places, and supplies extra power",()=>verify({kind:"structure"},{expectedSpendAt108:200,readyUpper:217,expectedLegacyModifier:0.5}),60000);
test("full power retains ordinary paid infantry progress",()=>verify({power:100},{expectedSpendAt108:240,readyUpper:271,expectedLegacyModifier:1}),60000);
test("half power reaches unchanged .5 minimum",()=>verify({power:50},{expectedSpendAt108:120,readyUpper:541,expectedLegacyModifier:0.5}),60000);
test("actual hostile generator loss and paid replacement retain partial infantry ticket",()=>{
 const c={kind:"dynamic"} as const,r=playLowPower(c);
 expect(r.start.power).toBe(100);expect(r.beforeLoss.iq.item.spent).toBeGreaterThan(0);
 expect(r.loss).toMatchObject({power:75,drain:100,low:true,aux:{hp:0,spawned:false,destroyed:true}});
 expect(r.hits).toHaveLength(1);expect(r.hits[0]).toMatchObject({target:r.loss.aux.id,hpBefore:100,hpAfter:0,appliedDamage:150});
 expect(r.paid.sq.item).toMatchObject({name:"PLANT",cost:400,spent:400,progress:1});
 expect(r.restored).toMatchObject({power:100,drain:100,low:false,plant:{cost:400,hp:200,ready:1,owner:"Blue"}});
 expect(r.restored.iq.item.spent).toBeGreaterThan(r.loss.iq.item.spent);expect(r.restored.iq.item.spent).toBeLessThan(600);
 expect(r.final.bank).toEqual([1000,2000]);expect(r.births[0]).toMatchObject({paid:true,cost:600,hp:100});
 expect(r.final.tick).toBeLessThan(440);
 expect(replayLowPower(c,r.serial)).toEqual(r.rows);
},60000);

test("actual exact five-eighth normalized rate on ordinary paid infantry",()=>verify({power:125,drain:200},{expectedSpendAt108:150,readyUpper:433,expectedLegacyModifier:0.5}),60000);
test("actual exact seven-eighth normalized rate on ordinary paid infantry",()=>verify({power:175,drain:200},{expectedSpendAt108:240,readyUpper:271,expectedLegacyModifier:0.75}),60000);
const held:[string,LowPowerCase,number,number?][]=[
 ["zero",{power:0},541],
 ["non-binary32 ratio",{power:73},541],
 ["above selected unclamped range",{power:150,drain:160},271],
 ["custom penalty",{penalty:.75},434],
 ["custom min",{min:.25},541],
 ["custom max",{max:.6},541],
 ["invalid max",{max:"invalid"},541],
 ["nondefault max=1",{max:1},541],
 ["authored Ares BuildTime",{authored:true},325],
 ["discount plant",{discount:true},271,300],
 ["country discount",{discountCountry:true},541],
 ["multiple factories",{multi:true},541],
 ["requires powered factory",{factoryPowered:true},541],
 ["unmounted",{profile:null},541],
 ["RA2",{profile:{id:"ra2",engine:EngineType.RedAlert2,activeEngine:EngineType.RedAlert2}},541],
 ["named mod",{profile:{id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge,activeMod:"mental-omega"}},541],
 ["NPatch",{npatch:"extended-169"},541],
 ["Phobos",{phobos:"0.4.0.2"},541],
];
for(const [label,c,ready,expectedCost] of held)test(label+" retains actual legacy paid progress and replay",()=>{
 const r=verify(c,{expectedCost});expect(r.ready.tick).toBe(ready);
},60000);
test("real underfunded low-power infantry stalls then ordinary cancellation refunds every paid credit",()=>{
 const c={underfunded:true},r=playLowPower(c);
 expect(r.start.bank).toEqual([300,300]);expect(r.start.power).toBe(75);
 expect(r.exhausted.iq.item).toMatchObject({cost:600,spent:300,progress:.5});
 expect(r.stalled.iq.item).toEqual(r.exhausted.iq.item);
 expect(r.stalled.bank).toEqual([0,300]);expect(r.final.bank).toEqual([300,300]);
 expect(r.final.iq.size).toBe(0);expect(r.final.worker).toBeNull();expect(r.births).toEqual([]);
 expect(replayLowPower(c,r.serial)).toEqual(r.rows);
},60000);
