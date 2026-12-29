import {expect,test} from "bun:test";
import {rebindEngineerMindBuilding,runEngineerMindBuilding as run} from "../helpers/NpatchEngineerMindBuilding";
test("B68 actual temporary control then hostile engineer capture breaks both link endpoints and killing controller cannot undo new ownership",()=>{
 const r=run();const {initial:i,acquired:a,captured:c,final:f}=r;
 expect(a.work.owner).toBe(1);expect(a.work.linked).toBe(i.controller.id);
 expect(a.work.original).toBe(2);expect(a.roster).toEqual([i.work.id]);expect(a.capacity).toBe(true);
 expect(c).toBeDefined();expect(c!.work.owner).toBe(0);expect(c!.captureCount).toBe(1);
 expect(c!.work.linked).toBeNull();expect(c!.work.original).toBeNull();expect(c!.work.permanent).toBe(false);
 expect(c!.roster).toEqual([]);expect(c!.capacity).toBe(false);expect(c!.engineerPresent).toBe(false);
 expect(f!.work.owner).toBe(0);expect(f!.work.linked).toBeNull();expect(f!.controller.present).toBe(false);
 expect(f!.events.filter(e=>e.kind==="owner").map(e=>[e.from,e.to])).toEqual([[2,1],[1,0]]);
 expect(a.power).toEqual([0,100,0]);expect(c!.power).toEqual([100,0,0]);expect(f!.power).toEqual([100,0,0]);
 expect(f!.events.find(e=>e.kind==="destroy").killer).toBe(i.gun);
});
test("controls: stock, immune and absent immunity cannot admit temporary building control",()=>{
 for(const o of [{edition:"none"},{immunity:true},{immunity:"omitted"}] as const){
   const r=run({...o,mode:"acquire-only"});
   expect(r.acquired.work.owner).toBe(2);expect(r.acquired.work.linked).toBeNull();
   expect(r.acquired.roster).toEqual([]);
 }
});

test("ordinary temporary release without engineer still restores previous owner and power",()=>{
 const r=run({mode:"release"});
 expect(r.acquired.roster).toEqual([r.initial.work.id]);
 expect(r.captured!.work.owner).toBe(1);expect(r.captured!.captureCount).toBe(0);
 expect(r.final!.work.owner).toBe(2);expect(r.final!.work.linked).toBeNull();
 expect(r.final!.power).toEqual(r.initial.power);
});
test("damage-only engineer entry must not break active temporary control",()=>{
 const r=run({mode:"damage"});
 expect(r.captured!.work.hp).toBe(150);expect(r.captured!.engineerPresent).toBe(false);
 expect(r.captured!.captureCount).toBe(0);expect(r.captured!.work.owner).toBe(1);
 expect(r.captured!.work.linked).toBe(r.initial.controller.id);expect(r.captured!.roster).toEqual([r.initial.work.id]);
 expect(r.final!.work.owner).toBe(2);expect(r.final!.work.hp).toBe(150);
});
test("freed controller slot accepts a subsequent real ordinary unit and death releases only that unit",()=>{
 const r=run({mode:"reuse"});
 expect(r.reused.work.owner).toBe(0);expect(r.reused.work.linked).toBeNull();
 expect(r.reused.subject.owner).toBe(1);expect(r.reused.roster).toEqual([r.initial.subject.id]);
 expect(r.final!.work.owner).toBe(0);expect(r.final!.subject.owner).toBe(2);expect(r.final!.subject.linked).toBeNull();
});
test("permanent control path remains distinct in either edition, including authored immunity omission",()=>{
 for(const edition of ["extended-169","none"] as const){
  const r=run({edition,immunity:"omitted",permanent:true});
  expect(r.acquired.work.owner).toBe(1);expect(r.acquired.work.permanent).toBe(true);
  expect(r.acquired.work.linked).toBeNull();expect(r.acquired.roster).toEqual([]);
  expect(r.captured!.work.owner).toBe(0);expect(r.captured!.work.permanent).toBe(true);
  expect(r.final!.work.owner).toBe(0);
 }
});

for(const at of ["acquired","captured"] as const)test("strict fresh-instance rebind through real engineer/control lifecycle: "+at,()=>{
 const r=rebindEngineerMindBuilding(at);
 expect(r.displaced).toBe(true);expect(r.restored).toBe(true);expect(r.snapshotExact).toBe(true);
 expect(r.rebound).toEqual(r.source);expect(r.left.length).toBeGreaterThan(20);expect(r.right).toEqual(r.left);
 expect(r.source.final!.work.owner).toBe(0);expect(r.source.final!.work.linked).toBeNull();
});
