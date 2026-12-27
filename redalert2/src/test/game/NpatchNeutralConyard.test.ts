import {expect,test} from "bun:test";
import {rebindNeutralConyard,runNeutralConyard} from "../helpers/NpatchNeutralConyard";
function checkTransfer(r:any,spare:boolean){
 const {initial:i,beforeTransfer:b,transferred:t,held:h,final:f}=r,id=i.hub.id;
 expect(b.queue[0].spent).toBeGreaterThan(1);expect(b.queue[0].spent).toBeLessThan(200);
 expect(i.hub.owner).toBe(0);expect(i.production[0]).toEqual({count:spare?2:1,primary:id});
 expect(i.membership).toEqual([true,false,false]);expect(i.power).toEqual([spare?200:100,0,0]);
 expect(t.flag).toBe(true);expect(t.events).toEqual([{id,from:0,to:2,tick:t.tick-1}]);
 expect(t.hub).toEqual({...i.hub,owner:2,country:"Civilian"});expect(t.membership).toEqual([false,false,true]);
 expect(t.production).toEqual([{count:spare?1:0,primary:spare?i.spare:null},{count:0,primary:null},null]);
 expect(t.power).toEqual([spare?100:0,0,100]);expect(h.membership).toEqual(t.membership);
 expect(h.events).toEqual(t.events);expect(h.production).toEqual(t.production);
 expect(f.credits).toBe(i.credits-200);expect(f.panelIds.length).toBe(1);expect(f.queue).toEqual([]);
 if(spare){
   expect(t.queue[0].spent).toBeGreaterThanOrEqual(b.queue[0].spent);
   expect(h.queue[0].spent).toBeGreaterThan(t.queue[0].spent);expect(h.available).toBe(true);
   expect(f.membership).toEqual(t.membership);expect(f.production).toEqual(t.production);expect(f.power).toEqual([130,0,100]);
 }else{
   expect(t.credits).toBe(i.credits);expect(h.credits).toBe(t.credits);expect(h.available).toBe(false);
   expect(t.queue).toEqual([]);expect(h.queue).toEqual([]);
   const c=r.recaptured;
   expect(c.events).toEqual([...t.events,{id,from:2,to:0,tick:c.tick-5}]);
   expect(c.hub).toEqual(i.hub);expect(c.membership).toEqual(i.membership);
   expect(c.production).toEqual(i.production);expect(c.power).toEqual(i.power);
   expect(c.available).toBe(true);expect(c.credits).toBe(i.credits);
   expect(c.engineerPresent).toBe(false);expect(f.power).toEqual([130,0,0]);
 }
}
test("B60: timer-triggered neutral conyard removes only the old factory, refunds the partial order, permits real recapture and fresh paid placement",()=>{
 checkTransfer(runNeutralConyard("extended-169"),false);
});
test("B60: a surviving second yard succeeds as primary heir without forfeiting the existing valid paid order",()=>{
 checkTransfer(runNeutralConyard("extended-169",true),true);
});
test("control: stock profile already supports equivalent transfer, while unresolved scripted recipient changes nothing",()=>{
 checkTransfer(runNeutralConyard("none"),false);
 const r=runNeutralConyard("extended-169",false,"NonexistentHouse");
 expect(r.transferred.flag).toBe(true);expect(r.transferred.events).toEqual([]);
 expect(r.transferred.hub).toEqual(r.initial.hub);expect(r.transferred.production).toEqual(r.initial.production);
 expect(r.transferred.power).toEqual(r.initial.power);expect(r.held.queue[0].spent).toBeGreaterThan(r.transferred.queue[0].spent);
});
for(const spare of [false,true])test("B60: strict new-instance checkpoint in neutral ownership, spare="+spare,()=>{
 const r=rebindNeutralConyard(spare);
 expect(r.displaced).toBe(true);expect(r.restored).toBe(true);expect(r.snapshotExact).toBe(true);
 expect(r.rebound).toEqual(r.source);expect(r.left.length).toBeGreaterThan(20);expect(r.right).toEqual(r.left);
 checkTransfer(r.source,spare);
});
