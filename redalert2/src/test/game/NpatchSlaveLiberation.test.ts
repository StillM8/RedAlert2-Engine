import {expect,test} from "bun:test";
import {rebindSlaveLiberation,runSlaveLiberation as run} from "../helpers/NpatchSlaveLiberation";
function check(r:any,owner:number,weapon=false){
 const {initial:i,contact:c,final:f}=r;
 expect(i.workerCounts).toEqual([0,2,0,0]);expect(i.miner).toMatchObject({owner:1,hp:200,present:true});
 expect(i.events).toEqual([]);expect(i.workers.length).toBe(2);
 expect(c.miner).toEqual({...i.miner,hp:0,present:false});
 const membership=[0,1,2,3].map(n=>n===owner);
 const workers=i.workers.map((o:any)=>({...o,owner,membership}));
 expect(c.workers).toEqual(workers);expect(f.workers).toEqual(workers);
 expect(c.workerCounts).toEqual(membership.map(x=>x?2:0));expect(f.workerCounts).toEqual(c.workerCounts);
 const deathTick=c.tick-1;
 expect(c.events).toEqual([...workers.map((o:any)=>({kind:"owner",id:o.id,from:1,to:owner,tick:deathTick})),
 {kind:"destroy",id:i.miner.id,player:owner,weapon:weapon?"Probe":null,source:weapon?i.gun:null,tick:deathTick}]);
 expect(f.events).toEqual(c.events);expect(f.kills).toEqual([0,1,2].map(n=>n===owner?1:0));expect(f.amberLosses).toBe(1);
 expect(c.warheads).toEqual([{owner,tick:deathTick}]);
 expect(c.shots).toEqual(weapon?[{id:i.gun,weapon:"Probe",tick:deathTick}]:[]);
}
for(const mode of ["storm","dominator"] as const){
 test("B94 actual "+mode+" destroys deployed miner and frees both untouched workers to caster, not passive house",()=>check(run({mode}),0));
 test("B94 remote allied caster receives liberated worker ownership even though local player is another house: "+mode,()=>check(run({mode,caster:"Azure"}),2));
 test("unversioned control already supports "+mode+" liberation",()=>check(run({mode,edition:"none"}),0));
}
test("ordinary lethal gun control keeps actual attacker object, owner and worker ledger",()=>check(run({mode:"weapon"}),0,true));
test("nonlethal blast changes miner health but cannot liberate surviving workers",()=>{
 const r=run({mode:"nonlethal"});
 expect(r.contact.miner).toMatchObject({owner:1,present:true,hp:180});
 expect(r.final.workers).toEqual(r.initial.workers);expect(r.final.workerCounts).toEqual([0,2,0,0]);
 expect(r.final.events).toEqual([]);expect(r.final.kills).toEqual([0,0,0]);expect(r.final.amberLosses).toBe(0);
 expect(r.contact.warheads).toEqual([{owner:0,tick:r.contact.tick-1}]);
});
for(const [at,mode] of [["initial","storm"],["contact","storm"],["initial","dominator"],["contact","dominator"]] as const)test("matched-roster strict independent rebind "+mode+" "+at,()=>{
 const r=rebindSlaveLiberation(at,mode);
 expect(r.displaced).toBe(true);expect(r.restored).toBe(true);expect(r.snapshotExact).toBe(true);
 expect(r.source).toEqual(r.rebound);expect(r.left.length).toBeGreaterThanOrEqual(45);expect(r.right).toEqual(r.left);
 check(r.source,0);
});
