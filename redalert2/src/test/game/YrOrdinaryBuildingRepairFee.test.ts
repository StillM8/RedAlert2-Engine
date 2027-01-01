import { expect,test } from "bun:test";
import { EngineType } from "@/engine/EngineType";
import { GAME_PROFILES } from "@/engine/GameProfile";
import {repairSkirmish as run,type StockRepairAudit} from "../helpers/AresRepairSkirmish";
const profile={id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge} as const;
test("ordinary YR wrench refuses partial payment without spending or repairing",()=>{
    const a:StockRepairAudit={profile,credits:1,rows:[]},r=run("stock",undefined,a);
    expect(r.initial).toMatchObject({hp:50,credits:1,enabled:false});expect(r.wrenchClicks).toBe(1);
    expect(r.final).toMatchObject({hp:50,credits:1,enabled:false});
});
test("ordinary YR whole fee bought by normal wrench repairs fixed HP rather than fractional price ratio",()=>{
    const a:StockRepairAudit={profile,credits:100,rows:[]},r=run("stock",undefined,a);
    expect(r.initial).toMatchObject({hp:50,credits:100,enabled:false});expect(r.wrenchClicks).toBe(1);
    const changes=a.rows.filter((v,i)=>i&&v.hp!==a.rows[i-1].hp).map(v=>[v.hp,v.credits]);
    expect(changes).toEqual([[60,95],[70,90],[80,85],[90,80],[100,75]]);
    expect(r.final).toMatchObject({hp:100,credits:75,enabled:false});
    const b:StockRepairAudit={profile,credits:100,rows:[],replayInput:a.serialized};run("stock",undefined,b);expect(b.rows).toEqual(a.rows);
});
test("unmounted, named YR, MO and RA2 preserve their previous partial-payment behavior",()=>{
    for(const p of [undefined,{...profile,activeMod:"named"},{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge}]){
        const r=run("stock",undefined,{profile:p,credits:1,rows:[]});
        expect(r.final).toMatchObject({hp:51,credits:0,enabled:false});
    }
});

test("a partly affordable second pulse preserves the remainder and disables the wrench",()=>{
    const a:StockRepairAudit={profile,credits:6,rows:[]};const r=run("stock",undefined,a);
    expect(r.final).toMatchObject({hp:60,credits:1,enabled:false});
    expect(a.rows.filter((v,i)=>i&&v.hp!==a.rows[i-1].hp).map(v=>[v.hp,v.credits])).toEqual([[60,1]]);
});
test("near-full building still pays one whole step, caps health and disables immediately",()=>{
    const a:StockRepairAudit={profile,credits:100,authoredHealth:244,rows:[]};const r=run("stock",undefined,a);
    expect(r.initial.hp).toBeGreaterThan(90);expect(r.initial.hp).toBeLessThan(100);
    expect(r.final).toMatchObject({hp:100,credits:95,enabled:false});
    const healed=a.rows.find(v=>v.hp===100);expect(healed).toMatchObject({hp:100,credits:95,enabled:false});
});
test("mounted stock explicit pause opt-in is held outside the native ordinary fee slice",()=>{
    const r=run("pause",undefined,{profile,credits:1,rows:[]});
    expect(r.final).toMatchObject({hp:51,credits:0,enabled:true});
});
