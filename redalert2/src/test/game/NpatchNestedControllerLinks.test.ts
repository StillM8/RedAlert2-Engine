import {expect,test} from "bun:test";
import {runNestedControllerLinks as run} from "../helpers/NpatchNestedControllerLinks";
test("B62/63 actual nested transport selects outer link endpoint; unloading returns endpoint to inner then the infantry",()=>{
 const r=run();
 console.log("nested proof",JSON.stringify({foot:r.foot,direct:r.direct,nested:r.nested,moved:r.moved,egress:r.egress,released:r.released,final:r.final}));
 expect(r.direct.state.cargo).toEqual([r.foot.state.controller.id]);
 expect(r.nested!.state.outer).toEqual([r.foot.state.host.id]);
 expect(r.nested!.state.subject.linked).toBe(r.foot.state.controller.id);
 expect(r.nested!.render.links).toEqual([r.nested!.render.expected]);
 for(const phase of [r.foot,r.direct,r.moved!,r.egress!,r.released!]) expect(phase.render.links).toEqual([phase.render.expected]);
 expect(r.moved!.render.expected!.source[2]).not.toBe(r.nested!.render.expected!.source[2]);
 expect(r.nested!.render.expected!.source).not.toEqual(r.direct.render.expected!.source);
 expect(r.direct.wrongHost.links).toEqual([]);
 expect(r.nested!.wrongHost.links).toEqual([]);
 expect(r.nested!.deselected.links).toEqual([]);
 expect(r.moved!.render.created).toBe(r.moved!.previous.created);
 expect(r.nested!.enemy.links).toEqual([]);
 expect(r.egress!.emptyOuter.links).toEqual([]);
 expect(r.released!.emptyInner.links).toEqual([]);
 expect(r.final!.render.links).toEqual([]);
 expect(r.final!.state.subject.linked).toBe(null);
});
test("stock rejects linked boarding, and actual unlinked nested cargo never draws a mind link",()=>{
 const stock=run("none");
 expect(stock.foot.render.links).toEqual([stock.foot.render.expected]);
 expect(stock.direct.state.cargo).toEqual([]);
 expect(stock.direct.render.links).toEqual([]);
 for(const edition of ["none","extended-169"] as const){
  const r=run(edition,false);
  expect(r.nested!.state.outer).toEqual([r.foot.state.host.id]);
  expect(r.nested!.render.links).toEqual([]);
 }
});
test("actual nested carrier death releases captured unit and removes the link",()=>{
 const r=run("extended-169",true,true);
 expect(r.nested!.state.subject.linked).toBe(r.foot.state.controller.id);
 expect(r.final!.state.controller.dead).toBe(true);
 expect(r.final!.state.subject.linked).toBe(null);
 expect(r.final!.state.subject.owner).toBe(1);
 expect(r.final!.render.links).toEqual([]);
});

test("a genuinely cloaked acquired subject is visible to its current owner but no enemy receives the nested link",()=>{
 const r=run("extended-169",true,true,true);
 expect(r.foot.state.subject.cloaked).toBe(false);
 expect(r.nested!.state.subject.cloaked).toBe(true);
 expect(r.nested!.render.links).toEqual([r.nested!.render.expected]);
 expect(r.nested!.enemy.links).toEqual([]);
 expect(r.final!.render.links).toEqual([]);
});

test("a controlled subject killed while the rider is nested removes the live effect even with the outer carrier selected",()=>{
 const r=run("extended-169",true,false,false,true);
 expect(r.nested!.render.links).toEqual([r.nested!.render.expected]);
 expect(r.final!.state.subject.dead).toBe(true);
 expect(r.final!.state.controller.dead).toBe(false);
 expect(r.final!.state.outer).toEqual([r.foot.state.host.id]);
 expect(r.final!.state.roster).toEqual([]);
 expect(r.final!.render.links).toEqual([]);
});
