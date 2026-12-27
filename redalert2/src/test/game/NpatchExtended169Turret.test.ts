import { expect, test } from "bun:test";
import { startOpenTransportScenario } from "@/test/helpers/OpenTransportScenario";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

// The attack command requires the turret to face its target before the shot
// can land. Capture the full per-tick facings, hull positions and hit time.
function trace(hull: number, turret: number | undefined, edition:NpatchEdition = "extended-169") {
    const g = startOpenTransportScenario("default", {npatchEdition:edition,
        overlay:`[VAN]\nROT=${hull}\n${turret === undefined ? "" : "TurretROT=" + turret}`});
    const frames = [];
    try {
        const start = g.read();
        g.attack();
        for(let i=0; i<128; i++) {
            const s=g.step();
            frames.push({facing:s.turret.facing,aim:s.turret.desiredFacing,hull:s.direction,tile:s.tile,hp:s.hp});
            if(s.hp < start.hp) break;
        }
        return frames;
    } finally {g.dispose();}
}

test("#169 vehicle TurretROT=-1 follows hull ROT exactly at two different configured hull rates",()=>{
    for (const rot of [5,17]) {
        const defaultTrace=trace(rot,undefined);
        expect(defaultTrace.at(-1)!.hp).toBeLessThan(100);
        expect(trace(rot,-1)).toEqual(defaultTrace);
    }
}, 30_000);
test("explicit turret rate changes time-to-fire without rotating the hull; non-#169 semantics are separate",()=>{
    const slow=trace(5,undefined), fast=trace(5,17), control=trace(17,undefined);
    expect(fast.at(-1)!.hp).toBeLessThan(100);
    expect(fast.length).toBeLessThan(slow.length);
    expect(fast).toEqual(control);
    expect(fast.every(f=>f.hull===fast[0].hull)).toBe(true);
    expect(trace(5,-1,"none")).not.toEqual(slow);
}, 30_000);
