import {expect,test} from "bun:test";
import * as THREE from "three";
import {tractionStopCases,verifyTractionStopCase} from "@/test/helpers/NpatchTractionStopCases";
(globalThis as any).window=globalThis;(globalThis as any).THREE=THREE;
const {tractionBattle}=await import("@/test/helpers/NpatchTraction");
const eq=(a:unknown,b:unknown)=>expect(a).toEqual(b);
for(const c of tractionStopCases)test("B74 "+c.name,()=>{
    const actual=tractionBattle(c.mode,undefined,true,c.options),silent=tractionBattle(c.mode,undefined,false,c.options);
    expect(actual.trace.map(t=>t.logical)).toEqual(silent.trace.map(t=>t.logical));
    expect(actual.stopMeta).toEqual(silent.stopMeta);
    verifyTractionStopCase(c,actual,eq);
},30000);
