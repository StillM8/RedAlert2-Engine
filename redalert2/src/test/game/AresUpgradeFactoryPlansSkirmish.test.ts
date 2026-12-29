import {expect,test} from "bun:test";
import {upgradeFactoryPlansSkirmish as run} from "../helpers/AresUpgradeFactoryPlansSkirmish";
const delivered={queued:1,produced:1,paid:100};
const denied={queued:0,produced:0,paid:0};
test("installing Permanent plans on an already captured host grants its original country's plans, not the upgrade payer's country",()=>{
    const r=run("after");
    expect(r.origin.toLowerCase()).toBe("indigo");
    expect(r.initialAvailable).toBe(false);expect(r.afterCapture).toBe(false);expect(r.plansAfterCapture).toEqual([]);
    expect(r.afterInstall).toBe(true);expect(r.plansAfterInstall.map(x=>x.toLowerCase())).toEqual(["indigo"]);
    expect(r.bannedAvailable).toBe(false);expect(r.afterSale).toBe(true);expect(r.delivery).toEqual(delivered);
});
test("capturing a host already carrying the plan upgrade grants permanent access even after the host is sold",()=>{
    const r=run("before");
    expect(r.initialAvailable).toBe(false);expect(r.afterCapture).toBe(true);
    expect(r.plansAfterCapture.map(x=>x.toLowerCase())).toEqual(["indigo"]);
    expect(r.afterSale).toBe(true);expect(r.delivery).toEqual(delivered);
});
test("the pinned former HaveAllPlans spelling maps to Permanent, while explicit Permanent=no wins",()=>{
    expect(run("alias").delivery).toEqual(delivered);
    expect(run("alias-veto").delivery).toEqual(denied);
});
test("a plain upgrade and HasAllPlans on an upgrade do not grant permanent original-country plans",()=>{
    for(const mode of ["plain","live"] as const) {
        const r=run(mode);
        expect(r.afterInstall).toBe(false);expect(r.plansAfterInstall).toEqual([]);
        expect(r.afterSale).toBe(false);expect(r.delivery).toEqual(denied);
    }
});
test("holding gathered plans cannot conjure an actual infantry factory or start a blocked queue",()=>{
    const r=run("no-factory");
    expect(r.plansAfterInstall.map(x=>x.toLowerCase())).toEqual(["indigo"]);
    expect(r.afterInstall).toBe(false);expect(r.afterSale).toBe(false);expect(r.delivery).toEqual(denied);
});
test("after sale, fresh strict world restoration actually reinstates displaced gathered plans and a purchased unit",()=>{
    const r=run("restore");
    expect(r.delivery).toEqual(delivered);
    expect(r.restored.displaced).toBe(false);expect(r.restored.restoredAvailable).toBe(true);
    expect(r.restored.restoredPlans.map(x=>x.toLowerCase())).toEqual(["indigo"]);
    expect(r.restored.delivery).toEqual(delivered);
});
