import {expect,test} from "bun:test";
import {EngineType} from "@/engine/EngineType";
import {GAME_PROFILES} from "@/engine/GameProfile";
import {mountedYr} from "../helpers/YrOrdinaryPaidNonCrawlingScenario";
import {recordSuppression,resumeSuppression,independentSuppressionFrontier,probeUnderlyingHash,probeStrictDirectResolver,key,type StanceVariant} from "../helpers/YrOrdinarySuppressionStanceScenario";
const copy=(x:any)=>JSON.parse(JSON.stringify(x));
const body=(s:any,id:number)=>s.objects.find((o:any)=>o.id===id);
const rejected=/Invalid or unqualified ordinary suppressed infantry stance checkpoint|Invalid ordinary suppressed infantry stance checkpoint|Invalid extension state|Unsupported extension state/;
const expectedFrontier=(r:any,s:any)=>({tick:s.tick,row:s.row,world:s.world,extension:s.extension,wire:s.wire,move:s.move});
for(const [name,v] of [["explicit crawling move",{crawls:true}],["default crawling move",{}],["idle after real donor Stop",{crawls:true,idle:true}]] as const){
 test("actual normal paid "+name+" records original raw stance and exact later active/settled replay frontiers",()=>{
  const r=recordSuppression(v);expect(r.selected).toBe(true);expect(r.births).toEqual([{id:8,tick:65,paid:true,price:200}]);expect(r.hits.map(h=>h.appliedDamage)).toEqual([16,8]);
  expect(r.snapshots.map(s=>s.tick)).toEqual([96,100,110,123,205]);expect(r.snapshots.map(s=>s.wire.core[key]?.suppression.suppressionTicks??null)).toEqual([28,24,14,1,null]);
  for(const s of r.snapshots){const p=independentSuppressionFrontier(v,r.serial,s.tick);expect(p.wire).toEqual(s.wire);expect(p.move).toEqual(s.move);if(s.tick<124)expect(s.wire.core[key]).toEqual({version:1,actor:8,ownerIndex:0,underlying:0,effective:2,suppression:{version:1,suppressionTicks:124-s.tick,enabled:true}});
   const a=resumeSuppression(v,r.serial,s,"solo"),b=resumeSuppression(v,r.serial,s,"viewer");expect(a.error).toBeUndefined();expect(b.error).toBeUndefined();expect(a.frontier.row).toEqual(s.row);expect(a.frontier.wire).toEqual(s.wire);expect(a.frontier.move).toEqual(s.move);expect(a.rows).toEqual(r.rows.slice(s.tick));expect(b.frontier.row).toEqual(s.row);expect(b.frontier.wire).toEqual(s.wire);expect(b.frontier.move).toEqual(s.move);
  }
  expect(r.rows[123].tick).toBe(124);expect(r.rows[123].underlying).toBe(0);expect(r.rows[123].prone).toBe(false);
 });
}
test("ordinary hash distinguishes deliberately corrupted explicit raw Prone with otherwise same effective stance/timer",()=>{
 const v={crawls:true},r=recordSuppression(v),p=probeUnderlyingHash(v,r.serial,96);expect(p.before.row.underlying).toBe(0);expect(p.corrupt.row.underlying).toBe(2);expect(p.before.row.prone).toBe(p.corrupt.row.prone);expect(p.before.row.suppression).toEqual(p.corrupt.row.suppression);expect(p.ordinaryBefore).not.toBe(p.ordinaryCorrupt);expect(p.before.row.hash).not.toBe(p.corrupt.row.hash);expect(p.corrupt.wire?.core[key]).toBeUndefined();expect(p.refused).toMatch(rejected);expect(p.afterRefusal).toEqual(p.corrupt);expect(p.recovered).toEqual(p.before);
});
test("actual strict direct resolver cannot substitute another object for independently replayed body",()=>{
 const v={crawls:true},r=recordSuppression(v),s=r.snapshots[0],q=probeStrictDirectResolver(v,r.serial,s);expect(q.error).toMatch(rejected);expect(q.after).toEqual(q.before);
});
const forgeries:readonly [string,(w:any,e:any,id:number)=>void][]=[
 ["omit marker",(w,_,id)=>delete body(w,id).core[key]],
 ["forged underlying",(w,_,id)=>body(w,id).core[key].underlying=2],
 ["forged effective",(w,_,id)=>body(w,id).core[key].effective=0],
 ["forged timer",(w,_,id)=>body(w,id).core[key].suppression.suppressionTicks++],
 ["forged enabled",(w,_,id)=>body(w,id).core[key].suppression.enabled=false],
 ["wrong actor",(w,_,id)=>body(w,id).core[key].actor=99],
 ["wrong owner",(w,_,id)=>body(w,id).core[key].ownerIndex=1],
 ["extra field",(w,_,id)=>body(w,id).core[key].fake=true],
 ["wrong core stance",(w,_,id)=>body(w,id).core.stance=0],
 ["changed actual trait timer",(w,_,id)=>body(w,id).traits.find((t:any)=>t.key==="SuppressionTrait").state.suppressionTicks--],
 ["omitted actual world row",(w,_,id)=>w.objects=w.objects.filter((o:any)=>o.id!==id)],
 ["duplicate actual world row",(w,_,id)=>w.objects.push(copy(body(w,id)))],
 ["changed world frontier",w=>w.tick++],
 ["moved actor",(w,_,id)=>body(w,id).position.rx++],
 ["omitted duplicate move row",(_,e,id)=>e.moveStates=e.moveStates.filter((o:any)=>o.objectId!==id)],
 ["extra duplicate move row",(_,e,id)=>e.moveStates.push(copy(e.moveStates.find((o:any)=>o.objectId===id)))],
 ["forged duplicate move row",(_,e,id)=>e.moveStates.find((o:any)=>o.objectId===id).state.speedPenalty=99],
 ["wrong extension version",(_,e)=>e.version=99],
];
test("all malformed or forged raw/effective/timer/complete actor/world/duplicate movement wires fail before either restorer mutates independently recorded frontier",()=>{
 const v={crawls:true},r=recordSuppression(v),s=r.snapshots[0],p=independentSuppressionFrontier(v,r.serial,s.tick);
 for(const [name,change] of forgeries){const w=copy(s.world),e=copy(s.extension);change(w,e,8);for(const kind of ["solo","viewer"] as const){const q=resumeSuppression(v,r.serial,s,kind,{world:w,extension:e});expect(q.error,name+" "+kind).toMatch(rejected);expect(q.frontier,name+" mutated").toEqual(expectedFrontier(r,p));}}
 for(const override of [{world:undefined},{extension:undefined}])for(const kind of ["solo","viewer"] as const){const q=resumeSuppression(v,r.serial,s,kind,override);expect(q.error).toMatch(rejected);expect(q.frontier).toEqual(expectedFrontier(r,p));}
 const pure=resumeSuppression(v,r.serial,s,"viewer",{world:undefined,extension:undefined});expect(pure.error).toBeUndefined();expect(pure.frontier).toEqual(expectedFrontier(r,p));
},30_000);
for(const [name,v] of [["numeric art",{rawCrawls:"0"}],["image alias",{crawls:true,imageAlias:true}],["cyborg",{crawls:true,special:"Cyborg"}],["map image override",{crawls:true,mapImage:true}]] as [string,StanceVariant][]){
 test("unsupported selected derived stance fails closed without reinterpreting saved raw state: "+name,()=>{
  const r=recordSuppression(v),s=r.snapshots[0];expect(r.selected).toBe(true);expect(s.row.underlying).toBe(0);expect(s.row.prone).toBe(true);expect(s.wire.core[key]).toBeUndefined();const q=resumeSuppression(v,r.serial,s,"solo");expect(q.error).toMatch(rejected);expect(q.frontier).toEqual(s);
 });
}
for(const [name,v] of [["unmounted",{crawls:true,profile:null}],["RA2",{crawls:true,profile:{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2}}],["MO",{crawls:true,profile:{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge}}],["NPatch",{crawls:true,npatch:"extended-169"}],["Phobos",{crawls:true,phobos:"0.4.0.2"}],["named mod",{crawls:true,profile:{...mountedYr,activeMod:"named"}}],["non-solo",{crawls:true,nonSolo:true}],["multi-human",{crawls:true,multihuman:true}]] as [string,StanceVariant][]){
 test("alternate scope no new marker/profile admission: "+name,()=>{
  const r=recordSuppression(v),s=r.snapshots[0];expect(r.selected).toBe(false);expect(s.wire.core[key]).toBeUndefined();const p=independentSuppressionFrontier(v,r.serial,s.tick);expect(p.wire).toEqual(s.wire);expect(p.move).toEqual(s.move);
  const w=copy(s.world),id=s.wire.id;body(w,id).core[key]={version:1,actor:id,ownerIndex:0,underlying:0,effective:2,suppression:{version:1,suppressionTicks:28,enabled:true}};const q=resumeSuppression(v,r.serial,s,"solo",{world:w});expect(q.error).toMatch(rejected);expect(q.frontier).toEqual(s);
 });
}
test("genuine explicit deployed stance remains explicit and existing unsupported active task still refuses",()=>{
 const v={crawls:true,deployed:true},r=recordSuppression(v),s=r.snapshots[0],p=independentSuppressionFrontier(v,r.serial,s.tick);expect(s.row.underlying).toBe(3);expect(s.row.stance).toBe(3);expect(s.row.suppressed).toBe(true);expect(s.wire.core[key]).toBeUndefined();expect(p.wire).toEqual(s.wire);const q=resumeSuppression(v,r.serial,s,"solo");expect(q.error).toMatch(/Cannot restore unit order task unclassified-task/);expect(q.frontier.row).toEqual(s.row);
 const settled=r.snapshots.at(-1)!,good=resumeSuppression(v,r.serial,settled,"solo");expect(good.error).toBeUndefined();expect(good.frontier.row).toEqual(settled.row);
});
