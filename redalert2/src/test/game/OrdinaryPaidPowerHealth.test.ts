import {expect,test} from "bun:test";
import {runOrdinaryPaidPowerHealthScenario,type PowerHealthMode} from "@/test/helpers/OrdinaryPaidPowerHealthScenario";
const scenario=(mode:PowerHealthMode)=>runOrdinaryPaidPowerHealthScenario(mode,expect);

// Check the complete ordinary damage/repair cycles and deterministic repeats
// before evaluating their power/event projections.
test("ordinary paid generator health-scaled output changes before damage and paid repair health events",()=>{
    const r=scenario("positive");expect(scenario("positive")).toEqual(r);
    expect(r.events.filter(e=>e.kind==="health").map(e=>[e.hp,e.nominal,e.power,e.drain])).toEqual([
        [140,105,1105,0],[160,120,1120,0],[180,135,1135,0],[200,150,1150,0]
    ]);
    expect(r.events.map(e=>e.kind)).toEqual(["fire","power","health","damage","power","health","power","health","power","health"]);
},60_000);

test("ordinary paid negative-power building damage and paid repair preserve its authored drain",()=>{
    const r=scenario("negative");expect(scenario("negative")).toEqual(r);
    expect(r.initial).toMatchObject({power:1000,drain:60,nominal:null});
    expect(r.events.filter(e=>e.kind==="health").map(e=>[e.hp,e.power,e.drain])).toEqual([[140,1000,60],[160,1000,60],[180,1000,60],[200,1000,60]]);
    expect(r.events.map(e=>e.kind)).toEqual(["fire","health","damage","health","health","health"]);
},60_000);

test("ordinary lethal enemy hit removes the paid plant from the positive ledger",()=>{
    const r=scenario("lethal");expect(scenario("lethal")).toEqual(r);
    expect(r.initial).toMatchObject({power:1150,drain:0,nominal:150});expect(r.final).toMatchObject({power:1000,drain:0,nominal:null,dead:true,spawned:false});
    expect(r.events.map(e=>e.kind)).toEqual(["fire","health","damage","destroy","power"]);
},60_000);

test("ordinary EMP damage restores the current damaged nominal output when the authored EMP ends",()=>{
    const r=scenario("emp");expect(scenario("emp")).toEqual(r);
    // Preserve existing EMP suppression on the next turn; correct the
    // cached nominal amount at damage and restore that amount at expiry.
    expect(r.damaged).toMatchObject({hp:140,power:1150,emp:true,nominal:105});
    expect(r.empTimeline?.filter(e=>e.emp).every(e=>e.power===1000&&e.nominal===105)).toBe(true);
    expect(r.expired).toMatchObject({hp:140,power:1105,emp:false,nominal:105});
    expect(r.final).toMatchObject({hp:200,power:1150,emp:false,nominal:150,bank:770});
},60_000);


test("one HP hit and paid repair with unchanged rounded generator output emit no duplicate power notification",()=>{
    const r=scenario("rounding");expect(scenario("rounding")).toEqual(r);
    expect(r.events.filter(e=>e.kind==="health").map(e=>[e.hp,e.nominal,e.power])).toEqual([[199,150,1150],[200,150,1150]]);
    expect(r.events.filter(e=>e.kind==="power")).toEqual([]);
},60_000);

test("ordinary enemy engineer captures a damaged paid generator at its current health-scaled contribution",()=>{
    const r=scenario("capture");expect(scenario("capture")).toEqual(r);
    expect(r.damaged).toMatchObject({hp:80,power:1060,nominal:60});
    expect(r.events.filter(e=>e.kind==="power").map(e=>e.power)).toEqual([1060,1000]);
    expect(r.amberPowerEvents?.map(e=>e.power)).toEqual([1060]);
},60_000);

test("normal temporal warp removes the damaged positive ledger entry once and release restores its current health output",()=>{
    const r=scenario("warp");expect(scenario("warp")).toEqual(r);
    expect(r.warped).toMatchObject({hp:140,power:1000,nominal:null,warped:true});
    expect(r.unwarped).toMatchObject({hp:140,power:1105,nominal:105,warped:false});
    expect(r.events.filter(e=>e.kind==="power").map(e=>e.power)).toEqual([1105,1000,1105,1120,1135,1150]);
},60_000);

test("ordinary temporal release of a negative-power consumer preserves the existing authored drain",()=>{
    const r=scenario("warp-negative");expect(scenario("warp-negative")).toEqual(r);
    expect(r.warped).toMatchObject({hp:140,power:1000,drain:60,nominal:null,warped:true});
    expect(r.unwarped).toMatchObject({hp:140,power:1000,drain:60,nominal:null,warped:false});
    expect(r.events.filter(e=>e.kind==="power")).toEqual([]);
},60_000);

test("ordinary temporal warp while still EMP'd never reactivates the producer until EMP expires",()=>{
    const r=scenario("warp-emp");expect(scenario("warp-emp")).toEqual(r);
    expect(r.warped).toMatchObject({hp:140,power:1000,nominal:null,emp:true,warped:true});
    expect(r.unwarped).toMatchObject({hp:140,power:1000,nominal:105,emp:true,warped:false});
    expect(r.expired).toMatchObject({hp:140,power:1105,nominal:105,emp:false});
    expect(r.events.filter(e=>e.kind==="power").map(e=>e.power)).toEqual([1000,1105,1120,1135,1150]);
},60_000);

test("ordinary temporal erasure permanently removes a paid generator without a second ledger removal",()=>{
    const r=scenario("warp-lethal");expect(scenario("warp-lethal")).toEqual(r);
    expect(r.warped).toMatchObject({hp:140,power:1000,nominal:null,warped:true});
    expect(r.final).toMatchObject({hp:0,power:1000,nominal:null,dead:true,spawned:false});
    expect(r.events.filter(e=>e.kind==="power").map(e=>e.power)).toEqual([1105,1000]);
},60_000);

test("ordinary engineer capture after temporal release transfers the restored health-scaled entry exactly once",()=>{
    const r=scenario("warp-capture");expect(scenario("warp-capture")).toEqual(r);
    expect(r.warped).toMatchObject({hp:80,power:1000,nominal:null,warped:true});
    expect(r.unwarped).toMatchObject({hp:80,power:1060,nominal:60,warped:false});
    expect(r.events.filter(e=>e.kind==="power").map(e=>e.power)).toEqual([1060,1000,1060,1000]);
    expect(r.amberPowerEvents?.map(e=>e.power)).toEqual([1060]);
},60_000);

test("neutral engineer-only generator never registers through warp or release and genuine capture admits its full output once",()=>{
    const r=scenario("warp-neutral");expect(scenario("warp-neutral")).toEqual(r);
    for(const item of [r.initial,r.warped,r.unwarped]){
        expect(item).toMatchObject({hp:200,neutral:true,neutralNominal:null,power:1000,amberPower:1000,amberNominal:null});
    }
    expect(r.warped).toMatchObject({warped:true});expect(r.unwarped).toMatchObject({warped:false});
    expect(r.final).toMatchObject({hp:200,neutral:false,neutralNominal:null,power:1000,amberPower:1150,amberNominal:150});
    expect(r.events.filter(e=>e.kind==="power")).toEqual([]);
    expect(r.amberPowerEvents?.map(e=>e.power)).toEqual([1150]);
},60_000);
