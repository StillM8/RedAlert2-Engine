import {expect,test} from "bun:test";
import * as THREE from "three";
import {assertEmpTemporalPresentation,empTemporalCases} from "../helpers/AresEmpTemporalPresentationAssertions";

async function withThree<T>(run:()=>T|Promise<T>):Promise<T>{
    const root=globalThis as any,keys=["window","THREE"];
    const descriptors=keys.map(key=>Object.getOwnPropertyDescriptor(root,key));
    try{
        Object.defineProperty(root,"window",{configurable:true,writable:true,value:root});
        Object.defineProperty(root,"THREE",{configurable:true,writable:true,value:THREE});
        return await run();
    }finally{
        keys.forEach((key,i)=>{if(descriptors[i])Object.defineProperty(root,key,descriptors[i]!);else delete root[key];});
    }
}
const {runEmpTemporalPresentation}=await withThree(()=>import("../helpers/AresEmpTemporalPresentation"));
for(const mode of empTemporalCases)test("authored EMP sparkle versus temporal erasure: "+mode,async()=>{
    await withThree(()=>{
        const r=runEmpTemporalPresentation(mode),detached=runEmpTemporalPresentation(mode,false);
        assertEmpTemporalPresentation(mode,r,detached);
        expect(r.rows.map(s=>s.state.hash)).toEqual(detached.rows.map(s=>s.state.hash));
    });
});
