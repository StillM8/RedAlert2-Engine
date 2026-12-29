import {expect,test} from "bun:test";
import * as THREE from "three";
import {aiAlliedRepairCases} from "@/test/helpers/NpatchAiAlliedRepairCases";
import {verifyAiAlliedRepair} from "@/test/helpers/NpatchAiAlliedRepairAssertions";
(globalThis as any).window=globalThis;(globalThis as any).THREE=THREE;
const {aiAlliedRepairBattle}=await import("@/test/helpers/NpatchAiAlliedRepair");
const eq=(a:unknown,b:unknown)=>expect(a).toEqual(b);
for(const c of aiAlliedRepairCases)test("actual AI ordinary allied repair "+c.name,()=>{
    const a=aiAlliedRepairBattle(c),b=aiAlliedRepairBattle(c);
    verifyAiAlliedRepair(c,a,eq);eq(a,b);
    if(process.env.RA2_AI_ALLIED_REPAIR_TRACE==="yes")console.log("B87",c.name,JSON.stringify(a));
});
