import {expect,test} from "bun:test";
import {EngineType} from "@/engine/EngineType";
import {GAME_PROFILES} from "@/engine/GameProfile";
import {playMedicCase,replayMedicCase,mountedYr,type MedicCase} from "../helpers/YrOrdinaryMedicTargetScenario";
test("actual ordinary stock YR negative infantry weapon refuses a damaged owned ground vehicle",()=>{
 const r=playMedicCase();
 console.log("ACTUAL_MEDIC_VEHICLE",JSON.stringify({valid:r.valid,force:r.forceValid,target:r.canTarget,before:r.start.hp,after:r.final.hp,fires:r.fires,heals:r.heals,projectiles:r.projectiles,wire:r.wire}));
 expect(r.start.hp).toBe(50);expect(r.valid).toBe(false);expect(r.forceValid).toBe(false);expect(r.canTarget).toBe(false);
 expect(r.wire).toBeDefined();expect(r.fires).toEqual([]);expect(r.projectiles).toEqual([]);expect(r.heals).toEqual([]);expect(r.final.hp).toBe(50);expect(replayMedicCase({},r.serial)).toEqual(r.rows);
});
test("actual stock YR healer still heals wounded infantry with real player order and recorded replay",()=>{
 const c={infantryTarget:true},r=playMedicCase(c);
 expect(r.valid).toBe(true);expect(r.canTarget).toBe(true);expect(r.wire).toBeDefined();expect(r.start.hp).toBe(50);expect(r.final.hp).toBe(100);
 expect(r.fires).toHaveLength(5);expect(r.heals.map(h=>h.hp)).toEqual([60,70,80,90,100]);expect(replayMedicCase(c,r.serial)).toEqual(r.rows);
});
test("unmounted, RA2, named YR, MO and ordinary vehicle repair sources hold previous vehicle healing",()=>{
 const cases:MedicCase[]=[{profile:null},{profile:{...mountedYr,activeMod:"named"}},{profile:{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2}},{profile:{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge}},{vehicleSource:true}];
 for(const c of cases){const r=playMedicCase(c);expect(r.valid).toBe(true);expect(r.canTarget).toBe(true);expect(r.final.hp).toBe(100);expect(r.fires).toHaveLength(5);}
});

test("direct Ctrl/force vehicle order and actual organic vehicle class remain refused while legal full-health checks are unchanged",()=>{
 for(const c of [{force:true},{organicVehicle:true}] as const){
    const r=playMedicCase(c);expect(r.wire).toBeDefined();expect(r.valid).toBe(false);expect(r.forceValid).toBe(false);
    expect(r.fires).toEqual([]);expect(r.heals).toEqual([]);expect(r.final.hp).toBe(50);expect(replayMedicCase(c,r.serial)).toEqual(r.rows);
 }
 const c={infantryTarget:true,healthy:true},r=playMedicCase(c);
 expect(r.valid).toBe(false);expect(r.canTarget).toBe(false);expect(r.fires).toEqual([]);expect(r.final.hp).toBe(100);
});
