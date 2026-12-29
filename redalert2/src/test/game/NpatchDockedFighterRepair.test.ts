import {expect,test} from "bun:test";
import {runDockedFighterRepair} from "@/test/helpers/NpatchDockedFighterRepair";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";

for(const force of [false,true])test("#169 actual paid repair IFV heals a genuinely docked fighter, force="+force,()=>{
    const r=runDockedFighterRepair("extended-169",false,force);
    expect(r.booked).toMatchObject({hostValue:160,passengerValue:100,engineer:true,contained:true,passengerSpawned:false,weapon:"MEND"});
    expect(r.produced.map(x=>[x.name,x.value])).toEqual([["FIELDVAN",160],["RIDER",100]]);
    expect(r.free.before).toMatchObject({zone:ZoneType.Ground,dock:null,assigned:false,hp:100});
    expect(r.home).toMatchObject({zone:ZoneType.Ground,dock:r.pad,assigned:true,hp:100});
    expect(r.airborne.before).toMatchObject({zone:ZoneType.Air,reserved:r.alt,assigned:false,hp:100});
    for(const control of [r.free,r.airborne]){
        expect(control.legal).toEqual({valid:false,repairCursor:false,weapon:null});
        expect(control.after.hp).toBe(100);expect(control.shots).toEqual([]);expect(control.impacts).toEqual([]);
    }
    expect(r.healed.before).toMatchObject({zone:ZoneType.Ground,dock:r.alt,assigned:true,hp:100});
    expect(r.healed.legal).toEqual({valid:true,repairCursor:true,weapon:"MEND"});
    expect(r.healed.changes.map(x=>x[1])).toEqual([125,150,175,200]);
    expect(r.healed.shots.map(x=>x.name)).toEqual(Array(4).fill("MEND"));
    expect(r.healed.impacts.map(x=>x.at)).toEqual(Array(4).fill(r.healed.before.tile));
    expect(r.healed.after).toMatchObject({hp:200,zone:ZoneType.Ground,dock:r.alt,assigned:true,padHP:500,altHP:500,credits:r.booked.credits});
    expect(r.full.legal).toEqual({valid:false,repairCursor:false,weapon:null});
    expect(r.full.shots).toEqual([]);expect(r.full.after.hp).toBe(200);
    console.log("actual docked repair",JSON.stringify({force,home:r.home,airborne:r.airborne.before,healed:r.healed.changes,shots:r.healed.shots,after:r.healed.after}));
});
for(const [edition,ordinary] of [["none",false],["extended-169",true]] as const)test("docked fighter repair exclusion: "+edition+" ordinary="+ordinary,()=>{
    const r=runDockedFighterRepair(edition,ordinary);
    expect(r.healed.before).toMatchObject({zone:ZoneType.Ground,dock:r.alt,assigned:true,hp:100});
    expect(r.healed.legal).toEqual({valid:false,repairCursor:false,weapon:null});
    expect(r.healed.after.hp).toBe(100);expect(r.healed.shots).toEqual([]);expect(r.healed.impacts).toEqual([]);
});
test("actual repair trajectory deterministic in two fresh authored matches",()=>{
    expect(runDockedFighterRepair()).toEqual(runDockedFighterRepair());
});
test("an actual allied fighter on its own allied airfield remains eligible; the hostile equivalent does not",()=>{
    const ally=runDockedFighterRepair("extended-169",false,false,"Azure"),enemy=runDockedFighterRepair("extended-169",false,true,"Amber");
    expect(ally.friendly).toBe(true);expect(enemy.friendly).toBe(false);
    expect(ally.healed.before).toMatchObject({zone:ZoneType.Ground,assigned:true,hp:100});
    expect(ally.healed.legal).toEqual({valid:true,repairCursor:true,weapon:"MEND"});
    expect(ally.healed.after.hp).toBe(200);
    expect(enemy.healed.before).toMatchObject({zone:ZoneType.Ground,assigned:true,hp:100});
    expect(enemy.healed.legal).toEqual({valid:false,repairCursor:false,weapon:null});
    expect(enemy.healed.after.hp).toBe(100);expect(enemy.healed.shots).toEqual([]);
});

test("arbitrary occupied gunner with same negative weapon but no engineer is not the qualified repair IFV",()=>{
    const r=runDockedFighterRepair("extended-169",false,false,"Blue",false);
    expect(r.booked).toMatchObject({engineer:false,contained:true,weapon:"MEND",mode:1});
    expect(r.healed.before).toMatchObject({zone:ZoneType.Ground,assigned:true,hp:100});
    expect(r.healed.legal).toEqual({valid:false,repairCursor:false,weapon:null});
    expect(r.healed.after.hp).toBe(100);expect(r.healed.shots).toEqual([]);
});
