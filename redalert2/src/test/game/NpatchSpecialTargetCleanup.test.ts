import {test,expect} from "bun:test";
import {runSpecialTargetCleanup as run,type SpecialCleanupRoute} from "../helpers/NpatchSpecialTargetCleanup";
import {PointerType} from "@/engine/type/PointerType";
import {OrderType} from "@/game/order/OrderType";
for(const stock of [false,true])for(const route of ["repair","sell","group"] as const)test("real special preview cleanup "+stock+" "+route,()=>{
    const r=run(stock,route),{before,switched,afterClick,afterTeardown}=r;
    expect(before?.mode).toBe("SpecialActionMode");expect(before?.preview).toBe(1);expect(before?.children).toBe(1);expect(before?.disposal).toEqual([[0,0]]);
    expect(switched?.preview).toBe(0);expect(switched?.children).toBe(0);expect(switched?.disposal).toEqual([[1,1]]);
    expect(switched?.mode).toBe(route==="repair"?"RepairMode":route==="sell"?"SellMode":null);
    expect(switched?.pointer).not.toBe(PointerType.Chrono);expect(r.noQueuedAction).toBe(true);
    expect(switched?.tick).toBe(before?.tick);expect(switched?.position).toEqual(before?.position);expect(switched?.hp).toBe(before?.hp);
    // A genuine group recall changes the selection model and therefore its
    // hash, but must match an ordinary recall with no special preview.
    if(route==="group")expect(switched?.hash).toBe(run(stock,"ordinary").selectedBeforeMove?.hash);
    else expect(switched?.hash).toBe(before?.hash);
    expect(switched?.armed).toBe(true);
    expect(r.activations).toEqual([]);
    if(route==="repair"){expect(r.repairs).toEqual([r.works]);expect(r.sells).toEqual([]);}
    if(route==="sell"){expect(r.sells).toEqual([r.works]);expect(r.repairs).toEqual([]);}
    if(route==="group"){expect(switched?.selection).toEqual([r.van]);expect(r.groupLineCalls).toBe(1);expect(r.commands).toEqual([OrderType.Move]);}
    expect(afterClick?.preview).toBe(0);expect(afterTeardown?.preview).toBe(0);expect(afterTeardown?.disposal).toEqual([[1,1]]);
});
for(const stock of [false,true])test("ordinary group recall remains unaffected "+stock,()=>{
    const r=run(stock,"ordinary");expect(r.commands).toEqual([OrderType.Move]);expect(r.after?.selection).toEqual([r.van]);expect(r.after?.preview).toBe(0);expect(r.activations).toEqual([]);
});

for(const stock of [false,true])test("real later Chronosphere activation must not dispose canceled preview again "+stock,()=>{
    const r=run(stock,"repair",true);
    expect(r.switched?.preview).toBe(0);expect(r.switched?.disposal).toEqual([[1,1]]);
    expect(r.activations).toHaveLength(1);expect(r.afterLaunch?.position).toEqual([26,23]);
    expect(r.afterLaunch?.disposal).toEqual([[1,1]]);
    expect(r.afterTeardown?.disposal).toEqual([[1,1]]);
});
for(const stock of [false,true])test("empty control group is not a real selection and leaves targeting active "+stock,()=>{
    const r=run(stock,"empty-group");
    expect(r.switched?.mode).toBe("SpecialActionMode");expect(r.switched?.preview).toBe(1);
    expect(r.switched?.disposal).toEqual([[0,0]]);expect(r.switched?.hash).toBe(r.before?.hash);
    expect(r.switched?.selection).toEqual([]);expect(r.activations).toEqual([]);
    expect(r.afterTeardown?.preview).toBe(0);expect(r.afterTeardown?.disposal).toEqual([[1,1]]);
});
