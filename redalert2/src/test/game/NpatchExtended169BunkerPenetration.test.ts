import { expect,test } from "bun:test";
import { startNpatchBunkerPenetrationScenario } from "@/test/helpers/NpatchBunkerPenetrationScenario";

function strike(...args:Parameters<typeof startNpatchBunkerPenetrationScenario>){
    const g=startNpatchBunkerPenetrationScenario(...args);
    try{
        const before=g.read();
        expect(before.hp).toBe(1000);
        expect(before.occupants).toEqual(before.entryIds);
        expect(before.alive).toEqual(before.entryIds);
        g.attack();
        for(let i=0;i<120&&!g.read().shots.length;i++)g.step();
        const after=g.read();
        expect(after.shots.length).toBe(1);
        return {before,after};
    }finally{g.dispose();}
}
test("F23 penetration strictly above protection kills the last genuine entrant only",()=>{
    const {before,after}=strike("extended-169",3,4);
    expect(after.hp).toBe(995);
    expect(after.occupants).toEqual(before.entryIds.slice(0,2));
    expect(after.alive).toEqual(after.occupants);
    expect(after.ownerLedger).toEqual(after.occupants);
    expect(after.deaths).toEqual([{id:before.entryIds[2],tick:after.shots[0],attributed:true}]);
});
test("negative penetration beyond threshold clears all occupants while structure survives",()=>{
    const {before,after}=strike("extended-169",3,-4);
    expect(after.hp).toBe(995);
    expect(after.occupants).toEqual([]);
    expect(after.alive).toEqual([]);
    expect(after.ownerLedger).toEqual([]);
    expect(after.deaths.map(d=>d.id).sort()).toEqual(before.entryIds.slice().sort());
    expect(after.deaths.every(d=>d.attributed)).toBe(true);
});
test("equal/lower absolute penetration, zero defaults and out-of-edition preserve garrison",()=>{
    for(const args of [
        ["extended-169",3,3],["extended-169",3,-3],["extended-169",3,2],
        ["extended-169",undefined,undefined],["none",3,4],["none",3,-4],
    ] as const){
        const {before,after}=strike(...args);
        expect(after.hp).toBe(995);
        expect(after.occupants).toEqual(before.entryIds);
        expect(after.deaths).toEqual([]);
    }
});
test("negative building protection lets an ordinary unflagged hit penetrate one occupant",()=>{
    const {before,after}=strike("extended-169",-1,undefined);
    expect(after.occupants).toEqual(before.entryIds.slice(0,2));
    expect(after.deaths.length).toBe(1);
});
test("Bio Reactor energy occupants are excluded",()=>{
    const {before,after}=strike("extended-169",1,-5,true);
    expect(before.batteryPower).toBeGreaterThan(0);
    expect(after.occupants).toEqual(before.entryIds);
    expect(after.alive).toEqual(before.entryIds);
    expect(after.hp).toBe(995);
});
test("area damage may penetrate several eligible occupied building cells; hostile mask prevents it",()=>{
    const {after}=strike("extended-169",3,4,false,true);
    expect(after.hp).toBeLessThan(995);
    expect(after.deaths.map(d=>d.id)).toEqual(after.entryIds.slice().reverse());
    expect(after.occupants).toEqual([]);
    const mask=strike("extended-169",3,4,false,false,true);
    expect(mask.after.hp).toBe(1000);
    expect(mask.after.occupants).toEqual(mask.before.entryIds);
    expect(mask.after.deaths).toEqual([]);
});

test("a genuinely claimed neutral garrison returns to its prior owner when its final occupant is killed",()=>{
    const {before,after}=strike("extended-169",3,-4,false,false,false,true);
    expect(before.originalNeutral).toBe(true);
    expect(before.owner).toBe("Amber");
    expect(before.temporary).toBe(true);
    expect(after.occupants).toEqual([]);
    expect(after.temporary).toBe(false);
    expect(after.owner).toBe(before.originalOwner);
    expect(after.hp).toBe(995);
});


test("ordinary external armor effect, shield-absorbed hit, and legacy status-only pulse keep garrison penetration at the correct post-shield stage",()=>{
    const exposed=strike("extended-169",3,4,false,false,false,false,"exposed");
    expect(exposed.after.hp).toBe(990);expect(exposed.after.effect?.external?.map((e:any)=>e.name)).toEqual(["ExposeBunker"]);
    expect(exposed.after.occupants).toEqual(exposed.before.entryIds.slice(0,2));
    const shielded=strike("extended-169",3,4,false,false,false,false,"shielded");
    expect(shielded.after.hp).toBe(1000);expect(shielded.after.shield).toBe(20);
    expect(shielded.after.effect?.external?.map((e:any)=>e.name)).toEqual(["ExposeBunker"]);
    expect(shielded.after.occupants).toEqual(shielded.before.entryIds);expect(shielded.after.deaths).toEqual([]);
    const pulse=strike("extended-169",3,4,false,false,false,false,"pulse");
    expect(pulse.after.hp).toBe(1000);expect(pulse.after.shield).toBe(30);
    expect(pulse.after.effect?.external).toBeUndefined();expect(pulse.after.emp).toBeGreaterThan(0);
    expect(pulse.after.occupants).toEqual(pulse.before.entryIds);expect(pulse.after.deaths).toEqual([]);
},30000);
