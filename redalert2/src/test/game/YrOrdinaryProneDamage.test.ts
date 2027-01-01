import {expect,test} from "bun:test";
import {EngineType} from "@/engine/EngineType";
import {GAME_PROFILES} from "@/engine/GameProfile";
import {playProneCase,replayProneCase,mountedYr} from "../helpers/YrOrdinaryProneDamageScenario";
test("actual stock YR normal prone hit truncates raw prone damage before positive armor multiplier",()=>{
 const r=playProneCase();expect(r.fires.map(x=>x.prone)).toEqual([false,true,false]);
 expect(r.hits.map(x=>x.appliedDamage)).toEqual([16,7,16]);
 expect(r.hits.map(x=>x.prone)).toEqual([false,true,false]);
 expect(r.projectiles.map(x=>[x.raw,x.damageMultiplier,x.damageBonus,x.rankMultiplier])).toEqual([[13,1,0,1],[13,1,0,1],[13,1,0,1]]);
 expect(r.hits.map(x=>x.hpAfter)).toEqual([84,77,61]);
 expect(replayProneCase({},r.serial)).toEqual(r.rows);
});
test("actual unmounted, named YR, MO and RA2 profiles retain old prone rounding",()=>{
 for(const profile of [null,{...mountedYr,activeMod:"named"},{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2}]){
   const r=playProneCase({profile});expect(r.fires.map(x=>x.prone)).toEqual([false,true,false]);
   expect(r.hits.map(x=>x.appliedDamage)).toEqual([16,8,16]);expect(replayProneCase({profile},r.serial)).toEqual(r.rows);
 }
});
test("actual stock fearless infantry is never prone and standing damage remains the same",()=>{
 const r=playProneCase({fearless:true});expect(r.fires.map(x=>x.prone)).toEqual([false,false,false]);expect(r.hits.map(x=>x.appliedDamage)).toEqual([16,16,16]);
});

test("qualified raw minimum-one before armor and intermediate truncation agree on additional live ordinary shots",()=>{
 for(const [c,expected] of [
    [{raw:15},[18,8,18]],[{prone:.125},[16,1,16]],[{raw:3,verses:200,prone:.25},[6,2,6]]
 ] as const){
    const r=playProneCase(c);expect(r.fires.map(x=>x.prone)).toEqual([false,true,false]);
    expect(r.hits.map(x=>x.appliedDamage)).toEqual([...expected]);
    expect(replayProneCase(c,r.serial)).toEqual(r.rows);
 }
});
test("ordinary positive armor/prone multipliers whose integer results coincide remain untouched",()=>{
 for(const [c,expected] of [[{verses:100},[13,6,13]],[{prone:1},[16,16,16]],[{raw:15,verses:75},[11,5,11]]] as const){
    const r=playProneCase(c);expect(r.fires.map(x=>x.prone)).toEqual([false,true,false]);
    expect(r.hits.map(x=>x.appliedDamage)).toEqual([...expected]);
    expect(replayProneCase(c,r.serial)).toEqual(r.rows);
 }
});
