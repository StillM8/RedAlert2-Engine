import {test,expect} from "bun:test";
import {runChronoHold as run, type ChronoInterruption} from "../helpers/NpatchChronoHold";
import {SuperWeapon,SuperWeaponStatus as Status} from "@/game/SuperWeapon";
function source(r:ReturnType<typeof run>){
    expect(r.initialPreview).toBe(true);expect(r.firstMode).toBe(true);expect(r.firstNoOrder).toBe(true);expect(r.before).toEqual([23,22]);
}
for(const edition of ["extended-169","none"] as const){
    test(edition+" uninterrupted and unrelated power sale keep the real warp",()=>{
        for(const cause of ["none","unrelated"] as const){
            const r=run(edition,cause);source(r);expect(r.heldStatus).toBe(Status.Ready);expect(r.afterFrameMode).toBe(true);
            expect(r.sent).toBe(true);expect(r.newLaunches).toHaveLength(1);expect(r.after).toEqual([26,23]);
        }
    });
}
for(const cause of ["power","charge","power-restored","charge-restored"] as const){
    const restored=cause.endsWith("-restored");
    for(const frame of [true,false]){
        test("Extended #169 abandons the first click: "+cause+", render "+frame,()=>{
            const r=run("extended-169",cause,frame);source(r);
            expect(r.heldStatus).toBe(cause.startsWith("power")?Status.Paused:Status.Charging);
            if(frame){expect(r.afterFrameMode).toBe(false);expect(r.afterFramePreview).toBe(false);}
            if(restored)expect(r.readyAtSecond).toBe(Status.Ready);
            expect(r.sent).toBe(false);expect(r.previewAfterClick).toBe(false);expect(r.pointerReset).toBe(true);expect(r.destroyedPreviews).toBe(1);
            expect(r.newLaunches).toEqual([]);expect(r.after).toEqual([23,22]);
        });
    }
}
test("fresh two-click activation works after a cancelled power/charge interruption",()=>{
    for(const cause of ["power-restored","charge-restored"] as const){
        const r=run("extended-169",cause,true,true);expect(r.newLaunches).toEqual([]);expect(r.after).toEqual([23,22]);
        expect(r.retryResult).toEqual([26,23]);
    }
});
test("other profile keeps existing pending behavior and simulation readiness gate",()=>{
    for(const cause of ["power","charge","power-restored","charge-restored"] as ChronoInterruption[]){
        const r=run("none",cause);source(r);expect(r.afterFrameMode).toBe(true);expect(r.sent).toBe(true);
        const restored=cause.endsWith("-restored");expect(r.newLaunches.length).toBe(restored?1:0);
        expect(r.after).toEqual(restored?[26,23]:[23,22]);
    }
});
test("readiness continuity does not enter the deterministic state hash or persisted payload",()=>{
    const config={rechargeTime:0.2,ares:{swInitialReady:true}};
    const owner={playerListIndex:0};
    const a=new SuperWeapon("CHO",config,owner), b=new SuperWeapon("CHO",config,owner);
    const generation=a.targetingReadinessGeneration;
    a.pauseTimer();a.resumeTimer();
    expect(a.status).toBe(Status.Ready);expect(a.targetingReadinessGeneration).not.toBe(generation);
    expect(a.getHash()).toBe(b.getHash());expect(a.serializeAresState()).toEqual(b.serializeAresState());
});
