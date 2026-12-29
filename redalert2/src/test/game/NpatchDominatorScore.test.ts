import {expect,test} from "bun:test";
import * as THREE from "three";
import {dominatorScoreCases} from "@/test/helpers/NpatchDominatorScoreCases";
import {verifyDominatorScore} from "@/test/helpers/NpatchDominatorScoreAssertions";
(globalThis as any).window=globalThis;(globalThis as any).THREE=THREE;
const {dominatorScoreBattle}=await import("@/test/helpers/NpatchDominatorScore");
const eq=(a:unknown,b:unknown)=>expect(a).toEqual(b);
for(const c of dominatorScoreCases)test("actual Psychic Dominator building score attribution "+c.name,()=>{
    const a=dominatorScoreBattle(c),b=dominatorScoreBattle(c);
    verifyDominatorScore(c,a,eq);eq(a,b);
    if(process.env.RA2_DOMINATOR_SCORE_TRACE==="yes")console.log("B80",c.name,JSON.stringify(a));
});
