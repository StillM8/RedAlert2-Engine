import { expect,test } from "bun:test";
import { startNpatchBurstRofScenario } from "@/test/helpers/NpatchBurstRofScenario";

function trace(...args:Parameters<typeof startNpatchBurstRofScenario>){
    const g=startNpatchBurstRofScenario(...args);
    try{
        if(args[1]==="aircraft"){
            g.move();
            for(let i=0;i<120&&!g.read().air;i++)g.step();
            expect(g.read().air).toBe(true);
        }
        const before=g.read();
        g.attack();
        for(let i=0;i<400&&g.read().shots.length<7;i++)g.step();
        const after=g.read();
        expect(after.shots.length).toBe(7);
        expect(after.hp).toBeLessThan(before.hp);
        return {shots:after.shots,intervals:after.shots.slice(1).map((s,i)=>s.tick-after.shots[i].tick),hp:after.hp};
    }finally{g.dispose();}
}
test("F07b: explicit flag uses weapon ROF as each inter-shot interval across ground techno classes",()=>{
    for(const kind of ["vehicle","infantry","building"] as const){
        const result=trace("extended-169",kind,true);
        expect(result.shots.map(s=>s.cooldown)).toEqual(Array(7).fill(12));
        expect(result.intervals).toEqual(Array(6).fill(12));
        expect(result.shots.slice(0,6).map(s=>s.left)).toEqual([4,3,2,1,0,4]);
    }
});
test("same delay as replacing existing four BurstDelay slots with authored ROF",()=>{
    expect(trace("extended-169","vehicle",true)).toEqual(trace("none","vehicle",false,5,12,true));
});
test("off/missing or outside edition preserve explicit authored BurstDelay controls",()=>{
    const reference=trace("none","vehicle",false);
    expect(reference.shots.slice(0,5).map(s=>s.cooldown)).toEqual([2,5,9,4,12]);
    expect(trace("none","vehicle",true)).toEqual(reference);
    expect(trace("extended-169","vehicle",false)).toEqual(reference);
    expect(trace("extended-169","vehicle",undefined)).toEqual(reference);
});
test("Burst=1 leaves its ordinary single-shot cooldown alone",()=>{
    expect(trace("extended-169","vehicle",true,1)).toEqual(trace("none","vehicle",false,1));
    expect(trace("extended-169","aircraft",true,1)).toEqual(trace("none","aircraft",false,1));
});
test("aircraft with authored multi-shot burst uses its selected ROF interval",()=>{
    const result=trace("extended-169","aircraft",true,3,12);
    expect(result.shots.map(s=>s.cooldown)).toEqual(Array(7).fill(12));
    expect(result.shots.slice(0,7).map(s=>s.left)).toEqual([2,1,0,2,1,0,2]);
    expect(result.shots.every(s=>s.zone===1)).toBe(true);
});
test("long authored burst continues equal ROF beyond the four explicitly available delay slots",()=>{
    const result=trace("extended-169","vehicle",true,6,12);
    expect(result.shots.slice(0,6).map(s=>s.left)).toEqual([5,4,3,2,1,0]);
    expect(result.intervals).toEqual(Array(6).fill(12));
});

test("selected secondary weapon's own distinct ROF and burst count become authoritative",()=>{
    const result=trace("extended-169","vehicle",true,5,12,false,true);
    expect(result.shots.every(s=>s.weapon==="TestAlternate")).toBe(true);
    expect(result.shots.map(s=>s.cooldown)).toEqual(Array(7).fill(7));
    expect(result.intervals).toEqual(Array(6).fill(7));
    expect(result.shots.map(s=>s.left)).toEqual([2,1,0,2,1,0,2]);
});

test("authored inter-shot delay remains literal while ordinary ranked recharge keeps its modifier",()=>{
    const result=trace("extended-169","vehicle",true,5,12,false,false,true);
    expect(result.shots.slice(0,5).map(s=>s.cooldown)).toEqual([12,12,12,12,6]);
    expect(result.intervals.slice(0,5)).toEqual([12,12,12,12,6]);
    expect(result).toEqual(trace("none","vehicle",false,5,12,true,false,true));
});
