import { expect,test } from "bun:test";
import { startNpatchScatterScenario } from "@/test/helpers/NpatchScatterScenario";

function trace(...args:Parameters<typeof startNpatchScatterScenario>){
    const g=startNpatchScatterScenario(...args);
    try{
        const initial=g.read();
        expect(initial.impacts).toEqual([]);
        expect(initial.shots).toEqual([]);
        expect(initial.hp).toEqual([2000,2000,2000,2000]);
        g.attack();
        const desired=args[6]?24:12;
        for(let i=0;i<650&&g.read().impacts.length<desired;i++)g.step();
        const after=g.read();
        expect(after.impacts.length).toBe(desired);
        expect(after.hp.some(h=>h<2000)).toBe(true);
        return after;
    }finally{g.dispose();}
}
test("F11 local positive ScatterRadius is equivalent to the same global value for real inaccurate flak impacts",()=>{
    const global=trace("none",undefined,.45);
    const local=trace("extended-169",.45,2);
    expect(local).toEqual(global);
    const defaultWide=trace("extended-169",undefined,2);
    expect(local.impacts.map(e=>e.position)).not.toEqual(defaultWide.impacts.map(e=>e.position));
    expect(local.hp).not.toEqual(defaultWide.hp);
});
test("missing/zero radius and other edition retain the existing global scatter",()=>{
    const reference=trace("none",undefined,2);
    expect(trace("extended-169",0,2)).toEqual(reference);
    expect(trace("extended-169",undefined,2)).toEqual(reference);
    expect(trace("none",.45,2)).toEqual(reference);
    expect(trace("extended-169",-1,2)).toEqual(reference);
});
test("both documented projectile flags are required",()=>{
    expect(trace("extended-169",.45,2,true,false)).toEqual(trace("none",undefined,2,true,false));
    expect(trace("extended-169",.45,2,false,true)).toEqual(trace("none",undefined,2,false,true));
});
test("authored fractional scatter also preserves actual non-invisible arcing offsets",()=>{
    expect(trace("extended-169",.75,2,true,true,"arcing")).toEqual(trace("none",undefined,.75,true,true,"arcing"));
});

test("a second projectile type in the same match keeps the general scatter value",()=>{
    const base=trace("none",undefined,2,true,true,"inviso",true);
    const changed=trace("extended-169",.45,2,true,true,"inviso",true);
    const locations=(state:typeof base, source:string)=>state.impacts.filter(e=>e.source===source)
        .map(e=>({tick:e.tick,tile:e.tile,position:e.position}));
    expect(locations(base,"OTHER").length).toBe(12);
    expect(locations(changed,"OTHER")).toEqual(locations(base,"OTHER"));
    expect(locations(changed,"VAN")).not.toEqual(locations(base,"VAN"));
});
