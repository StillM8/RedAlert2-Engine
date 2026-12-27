import {expect,test} from "bun:test";
import {runBasePlan as run,type BasePlanOptions} from "../helpers/NpatchBasePlanSkirmish";
import {AiDifficulty} from "@/game/gameopts/GameOpts";

function assertPlan(o:BasePlanOptions, total:number, paid=total) {
    const {plan:p}=run(o);
    expect(p.botIsAi).toBe(true);
    expect(p.placements).toHaveLength(total);
    expect(new Set(p.placements.map(h=>h.x+","+h.y)).size).toBe(total);
    expect(p.credits).toBe((o.credits??2000)-100*paid);
    expect([p.purchases,p.places,p.cancels,p.queue]).toEqual([paid,paid,0,0]);
}
test("paid plan is flat across difficulties",()=>{for(const difficulty of [AiDifficulty.Brutal,AiDifficulty.Normal,AiDifficulty.Easy])assertPlan({difficulty,count:3},3);});
test("zero, omitted and one have the same single planning entry",()=>{for(const count of [0,undefined,1])assertPlan({count},1);});
test("already owned copy satisfies one entry",()=>assertPlan({count:3,prebuilt:true},3,2));
test("positive BuildLimit is not raised by repeat entries",()=>assertPlan({count:4,cap:2},2));
test("wrong side or unmet prerequisite cannot add repeat orders",()=>{assertPlan({count:3,side:0},0);assertPlan({count:3,prereq:"COURIER"},0);});
test("retail profile ignores the scalar; Ares difficulty vector remains independent",()=>{
    expect(run({edition:"none",count:3})).toEqual(run({edition:"none"}));
    assertPlan({edition:"none",count:8,extraTags:"AIBuildCounts=2,1,1"},2);
});
test("player captures additional bot factory, buys and drives its real output",()=>{
    const {plan,capture:c}=run({count:2,captureSecond:true});expect(plan.placements).toHaveLength(2);
    expect(plan.credits).toBe(1800);expect(c!.before).toBe(false);expect(c!.after).toBe(true);
    expect(c!.firstOwnedByBot).toBe(true);expect(c!.capturedId).toBe(plan.placements[1].id);
    expect(c!.queued).toBe(1);expect(c!.paid).toBe(75);expect(c!.produced.owner).toBe("Blue");
    expect(c!.produced.source).toBe(c!.capturedId);expect(c!.produced.tick).toBeGreaterThan(c!.captureTick);
    expect(c!.replacementIds).toHaveLength(2);expect(c!.replacementIds).not.toContain(c!.capturedId);expect(c!.botCreditsAfterCapture).toBe(1700);
    expect(c!.insideAtBirth).toBe(true);expect(c!.early).toEqual({inside:true,task:"ExitFactoryTask"});
    expect(c!.clearance.at).toEqual([25,20]);expect(c!.clearance.tick).toBeGreaterThan(c!.produced.tick+1);
    expect(c!.to).toEqual([20,18]);expect(c!.from).not.toEqual(c!.to);
});

test("real independent power demand can exceed count, identical to ordinary skirmish",()=>{
    const opts={count:1,powerDemand:true};assertPlan(opts,3);
    expect(run(opts)).toEqual(run({...opts,edition:"none"}));
});
test("an insufficient bank cannot materialize an unpaid factory",()=>{
    const p=run({count:3,credits:75}).plan;
    expect(p.placements).toHaveLength(0);expect(p.places).toBe(0);
    expect(p.credits).toBeGreaterThanOrEqual(0);expect(p.credits).toBeLessThanOrEqual(75);
});
