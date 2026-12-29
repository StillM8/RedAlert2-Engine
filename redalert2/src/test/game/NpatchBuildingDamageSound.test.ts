import {expect,test} from "bun:test";
import {runBuildingDamageSound as run} from "../helpers/NpatchBuildingDamageSound";

test("B65 real exact half-health crossing plays once; next shot below threshold doesn't re-trigger; repair and re-cross does",()=>{
 const r=run();
 console.log("damage proof",JSON.stringify(r));
 expect(r.half!.hp).toBe(75);expect(r.half!.level).toBe(r.levels.Yellow);
 expect(r.half!.damage[0].before).toBe(100);expect(r.half!.damage[0].after).toBe(50);
 expect(r.half!.calls.length).toBe(1);
 expect(r.below!.hp).toBe(73);expect(r.below!.damage[1].before).toBe(50);
 expect(r.below!.calls.length).toBe(1);
 expect(r.repaired!.hp).toBe(77);expect(r.repaired!.level).toBe(r.levels.Green);
 expect(r.repaired!.heals.length).toBe(1);expect(r.repaired!.calls.length).toBe(1);
 expect(r.recross!.hp).toBe(75);expect(r.recross!.calls.length).toBe(2);
 expect(r.red!.hp).toBe(30);expect(r.red!.level).toBe(r.levels.Red);
 expect(r.red!.calls.length).toBe(3);expect(r.belowRed!.damage.at(-1)!.before).toBe(20);expect(r.belowRed!.calls.length).toBe(3);
 expect(r.lethal!.dead).toBe(true);expect(r.lethal!.calls.length).toBe(3);
 expect(r.lethal!.calls.map(c=>c.hp)).toEqual([75,75,30]);
 for(const c of r.lethal!.calls){expect(c.target).toBe(r.initial.id);expect(c.owner).toBe("Blue");expect(c.channel).toBe(r.effectChannel);expect(c.loops).toBe(0);}
});
test("a single actual impact crossing both bands emits one building cue",()=>{
 for(const e of ["extended-169","none"] as const){
  const r=run(e,"building",true);
  expect(r.crossed!.hp).toBe(30);expect(r.crossed!.calls.length).toBe(1);
  const yellow=run(e,"building","yellow");
  expect(yellow.crossed!.hp).toBe(70);expect(yellow.crossed!.level).toBe(yellow.levels.Yellow);expect(yellow.crossed!.calls.length).toBe(1);
 }
});
test("ordinary mobile damage never uses building cue; walls remain excluded",()=>{
 for(const e of ["extended-169","none"] as const)for(const kind of ["unit","wall"] as const){
  const r=run(e,kind);
  expect(r.half!.hp).toBe(75);expect(r.below!.hp).toBe(73);
  expect(r.below!.wall).toBe(kind==="wall");expect(r.below!.calls).toEqual([]);
 }
});
test("stock exact-half path is unchanged, including preexisting reconstructed-boundary duplicate",()=>{
 const r=run("none");
 expect(r.half!.calls.length).toBe(1);expect(r.below!.calls.length).toBe(2);
 expect(r.below!.damage[1].before).toBe(50);
 expect(r.red!.calls.length).toBe(4);expect(r.belowRed!.calls.length).toBe(5);
});
