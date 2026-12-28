import {expect,test} from "bun:test";
import * as THREE from "three";
import {aiTractionRangeCases} from "@/test/helpers/NpatchAiTractionRangeCases";
import {verifyAiTractionRange} from "@/test/helpers/NpatchAiTractionRangeAssertions";
(globalThis as any).window=globalThis;(globalThis as any).THREE=THREE;
const {aiTractionRangeBattle}=await import("@/test/helpers/NpatchAiTractionRange");
const eq=(a:unknown,b:unknown)=>expect(a).toEqual(b);
for(const c of aiTractionRangeCases)test("actual AI logical traction range "+c.name,()=>{
    const a=aiTractionRangeBattle(c),b=aiTractionRangeBattle(c);
    verifyAiTractionRange(c,a,eq);eq(a,b);
    if(process.env.RA2_AI_TRACTION_TRACE==="yes")console.log("B85",c.name,JSON.stringify(a));
});
