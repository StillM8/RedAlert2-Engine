import {expect,test} from "bun:test";
import {AutoRepairTrait} from "@/game/gameobject/trait/AutoRepairTrait";
import {repairSkirmish as run} from "../helpers/AresRepairSkirmish";
test("actual human wrench remains enabled with empty funds and resumes from earned neutral income, without a second click",()=>{
    const r=run("pause");
    expect(r.initial).toMatchObject({hp:50,credits:0,enabled:false});
    expect(r.afterWrench).toMatchObject({hp:50,credits:0,enabled:true});
    expect(r.empty).toMatchObject({hp:50,credits:0,enabled:true});
    expect(r.afterFunds).toMatchObject({hp:50,credits:12,enabled:true});
    expect(r.final).toMatchObject({hp:100,credits:16,enabled:false});
    expect(r.wrenchClicks).toBe(1);
});
test("default or explicit yes cancels wrench when funds run out; earning income does not resume",()=>{
    for(const mode of ["stock","explicit-stop"] as const){
        const r=run(mode);
        expect(r.empty).toMatchObject({hp:50,credits:0,enabled:false});
        expect(r.final).toMatchObject({hp:50,credits:36,enabled:false});
        expect(r.wrenchClicks).toBe(1);
    }
});
test("a real AI-owned building cancels its ordinary wrench action even with opt-in human pause",()=>{
    const r=run("ai");expect(r.aiOwner).toBe(true);
    expect(r.empty).toMatchObject({hp:50,credits:0,enabled:false});
    expect(r.final).toMatchObject({hp:50,credits:36,enabled:false});
});
test("a human can cancel the visibly paused wrench and income no longer restarts it",()=>{
    const r=run("cancel");
    expect(r.empty.enabled).toBe(true);expect(r.afterCancel.enabled).toBe(false);
    expect(r.final).toMatchObject({hp:50,credits:36,enabled:false});expect(r.wrenchClicks).toBe(2);
});
test("actual capture cancels the former owner's paused wrench and does not use the new owner's funds",()=>{
    const r=run("capture");expect(r.empty.enabled).toBe(true);
    expect(r.captured).toMatchObject({hp:50,credits:0,enabled:false,owner:"Amber"});
    expect(r.final).toMatchObject({hp:50,credits:36,enabled:false,owner:"Amber"});
});
test("EngineerRepairable=yes enables actual engineer entry even when ordinary repair and wrench are disabled",()=>{
    const r=run("engineer-yes");
    expect(r.beforeEngineerWrench).toMatchObject({hp:50,credits:100,enabled:false});
    expect(r.wrenchClicks).toBe(0);
    expect(r.afterEngineer).toMatchObject({hp:100,credits:100});expect(r.engineerExists).toBe(false);
});
test("EngineerRepairable=no denies actual engineer consumption but allows normal paid wrench; default allows engineer",()=>{
    const denied=run("engineer-no"),normal=run("engineer-default");
    expect(denied.afterEngineer).toMatchObject({hp:50,credits:100});expect(denied.engineerExists).toBe(true);
    expect(denied.afterWrench).toMatchObject({hp:100,credits:80,enabled:false});
    expect(denied.wrenchClicks).toBe(1);
    expect(normal.afterEngineer).toMatchObject({hp:100,credits:100});expect(normal.engineerExists).toBe(false);
});
test("fresh strict paused repair checkpoint reinstates displaced timer and exact repair/credits trace after real capture income",()=>{
    const r=run("restore");
    expect(r.empty.state).toEqual({version:1,disabled:false,cooldownTicks:11,healLeftover:0});
    expect(r.restored.displaced.state.cooldownTicks).toBe(4);
    expect(r.restored.hashDisplaced).toBe(true);expect(r.restored.hashRestored).toBe(true);
    expect(r.restored.recovered).toEqual(r.empty);
    expect(r.restored.trace).toEqual(r.trace);
    expect(r.restored.final).toEqual(r.final);
});
test("fractional partial-payment heal and fractional repair clock survive cold repair restore",()=>{
    const r=run("fraction-restore");
    expect(r.empty.hp).toBe(52);expect(r.empty.credits).toBe(0);
    expect(r.empty.state.healLeftover).toBeGreaterThan(0);
    expect(r.empty.state.healLeftover).toBeLessThan(1);
    expect(r.restored.displaced.state.cooldownTicks).not.toBe(r.empty.state.cooldownTicks);
    expect(r.restored.hashDisplaced).toBe(true);expect(r.restored.hashRestored).toBe(true);
    expect(r.restored.recovered).toEqual(r.empty);
    expect(r.restored.trace).toEqual(r.trace);
    expect(r.final.hp).toBe(100);
});
test("repair state validates before mutation; untouched default trait keeps the legacy hash contribution",()=>{
    const trait=new AutoRepairTrait(false);expect(trait.getHash()).toBe(0);
    const state={version:1,disabled:false,cooldownTicks:5.5,healLeftover:0.25};
    trait.restoreState(state);const hash=trait.getHash();expect(hash).not.toBe(0);
    for(const corrupt of [{disabled:1},{healLeftover:1},{healLeftover:-1},{cooldownTicks:NaN},{cooldownTicks:-2},{version:2}]){
        expect(()=>trait.restoreState({...state,...corrupt})).toThrow(/repair state/i);
        expect(trait.captureState()).toEqual(state);expect(trait.getHash()).toBe(hash);
    }
});
