import {expect,test} from "bun:test";
import {startRipple} from "@/test/helpers/NpatchRippleScenario";
function run(...args:Parameters<typeof startRipple>){const g=startRipple(...args);try{args[2]==="particle"?g.cloud():g.fire();for(let i=0;i<65;i++)g.step();return g.read();}finally{g.dispose();}}
test("#169 ordinary fired projectile creates one positioned visual on impact, not on fire; health unchanged by the flag",()=>{
    const a=run("extended-169"),b=run("extended-169","no");
    expect(a.state.shots).toHaveLength(1);expect(a.impacts).toHaveLength(1);expect(a.state.shots[0].tick).toBeLessThan(a.impacts[0].tick);
    expect(a.rings).toEqual([{tick:a.impacts[0].tick,position:a.impacts[0].pos}]);
    expect(a.impacts[0].ripple).toBe(true);expect(b.rings).toEqual([]);expect(b.state.hp).toEqual(a.state.hp);expect(a.state.hp[4]).toBe(989);
});
test("disabled, omitted and unrelated edition: normal hits, no new presentation",()=>{
    for(const p of [["none","yes"],["extended-169","no"],["extended-169","missing"]] as const){const a=run(...p);expect(a.impacts).toHaveLength(1);expect(a.rings).toEqual([]);expect(a.state.hp[4]).toBe(989);}
});
test("real post-impact damage animation uses its flagged warhead but cannot emit a second ripple",()=>{
    const a=run("extended-169","yes","animation");expect(a.anims.some(x=>x.name==="AfterGlow")).toBe(true);
    expect(a.impacts.some(x=>x.wh==="GlowWH")).toBe(true);expect(a.impacts.filter(x=>x.wh==="GlowWH").every(x=>!x.ripple)).toBe(true);
    expect(a.state.hp[4]).toBeLessThan(989);expect(a.rings).toHaveLength(1);
    expect(run("extended-169","no","animation").rings).toEqual([]);
});
test("particle damage delivery is not an ordinary hit and does not dispatch the ripple",()=>{
    const a=run("extended-169","yes","particle");expect(a.state.shots).toEqual([]);expect(a.state.hp[4]).toBeLessThan(1000);expect(a.rings).toEqual([]);
});
test("existing explicit ripple radius remains single and retains its configured value",()=>{
    const a=run("extended-169","yes","legacy");expect(a.anims.filter(x=>x.name==="IONRING").map(x=>x.radius)).toEqual([4]);expect(a.rings).toEqual([]);
});
test("presentation flag cannot perturb game/RNG hashes before or after ordinary and follow-up animation damage",()=>{
    const a=startRipple("extended-169","yes","animation"),b=startRipple("extended-169","no","animation");
    try{a.fire();b.fire();for(let i=0;i<90;i++){a.step();b.step();expect(a.game.getHash()).toBe(b.game.getHash());}
        expect(a.read().rings).toHaveLength(1);expect(b.read().rings).toHaveLength(0);
        expect(a.read().state.hp).toEqual(b.read().state.hp);
    }finally{a.dispose();b.dispose();}
});
