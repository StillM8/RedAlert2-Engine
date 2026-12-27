import {expect,test} from "bun:test";
import * as THREE from "three";
import {assertPulledMoveSound,pulledMoveCases} from "../helpers/NpatchPulledMoveSoundAssertions";

// The legacy particle-module import needs THREE, but do not leave a fake
// window in the shared Bun process or change any following test's globals.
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
const {runPulledMoveSound}=await withThree(()=>import("../helpers/NpatchPulledMoveSound"));
for(const cfg of pulledMoveCases)test("B19 ordinary logical hold MoveSound "+JSON.stringify(cfg),async()=>{
    await withThree(()=>{
        const r=runPulledMoveSound(cfg),detached=runPulledMoveSound(cfg,false);
        assertPulledMoveSound(cfg,r,detached);
        expect(r.trace.map(t=>t.state.hash)).toEqual(detached.trace.map(t=>t.state.hash));
    });
});
