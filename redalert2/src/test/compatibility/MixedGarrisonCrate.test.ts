import {expect,test} from "bun:test";
import {runMixedGarrisonCrate} from "../helpers/MixedGarrisonCrate";
for(const mode of ["ordinary","special"] as const)test("same world cold garrison and generated collectible: "+mode,()=>{
    const r=runMixedGarrisonCrate(mode);
    expect(r.paired).toBe(136);expect(r.refusals).toBe(3);expect(r.pickups).toHaveLength(1);expect(r.entered).toEqual([39]);
    expect(r.credits).toBe(mode==="special"?5000:460);expect(r.goal).toEqual([24,26]);expect(r.after).toEqual(r.goal);expect(r.pickups[0].source).toBe(r.actor);expect(r.finalEqual).toBe(true);
},30000);
