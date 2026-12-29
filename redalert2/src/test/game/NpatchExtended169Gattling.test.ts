import { expect,test } from "bun:test";
import { startNpatchGattlingScenario } from "@/test/helpers/NpatchGattlingScenario";

function cycleTrace(...args:Parameters<typeof startNpatchGattlingScenario>){
    const g=startNpatchGattlingScenario(...args);
    try {
        const before=g.read(), transitions:Array<{stage:number|null;counter:number|null;gun:string|null;air:string|null}>=[
            {stage:before.stage,counter:before.counter,gun:before.primary,air:before.secondary}];
        g.attack();
        for(let i=0;i<210;i++){
            g.step();
            const f=g.read();
            if(f.stage!==transitions.at(-1)!.stage)transitions.push({stage:f.stage,counter:f.counter,gun:f.primary,air:f.secondary});
        }
        const engaged=g.read();
        g.stop();
        for(let i=0;i<100;i++)g.step();
        const stopped=g.read();
        expect(engaged.hp).toBeLessThan(before.hp);
        expect(stopped.hp).toBe(engaged.hp);
        expect(stopped.shots).toEqual(engaged.shots);
        return {before,transitions,engaged,stopped};
    } finally {g.dispose();}
}
test("F06 normal staged engagement loops at authored counter boundaries without losing target",()=>{
    const t=cycleTrace("extended-169",true);
    expect(t.transitions.slice(0,7).map(s=>[s.stage,s.counter])).toEqual([[0,0],[1,16],[2,40],[0,0],[1,16],[2,40],[0,0]]);
    expect(t.transitions.slice(0,4).map(s=>s.gun)).toEqual(["Stage1Ground","Stage2Ground","Stage3Ground","Stage1Ground"]);
    expect(t.transitions.slice(0,4).map(s=>s.air)).toEqual(["Stage1Air","Stage2Air","Stage3Air","Stage1Air"]);
    expect(t.engaged.shots.some(s=>s.weapon==="Stage3Ground")).toBe(true);
    const lastHigh=t.engaged.shots.findIndex(s=>s.weapon==="Stage3Ground");
    expect(t.engaged.shots.slice(lastHigh+1).some(s=>s.weapon==="Stage1Ground")).toBe(true);
    expect(t.stopped.counter).toBe(0);
    expect(t.stopped.stage).toBe(0);
});
test("elite cycle uses its own thresholds and elite weapons with the same target",()=>{
    const t=cycleTrace("extended-169",true,true);
    expect(t.before.rank).toBe(2);
    expect(t.transitions.slice(0,7).map(s=>[s.stage,s.counter])).toEqual([[0,0],[1,10],[2,24],[0,0],[1,10],[2,24],[0,0]]);
    expect(t.transitions.slice(0,4).map(s=>s.gun)).toEqual(["EliteStage1Ground","EliteStage2Ground","EliteStage3Ground","EliteStage1Ground"]);
    const lastHigh=t.engaged.shots.findIndex(s=>s.weapon==="EliteStage3Ground");
    expect(lastHigh).toBeGreaterThan(-1);
    expect(t.engaged.shots.slice(lastHigh+1).some(s=>s.weapon==="EliteStage1Ground")).toBe(true);
});
test("outside edition, absent and explicit off retain noncycling behavior",()=>{
    for(const args of [["none",true],["extended-169",false],["extended-169",undefined]] as const){
        const t=cycleTrace(...args);
        expect(t.transitions.map(s=>s.stage)).toEqual([0,1,2]);
        expect(t.engaged.stage).toBe(2);
        expect(t.stopped.stage).toBe(0);
    }
});
test("IsGattling=no is unaffected by the cyclic flag",()=>{
    const t=cycleTrace("extended-169",true,false,false);
    expect(t.transitions.map(s=>s.stage)).toEqual([null]);
    expect(t.engaged.shots.every(s=>s.weapon==="Stage1Ground")).toBe(true);
});
test("malformed authored boundaries fall back safely to engine stage intervals",()=>{
    const t=cycleTrace("extended-169",true,false,true,true);
    expect(t.transitions.slice(0,4).map(s=>[s.stage,s.counter])).toEqual([[0,0],[1,54],[2,108],[0,0]]);
});

test("authored RateUp overshoot in #169 resets to stage one; separate Ares flag retains its existing modulo cadence",()=>{
    const npatch=cycleTrace("extended-169",true,false,true,false,7);
    expect(npatch.transitions.slice(0,5).map(s=>[s.stage,s.counter])).toEqual([[0,0],[1,21],[2,42],[0,0],[1,21]]);
    const ares=cycleTrace("none",true,false,true,false,7,true);
    expect(ares.transitions.slice(0,4).map(s=>[s.stage,s.counter])).toEqual([[0,0],[1,56],[2,112],[0,6]]);
});
