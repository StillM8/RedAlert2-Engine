import { test,expect } from "bun:test";
import { runLowPowerDegrade,type LowPowerDegradeProbe } from "../helpers/AresLowPowerDegrade";

// These are source-derived acceptance expectations, not assertions tailored
// to the known implementation. Execute on the immutable base before any
// runtime change and retain every actual raw trace, including failures.
function observed(name:string,o:LowPowerDegradeProbe){
    const r=runLowPowerDegrade(o);
    console.log("LOW POWER DEGRADE "+name+" "+JSON.stringify(r));
    return r;
}
const active=(percentage?:string)=>({enabled:"yes",percentage} as const);
for(const [name,percentage,normalHp,consumerHp] of [
    ["fractions","0.6",55,49],["percent","60%",55,49],["default-yellow",undefined,46,49],
] as const)test("actual authored low-power thresholds "+name,()=>{
    const r=observed(name,active(percentage));
    const at=(t:number)=>r.samples.find(s=>s.tick===t)!.subjects;
    expect(r.initial.blue).toMatchObject({power:100,drain:530,low:true,credits:2000});
    expect(r.initial.amber).toMatchObject({power:1100,drain:530,low:false,credits:2000});
    expect(at(14)["Blue:GEN"].hp).toBe(100);expect(at(14)["Blue:LOAD"].hp).toBe(100);
    expect(at(15)["Blue:GEN"].hp).toBe(91);expect(at(15)["Blue:ZERO"].hp).toBe(91);expect(at(15)["Blue:LOAD"].hp).toBe(83);
    const f=r.final.subjects;
    expect(f["Blue:GEN"].hp).toBe(normalHp);expect(f["Blue:ZERO"].hp).toBe(normalHp);
    expect(f["Blue:LOAD"].hp).toBe(consumerHp);
    expect(f["Blue:CUSTOM"].hp).toBe(61);expect(f["Blue:FULL"].hp).toBe(100);expect(f["Blue:ZEROAMT"].hp).toBe(100);
    for(const key of ["Amber:GEN","Amber:LOAD","Amber:ZERO","Amber:CUSTOM"])expect(f[key].hp).toBe(100);
    expect(r.deaths).toEqual([]);expect(r.defeats).toEqual([]);
    expect(r.final.blue.low).toBe(true);expect(r.final.amber.low).toBe(false);
},30000);

test("disabled and absent degradation produce the same stock gameplay trace",()=>{
    const no=observed("disabled",{enabled:"no"}),absent=observed("absent",{});
    expect(no).toEqual(absent);expect(no.damage).toEqual([]);expect(no.deaths).toEqual([]);
    expect(no.final.subjects["Blue:GEN"].hp).toBe(100);
    expect(no.final.subjects["Blue:LOAD"].hp).toBe(100);
},30000);
test("explicit global zero default amounts leave ordinary classes unchanged but not type override",()=>{
    const r=observed("zero-amounts",{enabled:"yes",normal:0,consumer:0,percentage:"60%"});
    for(const key of ["Blue:GEN","Blue:LOAD","Blue:ZERO","Blue:FULL","Blue:ZEROAMT"])expect(r.final.subjects[key].hp).toBe(100);
    expect(r.final.subjects["Blue:CUSTOM"].hp).toBe(61);
},30000);

for(const enabled of ["yes","no"] as const)test("actual paid power restoration then sale "+enabled,()=>{
    const r=observed("purchase-sale-"+enabled,{enabled,mode:"recovery",percentage:"60%"});
    const p=r.recovery!;
    expect(r.initial.blue).toMatchObject({power:0,drain:500,low:true,credits:2000});
    expect(p.available).toBe(true);expect(p.bankBefore).toBe(2000);expect(p.ready).toBeGreaterThan(30);expect(p.placed).toBeGreaterThanOrEqual(p.ready);
    expect(p.normal.blue).toMatchObject({power:1000,drain:500,low:false,credits:1900});
    expect(p.afterNormal.subjects["Blue:WATCH"].hp).toBe(p.normal.subjects["Blue:WATCH"].hp);
    expect(p.afterSale.blue).toMatchObject({power:0,drain:500,low:true,credits:1900+p.sellRefund});
    expect(p.queueSize).toBe(0);
    if(enabled==="yes"){
        expect(p.normal.subjects["Blue:WATCH"].hp).toBeLessThan(1000);
        expect(p.afterLow.subjects["Blue:WATCH"].hp).toBe(p.afterSale.subjects["Blue:WATCH"].hp!-4*7);
    }else{
        expect(p.afterLow.subjects["Blue:WATCH"].hp).toBe(1000);expect(r.damage).toEqual([]);
    }
},30000);

test("omitted global threshold is not an authored zero terminal threshold",()=>{
    const r=observed("frail-default",{enabled:"yes",mode:"death"});
    expect(r.final.subjects["Blue:FRAIL"]).toMatchObject({hp:11,registered:true,owned:true,spawned:true,occupied:true,destroyed:false});
    expect(r.deaths).toEqual([]);expect(r.final.blue.losses).toBe(0);expect(r.defeats).toEqual([]);
},30000);

