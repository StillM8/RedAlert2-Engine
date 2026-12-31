import {expect,test} from "bun:test";
import {runF04PaidAircraft} from "../helpers/NpatchF04AIPaidAircraft";
import {QueueStatus} from "@/game/player/production/ProductionQueue";

const cases = [
    {name:"remove",bank:550,owned:1,max:0},
    {name:"tail",bank:150,owned:0,max:1},
    {name:"prerequisite",bank:150,owned:0,max:0},
    {name:"recover",bank:550,owned:1,max:0},
] as const;
for(const row of cases)test("ordinary paid aircraft capacity sale refund: "+row.name,()=>{
    const r=runF04PaidAircraft({edition:"none",limit:99,capacityRefund:row.name,initialBank:row.bank});
    const t=r.capacityRefundTrace!;
    expect(r.before.humanOwned.length).toBe(row.owned);
    expect(r.before.humanCredits).toBe(0);
    expect(r.before.humanq.spent).toBe(row.bank-row.owned*r.cost);
    expect(r.before.humanq.status).toBe(QueueStatus.Active);
    expect(t.saleQuote).toBe(100);expect(t.sales).toHaveLength(1);expect(t.sales[0].id).toBe(t.fieldId);
    // Dock snapshots preserve each physical slot: one empty slot is [null],
    // not a zero-slot array. It must also have no reservation (available=1).
    const soldDock=r.before.humanDocks.find(d=>d.id===t.fieldId);
    expect(soldDock?.docked).toEqual([null]);
    expect(soldDock?.available).toBe(1);
    expect(r.after.humanDocks.some(d=>d.id===t.fieldId)).toBe(false);
    expect(r.after.humanq.max).toBe(row.max);expect(r.after.humanOwned.map(o=>o.id)).toEqual(r.before.humanOwned.map(o=>o.id));
    expect(t.quoteAvailabilityBefore).toBe(true);
    expect(t.quoteAvailabilityAfter).toBe(row.name!=="prerequisite");
    if(row.name==="tail"){
        expect(t.frontSurvives).toBe(true);expect(r.after.humanq.size).toBe(1);
        expect(r.after.humanq.spent!).toBeGreaterThanOrEqual(r.before.humanq.spent!);
        expect(r.after.humanCredits+r.after.humanq.spent!).toBe(row.bank+t.saleQuote);
        expect(t.delayed.humanCredits+t.delayed.humanq.spent!).toBe(row.bank+t.saleQuote);
    }else{
        expect(t.frontSurvives).toBe(false);expect(r.after.humanq.size).toBe(0);expect(r.after.humanq.status).toBe(QueueStatus.Idle);
        expect(r.after.humanCredits).toBe(row.bank-row.owned*r.cost+t.saleQuote);
        expect(t.delayed.humanCredits).toBe(r.after.humanCredits);
        expect(t.delayed.humanq.size).toBe(0);
        if(row.name==="prerequisite"){
            // Prerequisite cancellation already refunds the actual ticket
            // before the after-tick capacity callback.
            expect(t.sales[0].spent).toBeNull();expect(t.sales[0].size).toBe(0);
        }else{
            expect(t.sales[0].spent).toBeGreaterThan(0);expect(t.sales[0].size).toBe(1);
            expect(t.removedFrontSpent).toBeGreaterThanOrEqual(r.before.humanq.spent!);
        }
    }
    if(row.name==="recover"){
        const recovery=t.recovery!;
        expect(recovery.fieldId).not.toBe(t.fieldId);expect(recovery.placed.humanq.max).toBe(1);
        expect(recovery.placed.humanDocks.some(d=>d.id===recovery.fieldId)).toBe(true);
        expect(recovery.placed.humanCredits).toBe(r.after.humanCredits-200);
        expect(recovery.fresh.humanq.size).toBe(1);expect(recovery.freshSpent).toBeGreaterThan(0);
        expect(recovery.fresh.humanCredits+recovery.freshSpent).toBe(recovery.placed.humanCredits);
        expect(recovery.fresh.humanOwned.map(o=>o.id)).toEqual(r.before.humanOwned.map(o=>o.id));
    }
},30000);
