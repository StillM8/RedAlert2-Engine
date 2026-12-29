import { expect, test } from "bun:test";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { startNpatchAircraftDeathScenario } from "@/test/helpers/NpatchAircraftDeathScenario";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

function trace(edition:NpatchEdition,explodes?:boolean,hit=25,airborne=true){
    const g=startNpatchAircraftDeathScenario(edition,explodes,hit,airborne);
    try {
        const before=g.read();
        g.attack();
        for(let i=0;i<180&&!g.read().destroyed;i++)g.step();
        return {before,after:g.read()};
    }finally{g.dispose();}
}
test("F19 Explodes=yes destroys airborne aircraft immediately at positive elevation, with one destruction effect",()=>{
    const {before,after}=trace("extended-169",true);
    expect(before.zone).toBe(ZoneType.Air);
    expect(before.elevation).toBeGreaterThan(0);
    expect(after.destroyed).toBe(true);
    expect(after.present).toBe(false);
    expect(after.events.map(e=>e.event)).toEqual(["shot","effect","destroy"]);
    const [hit,effect,death]=after.events;
    expect(death.tick).toBe(hit.tick);
    expect(effect.tick).toBe(hit.tick);
    expect(death.elevation).toBeGreaterThan(0);
    expect(death.zone).toBe(ZoneType.Air);
    expect(death.crashing).toBe(false);
    expect(death.attributed).toBe(true);
});
test("omitted/no or non-#169 flags retain normal airborne falling wreck lifecycle",()=>{
    for(const [edition,flag] of [["extended-169",undefined],["extended-169",false],["none",true]] as const){
        const {before,after}=trace(edition,flag);
        expect(before.zone).toBe(ZoneType.Air);
        expect(after.destroyed).toBe(true);
        expect(after.events.map(e=>e.event)).toEqual(["shot","crash","effect","destroy"]);
        const [hit,crash,,death]=after.events;
        expect(crash.elevation).toBeGreaterThan(0);
        expect(death.tick).toBeGreaterThan(hit.tick);
        expect(death.elevation).toBe(0);
        expect(death.attributed).toBe(true);
    }
});
test("nonlethal hit leaves opted-in aircraft alive after an airborne impact",()=>{
    const {before,after}=trace("extended-169",true,3);
    expect(before.hp).toBe(10);
    expect(after.hp).toBe(7);
    expect(after.events[0].zone).toBe(ZoneType.Air);
    expect(after.events[0].elevation).toBeGreaterThan(0);
    expect(after.destroyed).toBe(false);
    expect(after.events.map(e=>e.event)).toEqual(["shot"]);
});
test("landed aircraft retain their ordinary destruction route",()=>{
    const enabled=trace("extended-169",true,25,false),vanilla=trace("none",true,25,false);
    expect(enabled.before.zone).toBe(ZoneType.Ground);
    expect(enabled.after.destroyed).toBe(true);
    expect(enabled.after.events).toEqual(vanilla.after.events);
});
