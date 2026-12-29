import {test,expect} from "bun:test";
import {runFallImpact as run} from "../helpers/NpatchFallImpact";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
for(const [kind,balloon] of [["aircraft",false],["vehicle",false],["vehicle",true],["infantry",false],["infantry",true]] as const){
    test("B13 existing ground impact route: "+kind+" BalloonHover="+balloon,()=>{
        const r=run("extended-169",kind,balloon),{before,crash:bcrash,death,after}=r;
        expect(before.zone).toBe(ZoneType.Air);expect(before.elevation).toBeGreaterThan(0);expect(before.witnessHp).toBe(100);
        expect(bcrash.present).toBe(true);expect(bcrash.elevation).toBeGreaterThan(0);expect(bcrash.witnessHp).toBe(100);expect(bcrash.impacts).toEqual([]);
        expect(death.destroyed).toBe(true);expect(death.present).toBe(false);expect(death.elevation).toBe(0);expect(death.zone).toBe(ZoneType.Ground);
        expect(after.events.map(e=>e.event)).toEqual(["shot","crash","effect","destroy","witness"]);
        const [shot,crash,effect,destroy,witness]=after.events;
        expect(effect.tick).toBeGreaterThan(crash.tick);expect(crash.tick).toBeGreaterThanOrEqual(shot.tick);
        expect(effect.tick).toBe(destroy.tick);expect(effect.tick).toBe(witness.tick);expect(destroy.attributed).toBe(true);
        expect(death.witnessHp).toBe(80);expect(after.witnessHp).toBe(80);
        expect(after.impacts).toEqual([{tick:effect.tick,elevation:0,cell:death.tile,house:"Amber"}]);
        expect(after.events).toEqual(death.events);expect(after.tick-death.tick).toBe(45);
        expect(run("none",kind,balloon)).toEqual(r);
    });
}
test("ordinary nonlethal real attack does not trigger grounded death damage in any air class",()=>{
    for(const kind of ["vehicle","infantry","aircraft"] as const){
        const r=run("extended-169",kind,false,3);expect(r.before.zone).toBe(ZoneType.Air);
        expect(r.crash).toBeUndefined();expect(r.after.hp).toBe(7);expect(r.after.destroyed).toBe(false);
        expect(r.after.events.map(e=>e.event)).toEqual(["shot"]);expect(r.after.impacts).toEqual([]);expect(r.after.witnessHp).toBe(100);
    }
});
