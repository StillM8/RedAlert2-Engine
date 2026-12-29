import {expect,test} from "bun:test";
import {runPoweredSensor as run,rebindPoweredSensor as rebind} from "../helpers/NpatchPoweredSensor";
function controls(r:ReturnType<typeof run>){
    expect(r.outside.cloaked).toBe(true);expect(r.outside.at).toEqual([29,24]);expect(r.entry.at).toEqual([25,23]);
    expect(r.low.low).toBe(true);expect(r.low.credits).toBe(1050);expect(r.ready.credits).toBe(950);
    expect(r.restored.low).toBe(false);expect(r.restored.power).toBe(200);expect(r.left.cloaked).toBe(true);
    expect(Object.values(r).every(s=>s.friendly&&s.id===r.outside.id&&s.hp===100)).toBe(true);
}
function powered(r:ReturnType<typeof run>){
    controls(r);expect(r.entry.cloaked).toBe(false);expect(r.low.cloaked).toBe(true);
    expect(r.lowReentry.cloaked).toBe(true);expect(r.ready.cloaked).toBe(true);
    expect(r.restored.cloaked).toBe(false);expect(r.recovered.cloaked).toBe(false);
    const event=r.restored.events.at(-1)!;expect(event.cloaked).toBe(false);expect(event.at).toEqual(r.ready.at);
    expect(event.tick).toBe(r.ready.tick);
}
for(const edition of ["none","extended-169"] as const){
    test(edition+" powered array, real entry, sale and stationary restore",()=>powered(run({edition})));
    test(edition+" unpowered array remains active",()=>{const r=run({edition,powered:false});controls(r);
        for(const phase of [r.entry,r.low,r.lowReentry,r.ready,r.restored])expect(phase.cloaked).toBe(false);
    });
    test(edition+" no SensorArray is not a detector",()=>{const r=run({edition,array:false});controls(r);
        expect(Object.values(r).every(s=>s.cloaked)).toBe(true);
    });
}
test("#169 powered array with zero own drain still depends on house power",()=>powered(run({zeroDrain:true})));
test("retail zero-drain powered array retains historical engine route",()=>{
    const r=run({edition:"none",zeroDrain:true});controls(r);expect(r.lowReentry.cloaked).toBe(false);
});
for(const zeroDrain of [false,true]){
    test("strict extension rebind of low-power stationary cloaked contact, zeroDrain="+zeroDrain,()=>{
        const r=rebind(zeroDrain);expect(r.pre.low).toBe(true);expect(r.pre.cloaked).toBe(true);
        expect(r.post.at).toEqual(r.pre.at);expect(r.post.low).toBe(false);expect(r.post.cloaked).toBe(false);
        expect(r.equal).toBe(true);expect(r.compared).toBe(70);
    });
}
test("#169 zero-drain arrays with explicit Powered=no remain active",()=>{
    const r=run({powered:false,zeroDrain:true});controls(r);expect(r.lowReentry.cloaked).toBe(false);
});
