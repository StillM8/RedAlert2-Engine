import {expect,test} from "bun:test";
import {rebindControllerBoarding,runControllerBoarding as run} from "../helpers/NpatchControllerBoarding";
test("B61 active infantry controller may board, unload, reboard while retaining the actual linked unit; dying as cargo releases it",()=>{
 const r=run();const {initial:i,acquired:a,victimAttempt:v,first:f}=r;
 expect(a.subject.owner).toBe(0);expect(a.subject.linked).toBe(i.controller.id);expect(a.roster).toEqual([i.subject.id]);
 expect(r.controlledCursor).toBe(false);expect(v.cargo).toEqual([]);expect(v.subject.spawned).toBe(true);
 expect(r.cursor).toBe(true);expect(f.cargo).toEqual([i.controller.id]);expect(f.subject.linked).toBe(i.controller.id);
 expect(f.controller.limbo).toBe(true);expect(f.controller.spawned).toBe(false);
 expect(f.subject.owner).toBe(0);expect(f.roster).toEqual([i.subject.id]);
 expect(f.queue).toEqual([]);expect(f.hostWeapon).toBeNull();expect(f.armedPassengers).toBe(0);
 expect(f.shots).toEqual(a.shots);
 expect(r.unloaded!.controller.spawned).toBe(true);expect(r.unloaded!.subject.linked).toBe(i.controller.id);expect(r.reboardCursor).toBe(true);
 expect(r.reboarded!.roster).toEqual([i.subject.id]);expect(r.reboarded!.subject.linked).toBe(i.controller.id);
 expect(r.final!.controller.dead).toBe(true);expect(r.final!.subject.owner).toBe(1);expect(r.final!.subject.linked).toBeNull();
 expect(r.final!.roster).toEqual([]);expect(r.final!.cargo).toEqual([]);expect(r.final!.subject.hp).toBe(60);
 expect(r.final!.events.filter(e=>e.kind==="owner").map(e=>[e.from,e.to])).toEqual([[1,0],[0,1]]);
 expect(r.final!.events.filter(e=>e.kind==="enter").map(e=>e.id)).toEqual([i.controller.id,i.controller.id]);
 expect(r.final!.shots.filter(e=>e.id===i.host.id)).toEqual([]);
});
test("stock rejects actual active controller while an unlinked controller may use transport in either edition",()=>{
 const blocked=run({edition:"none"});
 expect(blocked.cursor).toBe(false);expect(blocked.first.cargo).toEqual([]);expect(blocked.first.roster).toEqual([blocked.initial.subject.id]);
 for(const edition of ["none","extended-169"] as const){
    const r=run({edition,acquire:false});
    expect(r.cursor).toBe(true);expect(r.first.cargo).toEqual([r.initial.controller.id]);expect(r.first.roster).toEqual([]);
    expect(r.final!.subject.owner).toBe(1);
 }
});

test("B61 actual carrier death with surviving controller preserves active link through egress until that controller dies",()=>{
 const r=run({survivor:true}),id=r.initial.controller.id,v=r.initial.subject.id;
 expect(r.carrierKilled!.host.dead).toBe(true);expect(r.carrierKilled!.controller.spawned).toBe(true);
 expect(r.carrierKilled!.subject.owner).toBe(0);expect(r.carrierKilled!.subject.linked).toBe(id);
 expect(r.carrierKilled!.roster).toEqual([v]);expect(r.carrierKilled!.cargo).toEqual([]);
 expect(r.final!.controller.dead).toBe(true);expect(r.final!.subject.owner).toBe(1);expect(r.final!.subject.linked).toBeNull();
});
test("B61 controlled subject death while rider held cleans its reciprocal slot without releasing or reviving another object",()=>{
 const r=run({victimDeath:true});const killed=r.victimKilled;
 expect(killed.subject.dead).toBe(true);expect(killed.controller.limbo).toBe(true);expect(killed.cargo).toEqual([r.initial.controller.id]);
 expect(killed.roster).toEqual([]);expect(r.final!.events.filter(e=>e.kind==="owner").length).toBe(1);
 expect(r.final!.subject.dead).toBe(true);expect(r.final!.roster).toEqual([]);
});
test("closed ground carrier also preserves ordinary on-foot temporary acquisition",()=>{
 const r=run({open:false});
 expect(r.first.cargo).toEqual([r.initial.controller.id]);expect(r.first.subject.linked).toBe(r.initial.controller.id);
 expect(r.reboarded!.roster).toEqual([r.initial.subject.id]);expect(r.final!.subject.owner).toBe(1);
});
test("strict matched replay-backed held graph rejects mismatched carrier/links before restoring and resumes through actual death",()=>{
 const r=rebindControllerBoarding();
 expect(r.displaced).toBe(true);expect(r.restored).toBe(true);expect(r.snapshotExact).toBe(true);
 expect(r.rejected).toEqual(["wrong-carrier","missing-marker","wrong-controller-owner","unreciprocated-target","missing-reciprocal","unrelated-extension","actual-reparent","duplicate-hold","nonspawned-host","foreign-owner"]);
 expect(r.source).toEqual(r.rebound);expect(r.left.length).toBeGreaterThan(60);expect(r.right).toEqual(r.left);
 expect(r.source.final!.subject.owner).toBe(1);expect(r.source.final!.subject.linked).toBeNull();
});
