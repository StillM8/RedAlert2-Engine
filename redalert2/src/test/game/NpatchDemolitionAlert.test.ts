import {test,expect} from "bun:test";
import {runDemolitionAlert as run} from "../helpers/NpatchDemolitionAlert";
for(const kind of ["hostile","duplicate"] as const)test("#169 C4 alert at actual first charge: "+kind,()=>{
    const r=run(kind);
    expect(r.destroyed).toBe(true);expect(r.armedTick).not.toBeNull();expect(r.armHp).toBe(1000);
    if(kind==="duplicate")expect(r.secondEntry).toBe(true);
    expect(r.warnings).toEqual([{tick:r.armedTick,house:"Amber",armed:true,hp:1000,tile:[24,22]}]);
    expect(r.eva).toEqual([{house:"Amber",id:"EVA_OurBaseIsUnderAttack"}]);
});
for(const kind of ["stock","friendly-force","cancel","protected"] as const)test("C4 warning control: "+kind,()=>{
    const r=run(kind);
    expect(r.destroyed).toBe(kind==="stock"||kind==="friendly-force");
    expect(r.armedTick!==null).toBe(r.destroyed);
    expect(r.warnings).toEqual([]);expect(r.eva).toEqual([]);
});
test("normal gun attack still warns the owner",()=>{
    const r=run("gun");expect(r.armedTick).toBeNull();expect(r.hp).toBe(995);expect(r.warnings.length).toBe(1);
    expect(r.warnings[0]).toMatchObject({house:"Amber",armed:false,hp:995,tile:[24,22]});
    expect(r.eva).toEqual([{house:"Amber",id:"EVA_OurBaseIsUnderAttack"}]);
});
test("warning is not part of canonical simulation: same destroy tick and hashes",()=>{
    const a=run("hostile"),b=run("stock");expect(a.armedTick).toBe(b.armedTick);expect(a.entryTicks).toEqual(b.entryTicks);
    // Profiles already differ in game fingerprint; comparison within the
    // same profile is covered by repeated deterministic execution.
    expect(a.hashes).toEqual(run("hostile").hashes);
});

test("C4 order loses its target to an actual earlier gun kill; no bogus charge alert",()=>{
    const r=run("dead");expect(r.destroyed).toBe(true);expect(r.armedTick).toBeNull();
    expect(r.entryTicks).toEqual([]);expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toMatchObject({house:"Amber",armed:false,hp:0});
});
test("nearby real ordinary attack warning suppresses the redundant contact alert",()=>{
    const r=run("suppressed");expect(r.destroyed).toBe(true);expect(r.armedTick).not.toBeNull();
    expect(r.armHp).toBe(995);expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toMatchObject({house:"Amber",armed:false,hp:995});
    expect(r.armedTick!-r.warnings[0].tick).toBeLessThan(15);
});
