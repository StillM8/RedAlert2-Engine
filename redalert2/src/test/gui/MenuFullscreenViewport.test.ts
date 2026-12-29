import { expect, test } from "bun:test";
import * as THREE from "three";
function saveGlobal(name:string){
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,name);
    return ()=>{if(descriptor)Object.defineProperty(globalThis,name,descriptor);else Reflect.deleteProperty(globalThis,name);};
}
const { Application }=await (async()=>{
    const restoreWindow=saveGlobal("window"),restoreThree=saveGlobal("THREE");
    try{
        Object.defineProperty(globalThis,"window",{configurable:true,writable:true,value:globalThis});
        Object.defineProperty(globalThis,"THREE",{configurable:true,writable:true,value:THREE});
        return await import("@/Application");
    }finally{restoreWindow();restoreThree();}
})();
import { inGameViewportActive } from "@/gui/inGameViewport";

// Other authored renderer tests install window=globalThis or {THREE}
// without Location. These viewport tests exercise the ordinary browser
// policy, not whichever shell global an earlier test left behind.
function withBrowserViewport(run:()=>void){
    const restoreWindow=saveGlobal("window"),restoreBuild=saveGlobal("__RA2_TAURI_BUILD__");
    const previousViewport=inGameViewportActive.value;
    try{
        Object.defineProperty(globalThis,"window",{configurable:true,writable:true,
            value:{location:new URL("https://viewport-fixture.invalid/")}});
        Object.defineProperty(globalThis,"__RA2_TAURI_BUILD__",{configurable:true,writable:true,value:false});
        run();
    }finally{
        inGameViewportActive.value=previousViewport;
        restoreBuild();restoreWindow();
    }
}

// Exercise the actual application viewport policy, not a duplicate helper.
test("fixed menu art remains fully addressable on small desktop fullscreen displays",()=>withBrowserViewport(()=>{
    const app=Object.create(Application.prototype) as any;
    inGameViewportActive.value=false;
    expect(app.computeViewportSize(true,{width:740,height:550},false)).toEqual({width:800,height:600});
    expect(app.computeViewportSize(true,{width:1140,height:760},false)).toEqual({width:1140,height:760});
    expect(app.computeViewportSize(true,{width:1000,height:500},false)).toEqual({width:1000,height:600});
    expect(app.computeViewportSize(true,{width:640,height:900},false)).toEqual({width:800,height:900});
    inGameViewportActive.value=true;
    expect(app.computeViewportSize(true,{width:740,height:550},false)).toEqual({width:740,height:550});
}));
test("mobile layout preserves the logical menu and match aspect policies",()=>withBrowserViewport(()=>{
    const app=Object.create(Application.prototype) as any;
    inGameViewportActive.value=false;
    expect(app.computeViewportSize(true,{width:390,height:844},true)).toEqual({width:800,height:1730});
    expect(app.computeViewportSize(false,{width:390,height:844},true)).toEqual({width:800,height:600});
    inGameViewportActive.value=true;
    expect(app.computeViewportSize(false,{width:390,height:844},true)).toEqual({width:800,height:480});
}));
test("viewport fixture restores a prior location-less renderer window and native build marker",()=>{
    const restoreWindow=saveGlobal("window"),restoreBuild=saveGlobal("__RA2_TAURI_BUILD__");
    const previousViewport=inGameViewportActive.value;
    try{
        Object.defineProperty(globalThis,"window",{configurable:true,writable:true,value:{THREE}});
        Object.defineProperty(globalThis,"__RA2_TAURI_BUILD__",{configurable:true,writable:true,value:true});
        const beforeWindow=Object.getOwnPropertyDescriptor(globalThis,"window");
        const beforeBuild=Object.getOwnPropertyDescriptor(globalThis,"__RA2_TAURI_BUILD__");
        inGameViewportActive.value=true;
        withBrowserViewport(()=>{
            const app=Object.create(Application.prototype) as any;
            inGameViewportActive.value=false;
            expect(app.computeViewportSize(true,{width:740,height:550},false)).toEqual({width:800,height:600});
        });
        expect(Object.getOwnPropertyDescriptor(globalThis,"window")).toEqual(beforeWindow);
        expect(Object.getOwnPropertyDescriptor(globalThis,"__RA2_TAURI_BUILD__")).toEqual(beforeBuild);
        expect(inGameViewportActive.value).toBe(true);
    }finally{inGameViewportActive.value=previousViewport;restoreBuild();restoreWindow();}
});
