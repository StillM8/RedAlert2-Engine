import {expect,test} from "bun:test";
import * as THREE from "three";
import {laserStyleCases} from "@/test/helpers/NpatchLaserStyleCases";
import {verifyLaserStyleCase} from "@/test/helpers/NpatchLaserStyleAssertions";
// Match the production legacy Three bootstrap for the projectile FX's
// third-party particle import. The scoped visual path uses real MeshLine.
(globalThis as any).window=globalThis;
(globalThis as any).THREE=THREE;
const {laserStyleBattle}=await import("@/test/helpers/NpatchLaserStyle");
const eq=(a:unknown,b:unknown)=>expect(a).toEqual(b);
for(const mode of laserStyleCases)test("authored direct effect visual style "+mode,()=>{
    const r=laserStyleBattle(mode),withoutRender=laserStyleBattle(mode,undefined,false);
    expect(r.trace).toEqual(withoutRender.trace);
    expect(r.emissions).toEqual(withoutRender.emissions);
    if(process.env.RA2_LASER_TRACE==="yes")console.log("B22_TRACE",mode,JSON.stringify({trace:r.trace,emissions:r.emissions}));
    verifyLaserStyleCase(mode,r,eq);
});
