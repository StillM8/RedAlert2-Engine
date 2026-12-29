import {expect,test} from "bun:test";
import {startAnimationCombat} from "@/test/helpers/NpatchAnimationCombatScenario";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
function play(...params:Parameters<typeof startAnimationCombat>){const g=startAnimationCombat(...params);try{g.attack();g.step(65);return g.read();}finally{g.dispose();}}
test("#169 INVISO and ordinary unnamed warheads both use FlameDamage2; the unprofiled engine retains the C4Warhead exception",()=>{
    for(const [edition,anim,wh,hp] of [["extended-169","INVISO","GlobalWH",72],["extended-169","PROBEGLOW","GlobalWH",72],["none","INVISO","LegacyWH",90],["none","PROBEGLOW","GlobalWH",72]] as const){
        const a=play(edition,anim);expect(a.shots).toHaveLength(1);expect(a.impacts.map(i=>i.wh)).toEqual(["PaintWH",wh,wh]);expect(a.hp).toBe(hp);
        expect(a.impacts[0].tick).toBeGreaterThan(a.shots[0].tick);expect(a.impacts.every(i=>i.pos.join()===a.impacts[0].pos.join())).toBe(true);
    }
});
test("Art Warhead wins for a normal and invisible animation; unknown named type does not silently fall back",()=>{
    for(const id of ["INVISO","PROBEGLOW"]){const a=play("extended-169",id,"named");expect(a.impacts.map(i=>i.wh)).toEqual(["PaintWH","CustomWH","CustomWH"]);expect(a.hp).toBe(84);}
    const missing=play("extended-169","PROBEGLOW","missing");expect(missing.impacts.map(i=>i.wh)).toEqual(["PaintWH"]);expect(missing.hp).toBe(96);
});
test("an animation finishing a real target is a loss for the victim, not a kill, score or promotion for its source",()=>{
    const a=play("extended-169","PROBEGLOW","named",8);expect(a.shots).toHaveLength(1);expect(a.deaths).toHaveLength(1);
    expect(a.hp).toBe(0);expect(a.losses).toBe(1);expect(a.kills).toBe(0);expect(a.score).toBe(0);expect(a.xp).toBe(0);
    const ordinary=play("extended-169","PROBEGLOW","named",8,12);expect(ordinary.deaths).toHaveLength(1);expect(ordinary.kills).toBe(1);expect(ordinary.score).toBe(75);expect(ordinary.xp).toBeGreaterThan(0);
    const stock=play("none","PROBEGLOW","named",8);expect(stock.kills).toBe(1);expect(stock.losses).toBe(1);expect(stock.score).toBe(75);
});
test("explicit #169 EMP animation warhead delivers status, not a second body hit, then releases the structure",()=>{
    const a=play("extended-169","INVISO","emp");expect(a.impacts.map(i=>i.wh)).toEqual(["PaintWH","PulseWH","PulseWH"]);expect(a.impacts.slice(1).map(i=>i.pulse)).toEqual([12,12]);expect(a.hp).toBe(96);expect(a.pulse).toBe(0);
});
test("strict extension rebind mid-animation preserves second damage tick, score, health and game hash",()=>{
    const a=startAnimationCombat("extended-169","INVISO","default",20),b=startAnimationCombat("extended-169","INVISO","default",20);
    try{for(const g of [a,b]){g.attack();for(let i=0;i<40&&!g.read().impacts.length;i++)g.step();}
        expect(a.read().impacts.map(i=>i.wh)).toEqual(["PaintWH","GlobalWH"]);expect(a.read().hp).toBe(4);
        const snap=JSON.parse(JSON.stringify(captureExtensionState(a.game)));
        expect(snap.animationDamageState.instances).toHaveLength(1);
        restoreExtensionState(b.game,snap,{strict:true,superWeaponWorld:b.game});
        for(let i=0;i<45;i++){a.step();b.step();expect(b.game.getHash()).toBe(a.game.getHash());expect(b.read()).toEqual(a.read());}
        expect(a.read().losses).toBe(1);expect(a.read().kills).toBe(0);
    }finally{a.dispose();b.dispose();}
});

test("unscored animation retains its source-house filter: nearby friendly survives while equal-range enemy also takes area damage",()=>{
    const a=play("extended-169","INVISO","default",8,4,true);
    expect(a.hp).toBe(0);expect(a.kills).toBe(0);expect(a.losses).toBe(1);
    expect(a.neighbors).toEqual([200,176]);expect(a.impacts.slice(1).every(i=>i.owner==="Blue")).toBe(true);
});
