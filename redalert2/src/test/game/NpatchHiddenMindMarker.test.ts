import {expect,test} from "bun:test";
import {runHiddenMindMarker as run} from "../helpers/NpatchHiddenMindMarker";
test("B64 an actual controlled exposed subject has its authored ring, hides it on cloak, restores on fire, then releases",()=>{
 const r=run();
 console.log("marker proof",JSON.stringify(r));
 expect(r.captured.state.controller).toBe(r.controllerId);
 expect(r.captured.state.cloaked).toBe(false);
 expect(r.captured.views.owner.marker).toBe(true);
 expect(r.captured.views.enemy.drawn).toBe(true);
 expect(r.hidden.state.cloaked).toBe(true);
 expect(r.hidden.state.controller).toBe(r.controllerId);
 for(const v of Object.values(r.hidden.views)){expect(v.marker).toBe(false);expect(v.drawn).toBe(false);}
 expect(r.hidden.views.enemy.unitVisible).toBe(false);
 expect(r.hidden.views.owner.unitVisible).toBe(true);
 expect(r.hidden.views.ally.unitVisible).toBe(true);
 expect(r.fired.state.cloaked).toBe(false);
 expect(r.fired.views.owner.marker).toBe(true);
 expect(r.fired.views.enemy.drawn).toBe(true);
 expect(r.rehidden.views.owner.marker).toBe(false);
 expect(r.released.state.owner).toBe("Amber");
 expect(r.released.state.controller).toBe(null);
 expect(r.released.views.owner.marker).toBe(false);
 expect(r.initial.views.owner.marker).toBe(false);
 expect(r.removed).toBe(true);
 expect(r.metrics.created).toBe(2);expect(r.metrics.disposed).toBe(2);
 for(const p of [r.initial,r.captured,r.hidden,r.fired,r.rehidden,r.released])expect(p.presentationOnly).toBe(true);
});
test("stock and absent/none marker controls preserve existing presentation and actual logical capture",()=>{
 for(const [edition,name] of [["none","BenchRing"],["extended-169",""],["extended-169","none"]] as const){
   const r=run(edition,name);
   expect(r.captured.state.controller).toBe(r.controllerId);
   expect(r.hidden.state.cloaked).toBe(true);
   expect(r.captured.views.owner.marker).toBe(false);
   expect(r.fired.views.owner.marker).toBe(false);
   expect(r.metrics.created).toBe(0);
 }
});
test("uncloaked controlled target keeps its marker until genuine controller death even before any cloak",()=>{
 const r=run("extended-169","BenchRing",false);
 expect(r.hidden.state.cloaked).toBe(false);
 expect(r.hidden.views.enemy.drawn).toBe(true);
 expect(r.rehidden.views.owner.marker).toBe(true);
 expect(r.released.state.controller).toBe(null);
 expect(r.released.views.enemy.marker).toBe(false);
 expect(r.metrics.created).toBe(1);expect(r.metrics.disposed).toBe(1);
});

test("actual Ares permanent capture does not receive the authored temporary ring or release on controller death",()=>{
 const r=run("extended-169","BenchRing",false,true);
 expect(r.captured.state.permanent).toBe(true);
 expect(r.captured.state.owner).toBe("Blue");
 expect(r.captured.views.owner.marker).toBe(false);
 expect(r.released.state.controllerDead).toBe(true);
 expect(r.released.state.permanent).toBe(true);
 expect(r.released.state.owner).toBe("Blue");
 expect(r.metrics.created).toBe(0);
});
