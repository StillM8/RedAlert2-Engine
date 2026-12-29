import {expect,test} from "bun:test";
import * as THREE from "three";
import {eliteNavalLaunchCases} from "@/test/helpers/NpatchEliteNavalLaunchCases";
import {verifyEliteNavalLaunch} from "@/test/helpers/NpatchEliteNavalLaunchAssertions";
(globalThis as any).window=globalThis;(globalThis as any).THREE=THREE;
const {eliteNavalLaunchBattle}=await import("@/test/helpers/NpatchEliteNavalLaunch");
const eq=(a:unknown,b:unknown)=>expect(a).toEqual(b);
for(const c of eliteNavalLaunchCases)test("actual ranked naval virtual launch "+c.name,()=>{
    const a=eliteNavalLaunchBattle(c),b=eliteNavalLaunchBattle(c);
    verifyEliteNavalLaunch(c,a,eq);eq(a,b);
    if(process.env.RA2_ELITE_NAVAL_LAUNCH_TRACE==="yes")console.log("B91",c.name,JSON.stringify(a));
});
