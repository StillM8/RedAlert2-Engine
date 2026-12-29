import {expect,test} from "bun:test";
import {rebindNestedController} from "../helpers/NpatchNestedControllerCheckpoint";
for(const killCraft of [false,true]){
 test("strict #169 nested controller: "+(killCraft?"destroy the loaded craft":"move, unload both carriers, then release the subject"),()=>{
    const r=rebindNestedController(killCraft);
    expect(r.tick).toBe(180);if(killCraft)expect(r.movingTick).toBe(null);else expect(r.movingTick!).toBeGreaterThan(r.tick);expect(r.displaced).toBe(true);expect(r.restored).toBe(true);expect(r.snapshotExact).toBe(true);
    expect(r.rejected.length).toBe(19);expect(new Set(r.rejected).size).toBe(19);
    expect(r.source).toEqual(r.rebound);expect(r.left.length).toBeGreaterThan(10);expect(r.left).toEqual(r.right);
    expect(r.source.final!.state.subject.owner).toBe(1);expect(r.source.final!.state.subject.linked).toBe(null);
    expect(r.source.final!.state.controller.dead).toBe(true);expect(r.source.final!.render.links).toEqual([]);
    console.log("nested strict",JSON.stringify({killCraft,tick:r.tick,movingTick:r.movingTick,matched:r.left.length,rejected:r.rejected,final:r.source.final!.state.tick}));
 });
}
