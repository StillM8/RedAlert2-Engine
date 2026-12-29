import {expect,test} from "bun:test";
import * as THREE from "three";
import {tractionCases} from "@/test/helpers/NpatchTractionCases";
import {verifyTractionCase} from "@/test/helpers/NpatchTractionAssertions";
(globalThis as any).window=globalThis;(globalThis as any).THREE=THREE;
const {tractionBattle}=await import("@/test/helpers/NpatchTraction");
const eq=(a:unknown,b:unknown)=>expect(a).toEqual(b);
for(const mode of tractionCases)test("authored live suspended traction link "+mode,()=>{
    const r=tractionBattle(mode),plain=tractionBattle(mode,undefined,false);
    expect(r.trace.map(t=>t.logical)).toEqual(plain.trace.map(t=>t.logical));
    if(process.env.RA2_TRACTION_TRACE==="yes")console.log("B75_TRACE",mode,JSON.stringify(r.trace.map(t=>t.logical)));
    verifyTractionCase(mode,r,eq);
});
