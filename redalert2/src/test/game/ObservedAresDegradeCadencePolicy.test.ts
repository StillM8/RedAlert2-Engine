import {test,expect} from "bun:test";
import {runLowPowerDegrade,type LowPowerDegradeProbe} from "../helpers/AresLowPowerDegrade";
import {runAresDegradesCampaign,type DegradesCampaignProbe} from "../helpers/AresDegradesCampaignPolicy";

// Run normal authored matches and a map-backed solo mission to exercise the
// documented interval and House-over-Country policy.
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

// Country policy is independently tested with omitted legacy interval.
for(const [name,o,blue,amber] of [
    ["default",{amberLow:true},55,55],
    ["blue-off",{amberLow:true,blueCountryDegrades:"no"},100,55],
    ["amber-off",{amberLow:true,amberCountryDegrades:"no"},55,100],
    ["both-off",{amberLow:true,blueCountryDegrades:"no",amberCountryDegrades:"no"},100,100],
    ["explicit-yes",{amberLow:true,blueCountryDegrades:"yes",amberCountryDegrades:"yes"},55,55],
] as const)test("ordinary low-power country policy "+name,()=>{
    const r=observed("country-"+name,{...authored(),...o});
    expect([r.initial.blue.low,r.initial.amber.low]).toEqual([true,true]);
    expect([r.final.subjects["Blue:ZERO"].hp,r.final.subjects["Amber:ZERO"].hp]).toEqual([blue,amber]);
    expect(r.deaths).toEqual([]);expect(r.defeats).toEqual([]);
},30000);

test("country opt-out protects actual sole starting construction yard from terminal degradation",()=>{
    const r=observed("country-last-off",{...authored(),mode:"last",frailPercentage:"0",blueCountryDegrades:"no",shortGame:true});
    expect(r.initial.blue.owned).toEqual(["FRAIL"]);expect(r.initial.blue.low).toBe(true);
    expect(r.final.blue.owned).toEqual(["FRAIL"]);expect(r.final.subjects["Blue:FRAIL"].hp).toBe(45);
    expect(r.final.blue.defeated).toBe(false);expect(r.damage).toEqual([]);expect(r.deaths).toEqual([]);
},30000);

test("multiplayer map House flag does not override ordinary country policy",()=>{
    const r=observed("mp-house-ignored",{...authored(),amberLow:true,
        blueCountryDegrades:"yes",amberCountryDegrades:"no",mpHouseDegrades:{blue:"no",amber:"yes"}});
    expect(r.mpHouseProof).toEqual({campaign:false,parsed:[
        {name:"Blue",country:"Indigo",degrades:"no"},{name:"Amber",country:"Ochre",degrades:"yes"}],
        playerMapHouse:[null,null]});
    expect(r.final.subjects["Blue:ZERO"].hp).toBe(55);expect(r.final.subjects["Amber:ZERO"].hp).toBe(100);
},30000);

function mission(name:string,o:DegradesCampaignProbe){
    const r=runAresDegradesCampaign(o);
    console.log("DEGRADE HOUSE POLICY "+name+" "+JSON.stringify(r));
    expect(r.actualCampaign).toBe(true);expect(r.actualSoloCampaign).toBe(true);expect(r.mapCampaign).toBe(true);expect(r.localHouse).toBe("Lead");
    expect(r.tick).toBe(60);
    for(const [house,country,index] of [["Lead","Indigo",0],["District","Indigo",1],["Guard","Ochre",2]] as const){
        expect(r.before[house]).toMatchObject({house,country,houseIndex:index,mapHouse:house,mapCountry:country,
            power:0,drain:100,low:true,hp:100,alive:true,owned:["DEPOT","WATCH"],defeated:false});
        expect(r.after[house].defeated).toBe(false);
    }
    expect(r.deaths).toEqual([]);
    return r;
}
for(const [name,o,expected] of [
    ["default",{},[72,72,72]],
    ["both-overrides",{indigo:"no",ochre:"yes",lead:"yes",guard:"no"},[72,100,100]],
    ["optout-and-default",{lead:"no",guard:"yes"},[100,72,72]],
    ["disabled",{enabled:"no",indigo:"yes",ochre:"yes",lead:"yes",district:"yes",guard:"yes"},[100,100,100]],
] as const)test("actual solo map house precedence "+name,()=>{
    const r=mission(name,o);
    expect([r.after.Lead.hp,r.after.District.hp,r.after.Guard.hp]).toEqual(expected);
    for(const [house,hp] of [["Lead",expected[0]],["District",expected[1]],["Guard",expected[2]]] as const){
        const damage=r.damage.filter(e=>e.house===house);
        expect(damage.map(e=>e.tick)).toEqual(hp===100?[]:[14,29,44,59]);
        expect(damage.every(e=>e.source===null&&e.amount===7)).toBe(true);
    }
},30000);
