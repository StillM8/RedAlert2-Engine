import {expect,test} from "bun:test";
import {runDeliverySelection as run} from "../helpers/NpatchFactoryDeliverySelection";
for(const edition of ["extended-169","none"] as const){
    for(const slow of [true,false]){
        test(edition+" real paid vehicle selection while in factory, DeployTime="+slow,()=>{
            const r=run(edition,slow),inside=edition==="none",ordinary=[r.ordinaryId],paid=[r.before.deliveringId],both=[...ordinary,...paid].sort((a,b)=>a-b);
            expect(r.before.inside).toBe(true);expect(r.before.paid).toBe(100);expect(r.ordinaryAccepted).toBe(true);
            expect(r.insideAccepted).toBe(inside);expect(r.clicked).toEqual(inside?paid:ordinary);
            expect(r.box).toEqual({accepted:inside,ids:inside?paid:ordinary,closed:true});
            for(const selected of [r.toggled,r.type,r.group,r.combat,r.serialized])expect(selected).toEqual(inside?both:ordinary);
            expect(r.inEvents>0).toBe(inside);expect(r.attempted.inside).toBe(true);
            expect(r.attempted.task).toBe(inside?"MoveTask":slow?"TaskGroup":"ExitFactoryTask");
            expect(r.exited.present).toBe(true);expect(r.exited.factoryStillDelivering).toBe(true);expect(r.exited.tick).toBeGreaterThan(r.before.tick);
            expect(r.exited.at).toEqual(inside?[25,21]:[26,23]);
            expect(r.afterAccepted).toBe(true);expect(r.afterIds).toEqual(paid);expect(r.postSerialized).toEqual(both);
            expect(r.moved).toEqual([20,22]);expect(r.second.id).not.toBe(r.before.deliveringId);
            expect(r.second.present).toBe(true);expect(r.paid).toBe(200);expect(r.queue).toBe(0);
            expect(r.produced.map(e=>e.id)).toEqual([r.before.deliveringId,r.second.id]);
        });
    }
}

for(const edition of ["extended-169","none"] as const)for(const foundation of ["1x1","2x2","3x2"] as const)test("unassisted paid vehicle exit from "+foundation+" occupied factory / "+edition,()=>{
    // No human move is sent until after the first true footprint exit.
    const r=run(edition,false,{foundation,earlyOrder:false});
    expect(r.before.inside).toBe(true);expect(r.attempted.inside).toBe(true);
    expect(r.before.paid).toBe(100);expect(r.exited.at).not.toEqual(r.before.at);
    expect(r.traversedPositions).toBeGreaterThan(2);expect(r.exited.tick).toBeGreaterThan(r.before.tick+1);
    expect(r.exited.present).toBe(true);expect(r.afterAccepted).toBe(true);
    expect(r.moved).toEqual([20,22]);expect(r.second.id).not.toBe(r.before.deliveringId);
    expect(r.paid).toBe(200);expect(r.queue).toBe(0);
});

for(const edition of ["extended-169","none"] as const)test("closed 1x1 ring never teleports output; selling the gate permits ordinary exit / "+edition,()=>{
    const r=run(edition,false,{foundation:"1x1",earlyOrder:false,blockedExit:true});
    expect(r.before.inside).toBe(true);expect(r.blockedTicks).toBe(180);expect(r.blockerRefund).toBe(50);
    expect(r.exited.at).toEqual([24,22]);expect(r.traversedPositions).toBeGreaterThan(2);
    expect(r.paid).toBe(200);expect(r.moved).toEqual([20,22]);expect(r.queue).toBe(0);
    expect(r.second.id).not.toBe(r.before.deliveringId);
});
