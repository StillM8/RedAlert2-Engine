import { expect, test } from "bun:test";
import { startNpatchDeathEffectScenario } from "@/test/helpers/NpatchDeathEffectScenario";
function engage(...args: Parameters<typeof startNpatchDeathEffectScenario>) {
    const g=startNpatchDeathEffectScenario(...args);
    try {
        expect(g.read().witnessHealth).toBe(100);
        expect(g.read().victimHealth).toBe(10);
        g.attack();
        for(let t=0;t<120;t++)g.step();
        return g.read();
    } finally {g.dispose();}
}
test("the #169 killing-warhead flag suppresses an infantry victim's own damage, not its death",()=>{
    const on=engage("extended-169","infantry",true);
    expect(on.dead).toBe(true);expect(on.witnessHealth).toBe(100);
},30_000);
test("stock, omitted, explicit no and vehicle controls still deliver the destruction effect",()=>{
    for(const args of [["none","infantry",true],["extended-169","infantry"],["extended-169","infantry",false],["extended-169","vehicle",true]] as const) {
        const state=engage(...args);
        expect(state.dead).toBe(true);expect(state.witnessHealth).toBe(60);
    }
},30_000);
test("nonlethal hit and a victim without the destruction effect never damage the neighboring building",()=>{
    const hit=engage("extended-169","infantry",true,true,3);
    expect(hit.dead).toBe(false); expect(hit.victimHealth).toBe(7); expect(hit.witnessHealth).toBe(100);
    const unarmed=engage("extended-169","infantry",false,false);
    expect(unarmed.dead).toBe(true); expect(unarmed.witnessHealth).toBe(100);
},30_000);
