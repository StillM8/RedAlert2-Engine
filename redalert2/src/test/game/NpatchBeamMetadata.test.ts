import {expect,test} from "bun:test";
import * as THREE from "three";
import {beamCases} from "@/test/helpers/NpatchBeamMetadataCases";
import {compareBeamGameplay,verifyBeamMetadata} from "@/test/helpers/NpatchBeamMetadataAssertions";
(globalThis as any).window=globalThis;(globalThis as any).THREE=THREE;
const {beamMetadataBattle}=await import("@/test/helpers/NpatchBeamMetadata");
const eq=(a:unknown,b:unknown)=>expect(a).toEqual(b);
const baselines=new Map<string,ReturnType<typeof beamMetadataBattle>>();
for(const c of beamCases)test("authored selected beam emission/impact metadata "+c.name,()=>{
    const r=beamMetadataBattle(c),plain=beamMetadataBattle(c,undefined,false);
    compareBeamGameplay(r,plain,eq);
    verifyBeamMetadata(c,r,eq);
    if(c.stock){
        const name=c.name.replace("-stock","");
        const base=baselines.get(name)??beamMetadataBattle({...c,stock:false});
        compareBeamGameplay(r,base,eq);
        eq(r.presentation.map(p=>p.visual),base.presentation.map(p=>p.visual));
    }else baselines.set(c.name,r);
    if(process.env.RA2_BEAM_TRACE==="yes")console.log("B14",c.name,JSON.stringify({emissions:r.emissions,hits:r.hits,detonations:r.detonations,trace:r.trace}));
});
