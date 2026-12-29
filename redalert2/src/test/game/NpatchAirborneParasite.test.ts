import {expect,test} from "bun:test";
import {runAirborneParasite as run} from "../helpers/NpatchAirborneParasite";
test("B26 a real drone infects a landed helicopter, takes lethal host HP in flight, ejects at the real height and dies only on impact",()=>{
 const r=run();
 console.log("airborne proof",JSON.stringify(r));
 expect(r.initial.host.zone).toBe(r.ground);expect(r.infested.parasite).toBe(r.initial.drone.id);
 expect(r.infested.drone.spawned).toBe(false);expect(r.airborne.host.alt).toBeGreaterThan(0);
 expect(r.ejected!.host.crash).toBe(true);
 expect(r.ejected!.drone.alt).toBe(r.ejected!.host.alt);
 expect(r.ejected!.drone.zone).toBe(r.air);expect(r.ejected!.drone.dead).toBe(false);
 expect(r.ejected!.parasite).toBe(null);
 expect(r.ejected!.drone.tile).toEqual(r.ejected!.host.tile);
 const spawn=r.ejected!.events.find(e=>e.kind==="spawn");
 expect(spawn.drone.alt).toBe(spawn.host.alt);expect(spawn.drone.task).toBe("npatch-169-parasite-fall");
 expect(r.trace.some(s=>s.alt>0&&s.alt<r.ejected!.drone.alt)).toBe(true);
 expect(r.final.drone.dead).toBe(true);expect(r.final.drone.alt).toBe(0);expect(r.final.drone.zone).toBe(r.ground);
 expect(r.final.ownerHasDrone).toBe(false);
 expect(r.final.ledger).toEqual({blueKilled:1,blueLost:1,amberKilled:0,amberLost:1});
 expect(r.trace.map(s=>s.alt)).toEqual(Array.from({length:26},(_,i)=>400-i*16));
 for(const s of r.trace)expect(s.tile).toEqual(r.ejected!.drone.tile);
 expect(r.final.events.find(e=>e.kind==="death"&&e.id===r.initial.host.id).killer).toBe(r.initial.drone.id);
 expect(r.final.events.find(e=>e.kind==="death"&&e.id===r.initial.drone.id).killer).toBe(null);
 expect(r.final.events.filter(e=>e.kind==="death"&&e.id===r.initial.drone.id).length).toBe(1);
});
test("stock actual self-kill ejection still immediately places drone on ground",()=>{
 const r=run("none");
 expect(r.ejected!.host.crash).toBe(true);expect(r.ejected!.host.alt).toBeGreaterThan(0);
 expect(r.ejected!.drone.alt).toBe(0);expect(r.final.drone.dead).toBe(false);
});
test("on-ground actual fatal infestation remains a living ground ejection; unrelated external lethal shooter suppression remains",()=>{
 const r=run("extended-169",false);
 expect(r.initial.host.zone).toBe(r.ground);expect(r.ejected!.drone.alt).toBe(0);
 expect(r.final.drone.dead).toBe(false);expect(r.final.host.dead).toBe(true);
 const x=run("extended-169",true,true);
 expect(x.airborne.host.alt).toBeGreaterThan(0);expect(x.final.host.dead).toBe(true);
 expect(x.final.drone.dead).toBe(true);expect(x.ejected).toBeUndefined();
});

test("real attempted move/stop cannot cancel the fatal fall, and the unqualified strict active-order codec refuses without mutation",()=>{
 const r=run("extended-169",true,false,true);
 expect(r.attempted).toBe(true);expect(r.attemptedStop).toBe(true);
 expect(r.refusal.message).toContain("npatch-169-parasite-fall");
 expect(r.refusal.unchanged).toBe(true);
 expect(r.refusal.state.tasks[0].type).toBe("npatch-169-parasite-fall");
 expect(r.refusal.state.tasks[0].rate).toBe(16);
 expect(r.final.drone.dead).toBe(true);
 expect(r.trace.map(s=>s.alt)).toEqual(Array.from({length:26},(_,i)=>400-i*16));
 expect(r.trace.every(s=>JSON.stringify(s.tile)===JSON.stringify(r.ejected!.drone.tile))).toBe(true);
});
