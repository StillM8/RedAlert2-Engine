import { expect, test } from "bun:test";
import * as THREE from "three";
const savedWindow=Object.getOwnPropertyDescriptor(globalThis,"window");
Object.defineProperty(globalThis,"window",{configurable:true,writable:true,value:globalThis});
const savedThree=Object.getOwnPropertyDescriptor(globalThis,"THREE");
Object.defineProperty(globalThis,"THREE",{configurable:true,writable:true,value:THREE});
const { Application }=await import("@/Application");
if(savedWindow)Object.defineProperty(globalThis,"window",savedWindow);else delete (globalThis as any).window;
if(savedThree)Object.defineProperty(globalThis,"THREE",savedThree);else delete (globalThis as any).THREE;
import { inGameViewportActive } from "@/gui/inGameViewport";

// Exercise the actual application viewport policy, not a duplicate helper.
test("fixed menu art remains fully addressable on small desktop fullscreen displays",()=>{
    const app=Object.create(Application.prototype) as any;
    try{
        inGameViewportActive.value=false;
        expect(app.computeViewportSize(true,{width:740,height:550},false)).toEqual({width:800,height:600});
        expect(app.computeViewportSize(true,{width:1140,height:760},false)).toEqual({width:1140,height:760});
        expect(app.computeViewportSize(true,{width:1000,height:500},false)).toEqual({width:1000,height:600});
        expect(app.computeViewportSize(true,{width:640,height:900},false)).toEqual({width:800,height:900});
        inGameViewportActive.value=true;
        expect(app.computeViewportSize(true,{width:740,height:550},false)).toEqual({width:740,height:550});
    }finally{inGameViewportActive.value=false}
});
test("mobile layout preserves the logical menu and match aspect policies",()=>{
    const app=Object.create(Application.prototype) as any;
    try{
        inGameViewportActive.value=false;
        expect(app.computeViewportSize(true,{width:390,height:844},true)).toEqual({width:800,height:1730});
        expect(app.computeViewportSize(false,{width:390,height:844},true)).toEqual({width:800,height:600});
        inGameViewportActive.value=true;
        expect(app.computeViewportSize(false,{width:390,height:844},true)).toEqual({width:800,height:480});
    }finally{inGameViewportActive.value=false}
});
