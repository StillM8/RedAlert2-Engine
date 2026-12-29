import {expect,test} from "bun:test";
import {returnStructuresSkirmish as run} from "../helpers/AresReturnStructuresSkirmish";

const checkReturned=(r:any)=>{
    expect(r.defeated).toBe(true);
    expect(r.blueDefeated).toBe(false);
    expect(r.before.TECH.operational).toBe(true);
    expect(r.before.URBAN.occupants).toBe(2);
    expect(r.after.TECH).toMatchObject({alive:true,house:"DistrictA",index:3,operational:false});
    expect(r.after.PLAIN).toMatchObject({alive:true,house:"DistrictB",index:4});
    expect(r.after.URBAN).toMatchObject({alive:true,house:"DistrictB",index:4,occupants:0});
    expect(r.after.VETO.alive).toBe(false);
    expect(r.after.OWNTECH.alive).toBe(false);
    expect(r.after.FOREIGNTECH.alive).toBe(false);
    expect(r.survivingOccupants).toBe(0);
    expect(r.survivingOccupantObjects).toBe(0);
};
test("actual short-game defeat restores distinct same-country authored passive owners; no transfer to default civilian",()=>{
    const r=run("defeat");
    expect(r.roster.filter(p=>p.country==="LocalAuthority").map(p=>[p.house,p.index])).toEqual([["DistrictA",3],["DistrictB",4]]);
    expect(r.initial.TECH.operational).toBe(false);
    expect(r.initial.TECH.house).toBe("DistrictA");
    expect(r.initial.PLAIN.house).toBe("DistrictB");
    expect(r.resigned).toBe(false);
    checkReturned(r);
});
test("the actual remote player's resign action returns captured tech and occupied city structures, kills occupants, destroys original combatant buildings",()=>{
    const r=run("resign");expect(r.resigned).toBe(true);checkReturned(r);
});
test("ordinary default neutral remains a single house and a surviving tech is disabled",()=>{
    const r=run("standard-neutral");
    expect(r.roster.length).toBe(3);
    expect(r.after.TECH).toMatchObject({alive:true,house:"Civilian",index:2,operational:false});
    expect(r.after.PLAIN).toMatchObject({alive:true,house:"Civilian",index:2});
    expect(r.after.URBAN).toMatchObject({alive:true,house:"Civilian",index:2,occupants:0});
    expect(r.after.FOREIGNTECH.alive).toBe(false);
    expect(r.after.OWNTECH.alive).toBe(false);
});
test("explicit Returnable=yes applies when global ReturnStructures=no; explicit no always vetoes",()=>{
    const r=run("default-off");
    expect(r.after.PLAIN).toMatchObject({alive:true,house:"DistrictB"});
    for(const name of ["TECH","URBAN","VETO","OWNTECH","FOREIGNTECH"])expect(r.after[name].alive).toBe(false);
    expect(r.survivingOccupants).toBe(0);
});
test("actual campaign defeat ignores ReturnStructures and Returnable entirely",()=>{
    const r=run("campaign");
    expect(r.defeated).toBe(true);
    expect(r.before.TECH.alive).toBe(true);
    expect(r.before.URBAN.occupants).toBe(2);
    expect(Object.values(r.after).every((o:any)=>!o.alive)).toBe(true);
});
test("unknown original house or a defeated original passive house cannot be guessed or reassigned",()=>{
    for(const mode of ["unknown","original-defeated"] as const) {
        const r=run(mode);
        expect(r.after.TECH.alive).toBe(false);
        expect(r.after.PLAIN).toMatchObject({alive:true,house:"DistrictB"});
        expect(r.after.URBAN).toMatchObject({alive:true,house:"DistrictB",occupants:0});
    }
});
test("occupied fresh strict checkpoint restores deliberately displaced same-country house and hash, rejects out-of-roster provenance, then resigns identically",()=>{
    const r=run("restore");
    expect(r.restored.correct).toBe(3);
    expect(r.restored.displaced).toBe(4);
    expect(r.restored.restored).toBe(3);
    expect(r.restored.hashDisplaced).toBe(true);
    expect(r.restored.hashRestored).toBe(true);
    expect(r.restored.rejected).toBe(true);
    expect(r.restored.displacedWorld.tick).toBe(r.worldBoundary.tick+5);
    expect(r.restored.snapshotExact).toBe(true);
    expect(r.worldBoundary.radar.nextJammerRefreshTick).not.toBe(r.restored.displacedWorld.radar.nextJammerRefreshTick);
    expect(r.restored.restoredWorld).toEqual(r.worldBoundary);
    expect(r.restored.trace).toEqual(r.trace);
    expect(r.restored.after).toEqual(r.after);
    checkReturned(r.restored);
});

test("a third combatant keeps the match open; normal recapture and reoccupation work, evacuation leaves no stale entry task",()=>{
    const r=run("recapture");
    expect(r.after.TECH).toMatchObject({alive:true,house:"DistrictA",operational:false});
    expect(r.afterRecapture.TECH).toMatchObject({alive:true,house:"Indigo",operational:true});
    expect(r.afterRecapture.URBAN).toMatchObject({alive:true,house:"Indigo",occupants:1});
    expect(r.afterExit.URBAN).toMatchObject({alive:true,house:"DistrictB",occupants:0});
    expect(r.egressed).toBe(true);
});
