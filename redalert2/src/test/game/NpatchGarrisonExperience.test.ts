import {expect,test} from "bun:test";
import {rebindGarrisonExperience,runGarrisonExperience as run} from "../helpers/NpatchGarrisonExperience";
const xp=(r:any)=>r.people.map((p:any)=>p.xp);
test("B66 actual delayed first shot credits its evacuated shooter, not the replacement occupant",()=>{
 const r=run(),[first,other]=r.initial.people.map(p=>p.id);
 expect(r.occupied.roster).toEqual([first,other]);expect(r.fired.shots[0].selected).toBe(first);
 expect(r.fired.projectiles.length).toBe(1);expect(r.switched!.projectiles).toEqual(r.fired.projectiles);
 expect(r.switched!.source).toBe(other);expect(r.switched!.targets[0].dead).toBe(false);
 expect(r.first.deaths[0].current).toBe(other);expect(r.first.deaths[0].source).toBe(r.initial.host);
 expect(r.first.deaths[0].tick).toBeGreaterThan(r.switched!.tick);expect(xp(r.first)).toEqual([{level:1,xp:19},{level:0,xp:0}]);
 expect(r.final.shots.map(s=>s.selected)).toEqual([first,other]);expect(xp(r.final)).toEqual([{level:1,xp:19},{level:1,xp:19}]);
 expect(r.final.deaths.map(d=>[d.source,d.player])).toEqual([[r.initial.host,0],[r.initial.host,0]]);
 expect(r.final.promotions.map(p=>p.id)).toEqual([first,other]);expect(r.final.kills).toBe(2);expect(r.final.losses).toBe(2);
});
test("stock profile does not change existing garrison XP",()=>{
 const r=run({edition:"none"});
 expect(r.first.deaths.length).toBe(1);expect(r.final.deaths.length).toBe(2);
 expect(xp(r.final)).toEqual([{level:0,xp:0},{level:0,xp:0}]);
});

test("same authored weapon name and owned building still bind each emitted shot to its actual entrant",()=>{
 const r=run({sameWeapon:true,neutral:false}),ids=r.initial.people.map(p=>p.id);
 expect(r.final.shots.map(s=>[s.weapon,s.selected])).toEqual([["UrbanShot",ids[0]],["UrbanShot",ids[1]]]);
 expect(xp(r.first)).toEqual([{level:1,xp:19},{level:0,xp:0}]);expect(xp(r.final)).toEqual([{level:1,xp:19},{level:1,xp:19}]);
});
test("stationary actual armed entrant earns both awards, not unarmed or idle garrison occupants",()=>{
 const r=run({switchShooter:false}),id=r.initial.people[0].id;
 expect(r.final.shots.map(s=>s.selected)).toEqual([id,id]);expect(xp(r.final)).toEqual([{level:2,xp:38},{level:0,xp:0}]);
});
test("untrainable firing entrant cannot pass kill credit to a replacement",()=>{
 const r=run({trainable:false});
 expect(xp(r.first)).toEqual([null,{level:0,xp:0}]);expect(xp(r.final)).toEqual([null,{level:1,xp:19}]);
});
test("real death of shooter during projectile flight cannot redirect XP to surviving replacement",()=>{
 const r=run({deadShooter:true});
 expect(r.switched!.people[0].dead).toBe(true);expect(r.switched!.targets[0].dead).toBe(false);
 expect(xp(r.first)).toEqual([{level:0,xp:0},{level:0,xp:0}]);expect(xp(r.final)).toEqual([{level:0,xp:0},{level:1,xp:19}]);
 expect(r.final.kills).toBe(2);expect(r.final.losses).toBe(2);
});
test("ordinary static building primary retains stock credit policy even if its name equals the occupant's weapon",()=>{
 const r=run({staticHost:true,switchShooter:false});
 expect(r.final.deaths.length).toBe(2);expect(xp(r.final)).toEqual([{level:0,xp:0},{level:0,xp:0}]);
 expect(r.final.promotions).toEqual([]);
});
test("real pending B66 projectile provenance affects hash and active restore is explicitly rejected without change",()=>{
 const r=run({activeProbe:true});
 expect(r.probe).toEqual({occupant:r.initial.people[0].id,owner:0,hashChanged:true,rejected:["marker","missing-marker"]});
 expect(xp(r.final)).toEqual([{level:1,xp:19},{level:1,xp:19}]);
});
test("settled actual graph strict snapshot restores first shooter's earned XP and matched second kill",()=>{
 const r=rebindGarrisonExperience();
 expect(r.displaced).toBe(true);expect(r.restored).toBe(true);expect(r.snapshotExact).toBe(true);
 expect(r.source).toEqual(r.rebound);expect(r.left.length).toBeGreaterThan(60);expect(r.right).toEqual(r.left);
 expect(xp(r.rebound.final)).toEqual([{level:1,xp:19},{level:1,xp:19}]);
});
