import {expect,test} from "bun:test";
import {runArmorVersesModes,type Mode} from "../helpers/ArmorVersesModes";
const flags={force:"ForceFire",retaliate:"Retaliate",passive:"PassiveAcquire"} as const;
const modes:Mode[]=["force","retaliate","passive","ordinary"];
for(const enabled of ["force","retaliate","passive"] as const)for(const mode of modes)test("Ares one explicitly enabled zero-verse mode remains independent: "+enabled+" / "+mode,()=>{
    const r=runArmorVersesModes({mode,percent:0,custom:"yes",flagLines:"Versus.magic."+flags[enabled]+"=yes",targetFriendly:enabled==="passive"&&(mode==="force"||mode==="ordinary")});
    console.log("single-mode",enabled,JSON.stringify(r));
    expect(r.observed.multiplier).toBe(0);expect(r.observed.behavior).toEqual({
       forceFire:enabled==="force",retaliate:enabled==="retaliate",passiveAcquire:enabled==="passive"
    });
    // The existing no-mode, ordinary attack route permits explicit
    // ForceFire=yes at zero; this is not changed by the candidate.
    const allowed=mode===enabled||(enabled==="force"&&mode==="ordinary");
    expect(r.shots.filter(s=>s.id===r.ids.probe)).toHaveLength(allowed?1:0);
    expect(r.after.target).toBe(500);expect(r.after.probe).toBe(mode==="retaliate"?480:500);
});
for(const secondaryPercent of [100,0])for(const mode of ["retaliate","ordinary","force"] as const)test("actual admitted secondary retaliation uses its own independent permission: "+secondaryPercent+"% / "+mode,()=>{
    const r=runArmorVersesModes({mode,percent:100,custom:"yes",flagLines:"Versus.magic.Retaliate=no",secondaryPercent,secondaryFlagLines:"Versus.magic.Retaliate=yes"});
    console.log("two-weapons",secondaryPercent,JSON.stringify(r));
    expect(r.observed).toEqual({multiplier:1,behavior:{forceFire:true,retaliate:false,passiveAcquire:true}});
    expect(r.secondaryObserved).toEqual({multiplier:secondaryPercent/100,behavior:{forceFire:secondaryPercent>0,retaliate:true,passiveAcquire:secondaryPercent>2}});
    expect(r.shots.filter(s=>s.id===r.ids.probe).map(s=>s.name)).toEqual([mode==="retaliate"?"Reply":"Measure"]);
    expect(r.after.target).toBe(500-(mode==="retaliate"?30*secondaryPercent/100:100));
    expect(r.after.probe).toBe(mode==="retaliate"?480:500);
});

for(const edition of ["none","extended-169"] as const)test("ordinary 1% primary cannot replace retaliation-eligible secondary in the deferred actual response: "+edition,()=>{
 const r=runArmorVersesModes({edition,mode:"retaliate",percent:1,secondaryPercent:100});
 console.log("ordinary-dual",JSON.stringify(r));
 expect(r.observed).toEqual({multiplier:0.01,behavior:{forceFire:true,retaliate:false,passiveAcquire:false}});
 expect(r.secondaryObserved).toEqual({multiplier:1,behavior:{forceFire:true,retaliate:true,passiveAcquire:true}});
 expect(r.shots.map(s=>s.name)).toEqual(["Signal","Reply"]);expect(r.after.target).toBe(470);expect(r.after.probe).toBe(480);
});
for(const mode of ["passive","retaliate"] as const)test("explicit zero-permission still uses exact B52 line-order semantics under the separately declared Phobos profile: "+mode,()=>{
 const scenario={edition:"none" as const,phobosEdition:"0.4.0.2" as const,mode,percent:0,custom:"yes" as const,flagLines:"Versus.magic."+flags[mode]+"=yes"};
 const a=runArmorVersesModes(scenario),b=runArmorVersesModes({...scenario,flagsFirst:true});
 console.log("zero-phobos",JSON.stringify(a),JSON.stringify(b));
 expect(a.trace).toEqual(b.trace);expect(a.hash).toBe(b.hash);
 for(const r of [a,b]){expect(r.shots.filter(s=>s.id===r.ids.probe)).toHaveLength(1);expect(r.after.target).toBe(500);}
});

for(const mode of modes)test("authored custom zero multiplier with all flags explicitly false remains untargetable: "+mode,()=>{
 const r=runArmorVersesModes({mode,percent:0,custom:"no"});console.log("zero-deny",JSON.stringify(r));
 expect(r.observed).toEqual({multiplier:0,behavior:{forceFire:false,retaliate:false,passiveAcquire:false}});
 expect(r.shots.filter(s=>s.id===r.ids.probe)).toEqual([]);expect(r.after.target).toBe(500);expect(r.after.probe).toBe(mode==="retaliate"?480:500);
});
for(const allow of ["yes","no"] as const)test("positive named armor explicit force-fire permission at a friendly actual unit: "+allow,()=>{
 const r=runArmorVersesModes({mode:"force",percent:100,custom:allow,targetFriendly:true,flagLines:"Versus.magic.ForceFire="+allow});
 console.log("positive-force",allow,JSON.stringify(r));
 expect(r.observed).toEqual({multiplier:1,behavior:{forceFire:allow==="yes",retaliate:true,passiveAcquire:true}});
 expect(r.shots.filter(s=>s.id===r.ids.probe)).toHaveLength(allow==="yes"?1:0);
 expect(r.after.target).toBe(allow==="yes"?400:500);
});

for(const mode of ["force","ordinary"] as const)test("hostile invalid direct attack falls back to the existing move; later actual obstacle shot is passive, not force: "+mode,()=>{
 const r=runArmorVersesModes({mode,percent:0,custom:"yes",flagLines:"Versus.magic.PassiveAcquire=yes",observeTaskPath:true});
 console.log("passive-obstacle",JSON.stringify(r));
 expect(r.explicitCommandValid).toBe(false);
 expect(r.firstCommandTasks?.map(t=>t.type)).toEqual(["MoveTask"]);
 expect(r.shots.filter(s=>s.id===r.ids.probe)).toHaveLength(1);
 expect(r.shotPaths?.[0]?.tick).toBeGreaterThan(11);
 expect(r.shotPaths?.[0]?.path[0].type).toBe("MoveTask");
 expect(r.shotPaths).toHaveLength(1);expect(r.shots[0].tick).toBe(r.shotPaths?.[0].tick);
 const child=r.shotPaths?.[0]?.path[0].children.find(t=>t.type==="AttackTask");
 expect(child?.options?.passive).toBe(true);expect(child?.options?.force??false).toBe(false);
 expect(child?.options?.holdGround).toBe(true);
 expect(r.after.target).toBe(500);
});
for(const secondaryRetaliate of ["yes","no"] as const)test("already eligible primary remains the ordinary first choice despite secondary permission: "+secondaryRetaliate,()=>{
 const r=runArmorVersesModes({mode:"retaliate",percent:100,custom:"yes",flagLines:"Versus.magic.Retaliate=yes",secondaryPercent:100,secondaryFlagLines:"Versus.magic.Retaliate="+secondaryRetaliate});
 console.log("primary-control",JSON.stringify(r));
 expect(r.shots.map(s=>s.name)).toEqual(["Signal","Measure"]);expect(r.after.target).toBe(400);
});
