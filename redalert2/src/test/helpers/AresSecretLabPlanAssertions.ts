import assert from "node:assert/strict";
import { secretLabCases } from "./AresSecretLabPlanSkirmish";
type Mode=typeof secretLabCases[number];
export function assertSecretLabPlan(mode:Mode,r:any) {
    const planA=mode!=="multi";
    const noPlan=["filtered","noeligible","legacy","legacy-unmarked","plain","explicit-empty"].includes(mode);
    assert.equal(r.initial.owner,mode==="preplaced"?"Blue":"@@NEUTRAL@@");
    assert.deepEqual(r.initial.plans,mode==="preplaced"?["PLAN_A"]:[]);
    assert.equal(r.initial.available.PLAN_A,mode==="preplaced");
    assert.equal(r.beforeAmber.available.PLAN_A,false);
    assert.equal(r.first.owner,"Blue");
    assert.equal(r.first.credits,mode==="legacy"?1050:1000);
    assert.equal(r.first.payouts,mode==="legacy"?1:0);
    assert.deepEqual(r.first.owned,[]);
    assert.equal(r.first.queue,0);
    if(noPlan){
        assert.deepEqual(r.first.plans,[]);
        assert.deepEqual(r.first.sidebar,["STOCK"]);
    }else if(mode==="no-factory"){
        assert.deepEqual(r.first.plans,["PLAN_A"]);
        assert.deepEqual(r.first.sidebar,[]);
    }else if(mode==="negative"){
        assert.deepEqual(r.first.plans,["PLAN_A"]);
        assert.deepEqual(r.first.sidebar,["STOCK"]);
    }else{
        assert.deepEqual(r.first.plans,[planA?"PLAN_A":"PLAN_B"]);
        assert.deepEqual(r.first.sidebar,[planA?"PLAN_A":"PLAN_B","STOCK"]);
    }
    if(r.payment){
        const denied=mode==="no-factory"||mode==="negative"||mode==="explicit-empty";
        assert.equal(r.payment.accepted,denied?0:1);
        assert.equal(r.payment.spent,denied?0:100);
        assert.equal(r.payment.delivered,denied?0:1);
        assert.equal(r.payment.after.available.PLAN_A,!(denied||mode==="limit"||mode==="reroll"));
        assert.equal(r.payment.after.payouts,0);
    }else assert.equal(noPlan,true);
    if(mode==="retain"||mode==="reroll"){
        const t=r.transfer,want=mode==="retain"?"PLAN_A":"PLAN_B";
        assert.equal(t.accepted,1);
        assert.equal(t.partial.credits,973);assert.equal(t.partial.queue,1);
        assert.equal(t.old.owner,"Amber");assert.equal(t.old.credits,1000);assert.equal(t.old.queue,0);
        assert.deepEqual(t.old.owned,[]);assert.deepEqual(t.old.sidebar,["STOCK"]);
        assert.equal(t.rejected,0);
        assert.deepEqual(t.next.plans,[want]);assert.equal(t.next.credits,1000);
        assert.deepEqual(t.next.sidebar,[want,"STOCK"]);assert.deepEqual(r.payment.after.owned,[want]);
    }
    if(mode==="multi"){
        assert.deepEqual(r.second.plans,["PLAN_A"]);
        assert.deepEqual(r.second.blue.sidebar,["PLAN_A","PLAN_B","STOCK"]);
        assert.equal(r.sale.removed,true);
        assert.deepEqual(r.sale.after.sidebar,["PLAN_A","STOCK"]);
        assert.equal(r.sale.after.available.PLAN_B,false);
        assert.deepEqual(r.payment.after.owned,["PLAN_A"]);
    }
    if(mode==="first"){
        assert.equal(r.sale.removed,true);
        assert.equal(r.sale.after.available.PLAN_A,false);
        assert.deepEqual(r.sale.after.sidebar,["STOCK"]);
        assert.deepEqual(r.sale.after.owned,["PLAN_A"]);
    }
    if(mode==="fixed-restore")assert.equal(r.invalidRejected,true);
    if(mode==="restore"){
        assert.ok(r.hash!==undefined);
        assert.deepEqual(r.cold.displaced.plans,["PLAN_B"]);
        assert.deepEqual(r.cold.restored,r.first);
        assert.equal(r.cold.displacedHash,true);
        assert.equal(r.cold.recoveredHash,r.hash);
        assert.equal(r.cold.invalidRejected,true);
        assert.deepEqual(r.cold.payment,r.payment);
    }
}
