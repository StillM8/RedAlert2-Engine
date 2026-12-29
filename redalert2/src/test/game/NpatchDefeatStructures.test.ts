import {expect,test} from "bun:test";
import {returnStructuresSkirmish as run,type ReturnStructureProfile} from "../helpers/AresReturnStructuresSkirmish";
const opts:ReturnStructureProfile={edition:"extended-169",global:"omitted",standard:true,unmarkedPlain:true};
test("B56: actual multiplayer short-game defeat returns engineer tech and urban structures but not ordinary captured buildings",()=>{
    const r=run("defeat",undefined,opts);
    expect(r.defeated).toBe(true); expect(r.resigned).toBe(false);
    expect(r.blueDefeated).toBe(false);expect(r.before.TECH.operational).toBe(true);
    expect(r.before.URBAN.occupants).toBe(2);
    expect(r.after.TECH).toMatchObject({alive:true,house:"Civilian",operational:false});
    expect(r.after.URBAN).toMatchObject({alive:true,house:"Civilian",occupants:0});
    for(const name of ["PLAIN","VETO","OWNTECH","FOREIGNTECH"])expect(r.after[name].alive).toBe(false);
    expect(r.survivingOccupants).toBe(0);expect(r.survivingOccupantObjects).toBe(0);
});
test("B56: named authored passive houses retain distinct identity; explicit Returnable=no still vetoes",()=>{
    const r=run("defeat",undefined,{...opts,standard:false});
    expect(r.after.TECH).toMatchObject({alive:true,house:"DistrictA",index:3,operational:false});
    expect(r.after.URBAN).toMatchObject({alive:true,house:"DistrictB",index:4,occupants:0});
    expect(r.after.VETO.alive).toBe(false);
});
test("controls: unversioned profile, explicit Ares global no, and campaign mode do not get an implicit NPatch return",()=>{
    for(const [mode,profile] of [["defeat",{...opts,edition:"none"}],["defeat",{...opts,global:"no"}],["campaign",opts]] as const){
        const r=run(mode,undefined,profile);
        expect(r.defeated).toBe(true);
        expect(Object.values(r.after).every((o:any)=>!o.alive)).toBe(true);
    }
});

test("B56: settled occupied checkpoint retains exact district provenance and matches lethal defeat after strict fresh-instance rebind",()=>{
    const r=run("restore",undefined,{...opts,standard:false,unmarkedPlain:false,lethal:true});
    expect(r.restored.displaced).toBe(4);expect(r.restored.restored).toBe(3);
    expect(r.restored.hashDisplaced).toBe(true);expect(r.restored.hashRestored).toBe(true);
    expect(r.restored.rejected).toBe(true);expect(r.restored.snapshotExact).toBe(true);
    expect(r.restored.restoredWorld).toEqual(r.worldBoundary);
    expect(r.restored.trace).toEqual(r.trace);expect(r.restored.after).toEqual(r.after);
    expect(r.restored.finalHash).toBe(r.finalHash);expect(r.restored.finalTick).toBe(r.finalTick);
    expect(r.restored.defeated).toBe(true);expect(r.restored.resigned).toBe(false);
    expect(r.after.TECH).toMatchObject({alive:true,house:"DistrictA",operational:false});
    expect(r.after.URBAN).toMatchObject({alive:true,house:"DistrictB",occupants:0});
});
test("B56: origin must be proven and live even with actual defeat",()=>{
    for(const mode of ["unknown","original-defeated"] as const){
        const r=run(mode,undefined,{...opts,standard:false,lethal:true});
        expect(r.resigned).toBe(false);expect(r.defeated).toBe(true);
        expect(r.after.TECH.alive).toBe(false);
        expect(r.after.URBAN).toMatchObject({alive:true,house:"DistrictB",occupants:0});
    }
});
test("B56: omission default is not a resign option; explicit Ares Returnable remains available for both",()=>{
    const r=run("resign",undefined,{...opts,standard:false,unmarkedPlain:false});
    expect(r.resigned).toBe(true);expect(r.after.TECH.alive).toBe(false);
    // The UC building may revert when its last occupant dies in ordinary
    // teardown; B56 does not add a separate resign recovery path.
    expect(r.after.PLAIN).toMatchObject({alive:true,house:"DistrictB"});
    const explicit=run("defeat",undefined,{...opts,global:"no",standard:false,unmarkedPlain:false});
    expect(explicit.after.TECH.alive).toBe(false);
    expect(explicit.after.PLAIN).toMatchObject({alive:true,house:"DistrictB"});
});
