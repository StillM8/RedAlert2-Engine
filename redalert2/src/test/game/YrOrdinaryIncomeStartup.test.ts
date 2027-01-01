import {expect,test} from "bun:test";
import {EngineType} from "@/engine/EngineType";
import {GAME_PROFILES} from "@/engine/GameProfile";
import {produceCashSkirmish as run,type IncomeAudit} from "../helpers/AresProduceCashSkirmish";
const profile={id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge} as const;
test("stock YR actual enemy recapture does not mint a second neutral tech-building startup reward",()=>{
 const a:IncomeAudit={profile,rows:[]};const r=run(40,0,0,"recapture",100,a);
 expect(r.owner).toBe("Amber");expect(r.afterCapture).toBe(140);expect(r.payouts[0].amount).toBe(40);
 expect(r.afterRecapture).toBe(100);expect(r.finalAmber).toBe(100);
 expect(r.payouts.map(p=>[p.owner,p.amount])).toEqual([["Blue",40]]);
});
test("stock YR real paid positive-startup income building does not mint a reward on placement",()=>{
 const a:IncomeAudit={profile,rows:[]};const r=run(40,0,0,"place",100,a);
 expect(r.owner).toBe("Blue");expect(r.initialCredits).toBe(100);
 expect(r.afterCapture).toBe(60);expect(r.finalCredits).toBe(60);expect(r.payouts).toEqual([]);
});
test("stock YR ordinary neutral capture preserves first reward and real periodic income, and recorded replay reproduces transfer",()=>{
 const a:IncomeAudit={profile,rows:[]};const r=run(40,25,10,"recapture",100,a);
 expect(r.owner).toBe("Amber");expect(r.afterCapture).toBe(140);expect(r.afterRecapture).toBe(100);
 expect(r.finalAmber).toBe(150);expect(r.finalCredits).toBe(r.otherAfter);
 const b:IncomeAudit={profile,rows:[],replayInput:a.serialized!};run(40,25,10,"recapture",100,b);
 expect(a.rows.length).toBeGreaterThan(20);expect(b.rows).toEqual(a.rows);
 expect(a.rows.filter((row,i)=>i===0||row.owner!==a.rows[i-1].owner).map(row=>row.owner)).toEqual(["@@NEUTRAL@@","Blue","Amber"]);
});
test("unmounted, RA2, named YR and Mental Omega profiles retain the previous Ares-oriented startup treatment",()=>{
 for(const p of [undefined,{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},{...profile,activeMod:"named"},
  {...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge}]){
  const a:IncomeAudit={profile:p,rows:[]};const r=run(40,0,0,"recapture",100,a);
  expect(r.afterCapture).toBe(140);expect(r.afterRecapture).toBe(140);
 }
});

test("selected stock holds authored negative startup and exact recurring income checkpoint state",()=>{
 const negative=run(-150,0,0,"capture",100,{profile,rows:[]});
 expect(negative.afterCapture).toBe(0);expect(negative.payouts.map(p=>p.amount)).toEqual([-100]);
 const restore=run(30,10,12,"restore",100,{profile,rows:[]});
 expect(restore.firstTrace).toEqual(restore.restoredTrace);expect(restore.restoreStart).toBe(restore.savedCredits);
 expect(restore.restoredTrace?.at(-1)).toBe(150);
});
