import {test,expect} from "bun:test";
import {runInterruptedBurst} from "../helpers/NpatchInterruptedBurst";
import {interruptedCases,checkInterruptedPair} from "../helpers/NpatchInterruptedBurstCases";
for(const c of interruptedCases)test(`B54 ordinary ${c.kind} ${c.mode} stock=${c.stock}`,()=>{
    const a=runInterruptedBurst(c.stock,c.kind,c.mode),b=runInterruptedBurst(c.stock,c.kind,c.mode);
    expect(checkInterruptedPair(c,a,b)).toBe(a.after.tick);
},30000);
