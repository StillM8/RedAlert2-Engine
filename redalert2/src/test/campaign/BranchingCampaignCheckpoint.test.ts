import { expect, test } from "bun:test";
import { Replay } from "@/network/gamestate/Replay";
import { startBranchingCampaign as start, routes } from "@/test/helpers/BranchingCampaign";
import { LocalVariableCondition } from "@/game/trigger/condition/LocalVariableCondition";
import { GlobalVariableCondition } from "@/game/trigger/condition/GlobalVariableCondition";
import { GlobalVariableExecutor } from "@/game/trigger/executor/GlobalVariableExecutor";
import { LocalVariableExecutor } from "@/game/trigger/executor/LocalVariableExecutor";

for (const route of ["primary", "alternate"] as const) {
    test(`selecting the ${route} courier wins the corresponding mission on the same tick after cold resume`, () => {
        const a = start();
        a.step(23);
        a.select(route);
        a.step(20);
        expect(a.status()).toMatchObject({tick:43, armed:true, alternate:route === "alternate", ended:false});
        const save = new Replay();
        save.unserialize(a.checkpoint());
        const b = start(save);
        b.step(save.finishedTick);
        expect(b.status()).toEqual(a.status());
        expect(b.game.triggers.getHash()).toEqual(a.game.triggers.getHash());
        for (let i=0;i<100 && !a.status().ended;i++) {
            a.step(); b.step();
            expect(b.status()).toEqual(a.status());
        }
        expect(a.status()).toMatchObject({tick:84, armed:false, victory:true, next:routes[route]});
        b.dispose(); a.dispose();
    });
}
test("waiting without selecting a courier cannot finish the objective", () => {
    const a = start(); a.step(130);
    expect(a.status()).toMatchObject({tick:130, armed:false, ended:false, next:null});
    a.dispose();
});
test("script operands use declared slots, independent scopes, and cannot forge zero", () => {
    const a = start(), triggers = a.game.triggers;
    const op = (v: unknown) => ({params:[0,v]});
    new GlobalVariableExecutor(op("01"), {}, true).execute({triggers});
    expect(new GlobalVariableCondition(op(1), {}, true).check({triggers}, [])).toBe(true);
    expect(triggers.getLocalVariable("1")).toBe(false);
    new LocalVariableExecutor(op(1), {}, true).execute({triggers});
    new GlobalVariableExecutor(op("01"), {}, false).execute({triggers});
    expect(new LocalVariableCondition(op("01"), {}, true).check({triggers}, [])).toBe(true);
    expect(triggers.getGlobalVariable("1")).toBe(false);
    for (const v of [null, undefined, "", "junk", -1, 1.5, true, Infinity, "9007199254740992"]) {
        new LocalVariableExecutor(op(v), {}, true).execute({triggers});
        expect(new GlobalVariableCondition(op(v), {}, false).check({triggers}, [])).toBe(false);
        expect(new LocalVariableCondition(op(v), {}, false).check({triggers}, [])).toBe(false);
    }
    expect(triggers.captureState().localVariables).not.toContainEqual(["0", true]);
    a.dispose();
});
test("legacy numeric writes override a stale declaration; ambiguous duplicates and lost IDs cannot restore", () => {
    const a = start(), triggers = a.game.triggers;
    for (const pairs of [[["7",false],[7,true]],[[7,true],["7",false]]]) {
        const state = {...triggers.captureState(), localVariables:pairs};
        triggers.restoreState(state, {strict:true});
        expect(triggers.getLocalVariable("7")).toBe(true);
        expect(triggers.captureState().localVariables).toEqual([["7",true]]);
    }
    const before = triggers.captureState();
    for (const pairs of [[["01",true],["1",false]],[[7,false],[7,true]],[[null,true]]]) {
        expect(() => triggers.restoreState({...before, localVariables:pairs}, {strict:true})).toThrow();
        expect(triggers.captureState()).toEqual(before);
    }
    a.dispose();
});

test("one-shot retirement is explicit and invalid tombstones never partially remove a live tag", () => {
    const a = start(), b = start();
    a.step(4); a.select("alternate"); a.step(2); b.step(6);
    const after = a.game.triggers.captureState(), before = b.game.triggers.captureState();
    expect(after.retired).toEqual({triggers:["ALTERNATE"], tags:["ALTTAG"]});
    for (const retired of [undefined, null, {triggers:["bad"],tags:["ALTTAG"]},
        {triggers:["ALTERNATE","ALTERNATE"], tags:[]}, {triggers:["VICTORY"],tags:[]},
        {triggers:["ALTERNATE"],tags:["NoSuchTag"]}, {triggers:["ALTERNATE"],tags:["WINTAG"]}]) {
        expect(() => b.game.triggers.restoreState({...after,retired}, {strict:true})).toThrow();
        expect(b.game.triggers.captureState()).toEqual(before);
    }
    b.game.triggers.restoreState(after, {strict:true});
    expect(b.game.triggers.captureState()).toEqual(after);
    // Loading into an already synchronized catch-up must not retire or run a tag twice.
    b.game.triggers.restoreState(after, {strict:true});
    expect(b.game.triggers.captureState()).toEqual(after);
    a.dispose(); b.dispose();
});

test("destroy-tag accepts authored IDs case-insensitively and never persists phantom tags", () => {
    const a = start(), triggers = a.game.triggers;
    triggers.destroyTag("NotAnAuthoredTag"); a.step();
    expect(triggers.captureState().retired).toBeUndefined();
    triggers.destroyTag("alttag"); a.step();
    expect(triggers.captureState().retired).toEqual({triggers:["ALTERNATE"],tags:["ALTTAG"]});
    const b = start(); b.step(2);
    b.game.triggers.restoreState(triggers.captureState(),{strict:true});
    expect(b.game.triggers.captureState()).toEqual(triggers.captureState());
    b.dispose(); a.dispose();
});
