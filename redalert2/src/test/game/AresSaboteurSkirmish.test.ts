import {expect,test} from "bun:test";
import {OrderType} from "@/game/order/OrderType";
import {PointerType} from "@/engine/type/PointerType";
import {saboteurSkirmish as run,restoreSabotageSkirmish} from "../helpers/AresSaboteurSkirmish";
test("a pure infiltrating saboteur may enter a non-spyable enemy structure, is consumed and the timed demolition removes it",()=>{
    const r=run();
    expect(r.valid).toBe(true);expect(r.allowed).toBe(true);
    expect(r.pointer).toBe(PointerType.C4);expect(r.clickedOrder).toBe(OrderType.Occupy);expect(r.sourceExists).toBe(false);
    expect(r.survivedEntry).toBe(true);expect(r.removedAt-r.consumedAt).toBeGreaterThanOrEqual(17);
    expect(r.removedAt-r.consumedAt).toBeLessThanOrEqual(18);
    expect(r.targetExists).toBe(false);expect(r.owner).toBe("Amber");
    expect(r.events.destroyed).toBe(1);expect(r.events.killer).toBe("Blue");expect(r.events.spied).toBe(0);expect(r.events.entered).toBe(1);
});
test("even a spyable structure marked immune must not consume the saboteur as an ordinary spy",()=>{
    const r=run("","Spyable=yes\nImmuneToSaboteurs=yes");
    expect(r.allowed).toBe(false);expect(r.sourceExists).toBe(true);expect(r.targetExists).toBe(true);
    expect(r.events.spied).toBe(0);
});
test("explicit vulnerability overrides CanC4=no for sabotage alone",()=>{
    const r=run("","CanC4=no\nImmuneToSaboteurs=no");
    expect(r.allowed).toBe(true);expect(r.targetExists).toBe(false);expect(r.sourceExists).toBe(false);expect(r.ordinaryC4Available).toBe(false);
});
test("default CanC4=no and unbuildable garrisons are protected",()=>{
    for(const tags of ["CanC4=no\nSpyable=yes","TechLevel=-1\nCanBeOccupied=yes\nSpyable=yes"]){
        const r=run("",tags);
        expect(r.allowed).toBe(false);expect(r.sourceExists).toBe(true);expect(r.targetExists).toBe(true);
    }
});
test("same-house target, missing Infiltrate and conflicting occupier are never sabotage",()=>{
    for(const [u,b,owner] of [["","","Blue"],["Infiltrate=no","Spyable=yes","Amber"],["Occupier=yes","Spyable=yes","Amber"]]){
        const r=run(u,b,owner);
        expect(r.allowed).toBe(false);expect(r.sourceExists).toBe(true);expect(r.targetExists).toBe(true);
    }
});
test("an existing charge is not reset by a second saboteur",()=>{
    const r=run("","", "Amber",true);
    expect(r.targetExists).toBe(false);expect(r.secondRefused).toBe(true);expect(r.backupExists).toBe(true);
    expect(r.events.destroyed).toBe(1);
});
test("an ordinary Agent still infiltrates a spyable target rather than demolishing it",()=>{
    const r=run("Saboteur=no\nAgent=yes","Spyable=yes");
    expect(r.allowed).toBe(true);expect(r.sourceExists).toBe(false);expect(r.targetExists).toBe(true);
    expect(r.events.spied).toBe(1);
});
test("a fresh world restored during a pending demolition preserves exact removal tick and original owning house credit",()=>{
    const r=restoreSabotageSkirmish();
    expect(r.first).toEqual(r.restored);
    expect(r.first.includes(false)).toBe(true);expect(r.firstKiller).toBe("Blue");expect(r.restoredKiller).toBe("Blue");
});

test("protection acquired after a legal approach prevents consumption and damage at contact",()=>{
    const r=run("","","Amber",false,true);
    expect(r.allowed).toBe(true);
    expect(r.sourceExists).toBe(true);
    expect(r.targetExists).toBe(true);
    expect(r.events.destroyed).toBe(0);
});
test("Agent precedence retains spy infiltration even when the author also tags Saboteur",()=>{
    const r=run("Agent=yes","Spyable=yes");
    expect(r.targetExists).toBe(true);expect(r.events.spied).toBe(1);expect(r.sourceExists).toBe(false);
});
