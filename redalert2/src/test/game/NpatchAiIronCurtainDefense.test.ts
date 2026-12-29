import {expect,test} from "bun:test";
import * as THREE from "three";
import {verifyAiIronCurtainDefense} from "@/test/helpers/NpatchAiIronCurtainDefenseAssertions";
(globalThis as any).window=globalThis;(globalThis as any).THREE=THREE;
const {defenseCases,aiIronCurtainDefense}=await import("@/test/helpers/NpatchAiIronCurtainDefense");
const eq=(a:unknown,b:unknown)=>expect(a).toEqual(b);
for(const c of defenseCases)test("actual AI owned static defense after Iron Curtain "+c.name,()=>{
    const a=aiIronCurtainDefense(c),b=aiIronCurtainDefense(c);
    verifyAiIronCurtainDefense(c,a,eq);eq(a,b);
    if(process.env.RA2_AI_IRON_TRACE==="yes")console.log("B47",c.name,JSON.stringify(a));
});
