import {test,expect} from "bun:test";
import {runArmorVersesModes,type Mode} from "../helpers/ArmorVersesModes";
const paired=(a:ReturnType<typeof runArmorVersesModes>,b:ReturnType<typeof runArmorVersesModes>)=>{
 expect(a.trace.length).toBe(a.after.tick);expect(a.trace).toEqual(b.trace);expect(a.hash).toBe(b.hash);
 expect(a.shots).toEqual(b.shots);expect(a.hits).toEqual(b.hits);expect(a.after).toEqual(b.after);
};
const modes:Mode[]=["force","retaliate","passive"];
for(const edition of ["none","extended-169"] as const)for(const percent of [0,1,2,3])test(edition+" B67 "+percent+"% authored array: actual force, retaliation and passive acquisition",()=>{
 for(const mode of modes){
   const r=runArmorVersesModes({edition,mode,percent});console.log("array",JSON.stringify(r));
   const allowed=percent>(mode==="force"?0:mode==="retaliate"?1:2);
   expect(r.observed.multiplier).toBe(percent/100);
   expect(r.observed.behavior).toEqual({forceFire:percent>0,retaliate:percent>1,passiveAcquire:percent>2});
   const fires=r.shots.filter(e=>e.id===r.ids.probe);
   expect(fires.length).toBe(allowed?1:0);
   expect(r.after.target).toBe(r.before.target-(allowed?percent:0));
   expect(r.after.probe).toBe(r.before.probe-(mode==="retaliate"?20:0));
 }
});
for(const mode of modes)test("Ares custom zero multiplier, independently enabled targeting flags retain behavior in either key order: "+mode,()=>{
 const a=runArmorVersesModes({mode,percent:0,custom:"yes"}),b=runArmorVersesModes({mode,percent:0,custom:"yes",flagsFirst:true});
 paired(a,b);
 console.log("custom-allow",JSON.stringify(a),JSON.stringify(b));
 for(const r of [a,b]){
   expect(r.observed.multiplier).toBe(0);expect(r.observed.behavior).toEqual({forceFire:true,retaliate:true,passiveAcquire:true});
   expect(r.shots.filter(e=>e.id===r.ids.probe)).toHaveLength(1);expect(r.after.target).toBe(r.before.target);
 }
});
for(const mode of ["retaliate","passive"] as const)test("Ares custom positive multiplier, explicitly disabled targeting flags remain independent in either key order: "+mode,()=>{
 const a=runArmorVersesModes({mode,percent:100,custom:"no"}),b=runArmorVersesModes({mode,percent:100,custom:"no",flagsFirst:true});
 paired(a,b);
 console.log("custom-deny",JSON.stringify(a),JSON.stringify(b));
 for(const r of [a,b]){
   expect(r.observed.multiplier).toBe(1);expect(r.observed.behavior).toEqual({forceFire:false,retaliate:false,passiveAcquire:false});
   expect(r.shots.filter(e=>e.id===r.ids.probe)).toHaveLength(0);expect(r.after.target).toBe(r.before.target);
 }
});

test("Ares actual inherited and literal default custom armor retains default behavior for omitted flags",()=>{
 const inherited=runArmorVersesModes({mode:"retaliate",percent:100,custom:"no",namedOmitted:true,armorDefault:"steel",flagLines:"Versus.magic.Retaliate=no"});
 expect(inherited.observed).toEqual({multiplier:1,behavior:{forceFire:true,retaliate:false,passiveAcquire:true}});
 expect(inherited.shots.map(s=>s.name)).toEqual(["Signal"]);expect(inherited.after.target).toBe(500);
 const literal=runArmorVersesModes({mode:"passive",percent:2,custom:"yes",namedOmitted:true,armorDefault:"2%",flagLines:"Versus.magic.PassiveAcquire=yes"});
 expect(literal.observed).toEqual({multiplier:0.02,behavior:{forceFire:true,retaliate:true,passiveAcquire:true}});
 expect(literal.shots.map(s=>s.name)).toEqual(["Measure"]);expect(literal.after.target).toBe(498);
 console.log("custom-defaults",JSON.stringify(inherited),JSON.stringify(literal));
});
for(const mode of ["retaliate","passive"] as const)test("mixed explicit flags preserve each independently and preserve omitted multiplier-derived defaults: "+mode,()=>{
 const scenario={mode,percent:100,custom:"no" as const,flagLines:"Versus.magic.PassiveAcquire=no\nVersus.magic.Retaliate=yes"};
 const a=runArmorVersesModes(scenario),b=runArmorVersesModes({...scenario,flagsFirst:true});
 for(const r of [a,b]){
   expect(r.observed).toEqual({multiplier:1,behavior:{forceFire:true,retaliate:true,passiveAcquire:false}});
   expect(r.shots.filter(s=>s.id===r.ids.probe)).toHaveLength(mode==="retaliate"?1:0);
   expect(r.after.target).toBe(mode==="retaliate"?400:500);
 }
 paired(a,b);
 console.log("custom-mixed",JSON.stringify(a),JSON.stringify(b));
});

test("actual Ares flag precedence on the separately declared Phobos profile with no #169 opt-in",()=>{
 const scenario={edition:"none" as const,phobosEdition:"0.4.0.2" as const,mode:"retaliate" as const,percent:1,custom:"yes" as const};
 const a=runArmorVersesModes(scenario),b=runArmorVersesModes({...scenario,flagsFirst:true});paired(a,b);
 for(const r of [a,b]){
   expect(r.observed).toEqual({multiplier:0.01,behavior:{forceFire:true,retaliate:true,passiveAcquire:true}});
   expect(r.shots.map(s=>s.name)).toEqual(["Signal","Measure"]);expect(r.after.target).toBe(499);
 }
 console.log("custom-phobos",JSON.stringify(a),JSON.stringify(b));
});
