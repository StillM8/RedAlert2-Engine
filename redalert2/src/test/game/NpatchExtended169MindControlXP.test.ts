import { expect, test } from "bun:test";
import { startNpatchMindControlScenario } from "@/test/helpers/NpatchMindControlScenario";

function battle(...args: Parameters<typeof startNpatchMindControlScenario>) {
    const g = startNpatchMindControlScenario(...args);
    const until = (ok: () => boolean) => {
        for (let n = 0; n < 200 && !ok(); n++) g.step();
        expect(ok()).toBe(true);
    };
    try {
        expect(g.read().controlled).toBe(false);
        g.capture();
        until(() => g.read().controlled);
        expect(g.read().linked).toBe(!args[3]);
        g.attack();
        until(() => g.read().defeated);
        return g.read().xp;
    } finally { g.dispose(); }
}

test("NPatch Extended #169 allocates captured unit's kill XP between controller and subject",()=>{
    expect(battle("30%")).toEqual([360,840]);
    expect(battle("1")).toEqual([1200,0]);
}, 30_000);
test("captured untrainable unit yields neither share; a nontrainable controller cannot collect a share",()=>{
    expect(battle("30%","extended-169",false)).toEqual([0,0]);
    expect(battle("30%","extended-169",true,false,false)).toEqual([0,840]);
}, 30_000);
test("default and zero retain subject's full gain; another edition ignores the same key",()=>{
    expect(battle()).toEqual([0,1200]);
    expect(battle("0%")).toEqual([0,1200]);
    expect(battle("30%","none")).toEqual([0,1200]);
}, 30_000);
test("the subject never receives negative XP above 100%; permanent control has no live controller",()=>{
    expect(battle("150%")[1]).toBe(0);
    expect(battle("30%","extended-169",true,true)).toEqual([0,1200]);
}, 30_000);
