import {expect,test} from "bun:test";
import * as THREE from "three";
import {pipLayerCases} from "@/test/helpers/NpatchLayeredPipCases";
import {compareLayeredPipGameplay,verifyLayeredPips} from "@/test/helpers/NpatchLayeredPipAssertions";
(globalThis as any).window=globalThis;(globalThis as any).THREE=THREE;
const {layeredPipBattle}=await import("@/test/helpers/NpatchLayeredPips");
const eq=(a:unknown,b:unknown)=>expect(a).toEqual(b);
for(const c of pipLayerCases)test("actual layered cargo pip and raw occupation metadata "+c.name,()=>{
    const r=layeredPipBattle(c),plain=layeredPipBattle(c,undefined,false);
    compareLayeredPipGameplay(r,plain,eq);verifyLayeredPips(c,r,eq);
    if(process.env.RA2_LAYERED_PIP_TRACE==="yes")console.log("B88",c.name,JSON.stringify({effective:r.effective,trace:r.trace,events:r.events}));
});
