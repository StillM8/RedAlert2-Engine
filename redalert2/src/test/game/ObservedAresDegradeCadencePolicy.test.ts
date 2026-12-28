import {test,expect} from "bun:test";
import {runLowPowerDegrade,type LowPowerDegradeProbe} from "../helpers/AresLowPowerDegrade";

// Compare authored ordinary match behavior with the documented interval, not wall time.
function observed(name:string,o:LowPowerDegradeProbe){
    const r=runLowPowerDegrade(o);
    console.log("DEGRADE CADENCE POLICY "+name+" "+JSON.stringify(r));
    return r;
}
const authored=(damageDelay?:string)=>({enabled:"yes",percentage:"60%",damageDelay} as const);
for(const [name,value,period,untilTick] of [
    ["minutes-18","0.02",18,120],["minutes-36","0.04",36,120],
    ["truncation-29","0.033",29,120],["one-minute","1",900,1801],
] as const)test("authored minute degradation period "+name,()=>{
    const r=observed(name,{...authored(value),untilTick});
    expect(r.initial.blue.low).toBe(true);expect(r.initial.amber.low).toBe(false);
    const pulses=Math.min(5,Math.floor(untilTick/period));
    const actual=r.damage.filter(e=>e.name==="Blue:ZERO");
    // Standalone engine phase remains first pulse after a full interval.
    // Antares source pins interval conversion, not an independently verified
    // native initial phase. No invalid or sub-base-tick values qualified here.
    expect(actual.map(e=>e.tick)).toEqual(Array.from({length:pulses},(_,i)=>(i+1)*period-1));
    expect(actual.map(e=>e.hp)).toEqual(Array.from({length:pulses},(_,i)=>100-9*(i+1)));
    expect(r.final.subjects["Blue:ZERO"].hp).toBe(100-9*pulses);
    expect(r.final.subjects["Amber:ZERO"].hp).toBe(100);
    expect(r.deaths).toEqual([]);
},30000);

test("standalone omitted timer remains original 15-tick pulse",()=>{
    const a=observed("legacy-omitted",authored()),b=observed("explicit-legacy",authored("0.0167"));
    const pulse=(r:ReturnType<typeof runLowPowerDegrade>)=>r.damage.filter(e=>e.name==="Blue:ZERO").map(e=>e.tick);
    expect(pulse(a)).toEqual([14,29,44,59,74]);expect(pulse(b)).toEqual(pulse(a));
    expect(a.final.subjects).toEqual(b.final.subjects);
},30000);
test("authored interval measured in simulation ticks regardless of lobby speed",()=>{
    const a=observed("speed4",{...authored("0.02"),gameSpeed:4}),b=observed("speed5",{...authored("0.02"),gameSpeed:5});
    expect(a.damage).toEqual(b.damage);
    expect(a.damage.filter(e=>e.name==="Blue:ZERO").map(e=>e.tick)).toEqual([17,35,53,71,89]);
    expect(a.final.subjects).toEqual(b.final.subjects);
},30000);

for(const delay of ["0.02","0.04"] as const)test("actual paid restoration and sale keep the authored timer phase "+delay,()=>{
    const r=observed("paid-"+delay,{...authored(delay),mode:"recovery"});
    const p=r.recovery!,period=Math.trunc(Number(delay)*900);
    expect(p.available).toBe(true);
    expect([p.bankBefore,p.ready,p.placed,p.normal.blue.credits,p.afterSale.tick,p.sellRefund,p.afterSale.blue.credits,p.afterLow.tick])
        .toEqual([2000,84,85,1900,146,50,1950,206]);
    expect([p.normal.blue.power,p.normal.blue.drain,p.normal.blue.low]).toEqual([1000,500,false]);
    expect([p.afterSale.blue.power,p.afterSale.blue.drain,p.afterSale.blue.low]).toEqual([0,500,true]);
    const events=r.damage.filter(e=>e.name==="Blue:WATCH");
    const expected=Array.from({length:Math.floor(206/period)},(_,i)=>(i+1)*period-1).filter(t=>t<84||t>=145);
    expect(events.map(e=>e.tick)).toEqual(expected);
    expect(p.afterNormal.subjects["Blue:WATCH"].hp).toBe(p.normal.subjects["Blue:WATCH"].hp);
    expect(p.afterLow.subjects["Blue:WATCH"].hp).toBe(1000-7*expected.length);
},30000);

test("disabled scope with an authored interval leaves real paid economy and body unchanged",()=>{
    const r=observed("disabled-paid",{enabled:"no",damageDelay:"0.02",mode:"recovery"});
    expect(r.damage).toEqual([]);expect(r.deaths).toEqual([]);
    expect(r.recovery?.afterLow.subjects["Blue:WATCH"].hp).toBe(1000);
    expect([r.recovery?.ready,r.recovery?.placed,r.recovery?.afterSale.tick,r.recovery?.afterSale.blue.credits])
        .toEqual([84,85,146,1950]);
},30000);
