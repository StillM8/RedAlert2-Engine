import {expect,test} from "bun:test";
import * as THREE from "three";
import {assertMirroredSalvoOrigins,mirroredSalvoCases} from "../helpers/NpatchMirroredSalvoOriginsAssertions";

async function withThree<T>(run:()=>T|Promise<T>):Promise<T>{
    const root=globalThis as any,keys=["window","THREE"],descriptors=keys.map(k=>Object.getOwnPropertyDescriptor(root,k));
    try{
        Object.defineProperty(root,"window",{configurable:true,writable:true,value:root});
        Object.defineProperty(root,"THREE",{configurable:true,writable:true,value:THREE});
        return await run();
    }finally{
        keys.forEach((k,i)=>{if(descriptors[i])Object.defineProperty(root,k,descriptors[i]!);else delete root[k];});
    }
}
const {runMirroredSalvoOrigins}=await withThree(()=>import("../helpers/NpatchMirroredSalvoOrigins"));
for(const cfg of mirroredSalvoCases)test("B43 authored fictional mirrored sprite origin "+JSON.stringify(cfg),async()=>{
    await withThree(()=>{
        const r=runMirroredSalvoOrigins(cfg),detached=runMirroredSalvoOrigins(cfg,false);
        assertMirroredSalvoOrigins(cfg,r,detached);
        expect(r.trace.map(s=>s.hash)).toEqual(detached.trace.map(s=>s.hash));
    });
});
