import { expect, test } from "bun:test";
import { startNpatchEnemyTargetingScenario } from "@/test/helpers/NpatchEnemyTargetingScenario";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

function battle(edition:NpatchEdition, disallow:boolean|undefined, ground:boolean, allowAllies=true, fallback=false, registered=false) {
    const g=startNpatchEnemyTargetingScenario(edition,disallow,allowAllies,fallback,registered);
    try {
        expect(g.read().allied).toBe(true);
        if(ground)g.ground();else g.attack();
        for(let i=0;i<100;i++)g.step();
        return g.read();
    } finally {g.dispose();}
}
test("explicit attack orders and alternate weapon choice reject enemy targets or use an eligible secondary",()=>{
    const blocked=battle("extended-169",true,false);
    expect(blocked.shots).toEqual([]);expect(blocked.victimHealth).toBe(10);
    const alternate=battle("extended-169",true,false,true,true,true);
    expect(alternate.shots).toEqual(["TestAlternate"]);expect(alternate.victimHealth).toBe(6);
},30_000);
test("ground attack remains possible; area effect excludes the enemy but hits a genuinely allied other house",()=>{
    const splash=battle("extended-169",true,true);
    expect(splash.shots).toEqual(["TestSingle"]);expect(splash.victimHealth).toBe(10);expect(splash.witnessHealth).toBe(97);
    const noAllies=battle("extended-169",true,true,false,false,true);
    expect(noAllies.shots).toEqual(["TestSingle"]);expect(noAllies.victimHealth).toBe(10);expect(noAllies.witnessHealth).toBe(100);
},30_000);
test("false / missing flags and non-#169 content leave enemy acquisition and damage unchanged",()=>{
    for(const [edition,value] of [["extended-169",undefined],["extended-169",false],["none",true]] as const) {
        const g=battle(edition,value,false);expect(g.shots).toEqual(["TestSingle"]);expect(g.victimHealth).toBe(7);
    }
},30_000);
