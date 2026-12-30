import {expect,test} from "bun:test";
import {runOrdinaryBuildingCrew,type Options,type CrewType,type CrewProfile} from "@/test/helpers/AresOrdinaryBuildingCrew";

// Exact authored normal attack/capture and retained raw rubble diagnostics.
// No owner data, debug state writes, generic rubble restore or native claim.
const run=(options:Options)=>{
 const actual=runOrdinaryBuildingCrew({...options,observeRubble:true});
 const omitted=runOrdinaryBuildingCrew({...options,omitCrewChance:true,observeRubble:true});
 console.log("ARES_CREW_RUBBLE_DIAGNOSTIC "+JSON.stringify({options,actual,omitted}));
 return {actual,omitted};
};
type ProbeResult=ReturnType<typeof runOrdinaryBuildingCrew>;
const witness=(r:ProbeResult,raw:boolean,advanced:boolean,captured:boolean)=>{
 const p=r.rubbleProbe!;
 expect(r.shots).toBe(1);expect(r.deaths).toBe(1);expect(r.sales).toBe(0);expect(r.captures).toBe(captured?1:0);
 expect(p.before).toMatchObject({leaveRubble:raw,advancedRule:advanced,advancedRegistered:advanced,spawned:true,destroyed:false,disposed:false,world:true,occupied:true,ownerRoster:true,owner:captured?"Blue":"Amber"});
 expect(p.before.hp).toBeGreaterThan(0);
 expect(p.fireRows).toHaveLength(1);expect(p.fireRows[0]).toMatchObject({actor:p.gun,weapon:"BenchShot",primary:true});
 expect(p.lethalRows).toHaveLength(1);expect(p.lethalRows[0]).toMatchObject({actor:p.gun,target:p.before.id,hp:0,spawned:true,destroyed:true});
 expect(p.lethalRows[0].tick).toBeGreaterThanOrEqual(p.fireRows[0].tick);
 expect(p.unspawnRows).toHaveLength(1);expect(p.unspawnRows[0]).toMatchObject({id:p.before.id,spawned:false});
 expect(p.after).toMatchObject({id:p.before.id,owner:p.before.owner,hp:0,spawned:false,destroyed:true,disposed:true,world:raw,occupied:raw,ownerRoster:false,crewRegistered:false,advancedRegistered:false});
 if(raw){expect(p.after.snapshotError).toBeNull();expect(p.after.snapshot).toMatchObject({spawned:true,coreSpawned:false,coreDestroyed:true,coreDisposed:true,crewRecordCount:0});}
 if(captured){expect(r.captureRows).toHaveLength(1);expect(r.captureRows[0]).toMatchObject({old:"Amber",owner:"Blue",id:p.before.id});}
};
const basic=(count:number,owner:string)=>Array.from({length:count},()=>({type:"BASIC",owner,owned:true,hp:65,max:65}));
const held=(a:ProbeResult,o:ProbeResult,count:number,owner:string)=>{
 expect(a.rubbleProbe!.before.crewRegistered).toBe(false);expect(a.rubbleProbe!.before.phase).toBeNull();
 expect(o.rubbleProbe!.before.crewRegistered).toBe(false);expect(o.rubbleProbe!.before.phase).toBeNull();
 expect(a.crew).toEqual(basic(count,owner));expect(a.crew).toEqual(o.crew);
 expect(a.rubbleProbe!.rawPrngBefore).toEqual(o.rubbleProbe!.rawPrngBefore);expect(a.rubbleProbe!.rawPrngAfter).toEqual(o.rubbleProbe!.rawPrngAfter);
 expect(a.rubbleProbe!.before.crewPreflight).toBe("pass");expect(o.rubbleProbe!.before.crewPreflight).toBe("pass");
 expect(a.rubbleProbe!.after.crewPreflight).toBe("pass");expect(o.rubbleProbe!.after.crewPreflight).toBe("pass");
};
for(const type of ["technician","engineer"] as CrewType[]){
 for(const mode of ["yes","capture"] as const){
  const captured=mode==="capture",owner=captured?"Blue":"Amber",large=captured;
  test(`documented held raw LeaveRubble ${type}/${mode} keeps legacy crew`,()=>{
   const {actual,omitted}=run({type,mode,large,host:"leave-rubble"});witness(actual,true,false,captured);witness(omitted,true,false,captured);
   held(actual,omitted,captured?4:1,owner);
  },30000);
  test(`no raw rubble ${type}/${mode} preserves ordinary positive crew`,()=>{
   const {actual,omitted}=run({type,mode,large});witness(actual,false,false,captured);witness(omitted,false,false,captured);
   expect(actual.rubbleProbe!.before.crewRegistered).toBe(true);expect(actual.rubbleProbe!.before.phase).toEqual({version:1,phase:captured?"captured":"original"});
   expect(actual.rubbleProbe!.before.crewPreflight).toBe("pass");expect(omitted.rubbleProbe!.before.crewRegistered).toBe(false);
   const name=captured?(type==="technician"?"BLUETECH":"BASIC"):(type==="technician"?"AMBERTECH":"AMBERENG");
   const hp=captured?(type==="technician"?90:65):(type==="technician"?80:70);
   expect(actual.crew).toEqual(Array.from({length:captured?2:1},()=>({type:name,owner,owned:true,hp,max:hp})));
   expect(omitted.crew).toEqual(basic(captured?4:1,owner));
  },30000);
 }
 for(const profile of ["npatch","phobos","mixed"] as CrewProfile[])test(`raw rubble ${type}/${profile} alternate profile stays held`,()=>{
  const {actual,omitted}=run({type,mode:"yes",profile,host:"leave-rubble"});witness(actual,true,false,false);witness(omitted,true,false,false);held(actual,omitted,1,"Amber");
 },30000);
 test(`advanced rubble remove ${type} actual ordinary exclusion remains held`,()=>{
  const {actual,omitted}=run({type,mode:"yes",host:"advanced-rubble"});witness(actual,false,true,false);witness(omitted,false,true,false);held(actual,omitted,1,"Amber");
 },30000);
}
