import {expect,test} from "bun:test";
import {runSabotageOwnership} from "../helpers/NpatchSabotageOwnership";

for(const np of [false,true])for(const ph of [false,true])test(`captured power enhancer in pending order: np=${np} ph=${ph}`,()=>{
    const w=runSabotageOwnership({kind:"capture",edition:np?"extended-169":"none",mixedEnhancer:ph?"0.4.0.2":"none"});
    expect(w.initial.power).toEqual([100,ph?175:100]);
    expect(w.changed.power).toEqual([ph?175:100,100]);expect(w.changed.building.id).toBe(w.initial.building.id);
    expect(w.changed.building.owner).toBe("Blue");expect(w.changed.building.present).toBe(true);expect(w.changed.building.charged).toBe(false);
    expect(w.after.building.id).toBe(w.initial.building.id);expect(w.after.building.present).toBe(np);expect(w.after.building.hp).toBe(np?200:0);
    expect(w.after.power).toEqual([np&&ph?175:100,100]);expect(w.after.events.filter(e=>e.kind==="destroy"&&e.id===w.initial.building.id)).toHaveLength(np?0:1);
    expect(w.activeUnchanged).toBe(true);
});
