// Authored actual Chromium two-column HUD pointer qualification. No retail
// files, audio, synthetic game commands, or external requests.
// RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-sidebar-pointer.ts
import assert from "node:assert/strict";
import path from "node:path";
import { tmpdir } from "node:os";
import { mkdtemp, rm } from "node:fs/promises";
import { build } from "vite";
import { chromium, type Page } from "@playwright/test";
import { clickLogicalViewportPoint } from "./playtest-pointer";
const src=path.resolve(import.meta.dir,"../src");
const out=await mkdtemp(path.join(tmpdir(),"ra2-sidebar-pointer-"));
let server:ReturnType<typeof Bun.serve>|undefined;
try{
 await build({configFile:false,publicDir:false,logLevel:"warn",resolve:{alias:{"@":src},dedupe:["react","react-dom","three"]},
    define:{__RA2_TAURI_BUILD__:"false","process.env.NODE_ENV":JSON.stringify("production")},
    build:{target:"es2022",outDir:out,minify:false,lib:{entry:path.join(src,"test/helpers/BrowserSidebarPointer.ts"),formats:["es"],fileName:()=>"sidebar.js"}}});
 server=Bun.serve({hostname:"127.0.0.1",port:0,fetch(req){
    const name=new URL(req.url).pathname;
    if(name==="/")return new Response("<!doctype html><title>Authored sidebar pointer gate</title><body></body>",{headers:{"Content-Type":"text/html","Content-Security-Policy":"connect-src 'self'"}});
    if(!/^\/[a-zA-Z0-9._-]+\.(js|wasm|css)$/.test(name))return new Response("Not found",{status:404});
    return new Response(Bun.file(path.join(out,name.slice(1))));
 }});
 const origin=new URL(server.url).origin;
 const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||process.env.PLAYTEST_CHROME||undefined,headless:true,args:["--no-sandbox"]});
 const errors:string[]=[];const external:string[]=[];
 try{
    const context=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:"block"});
    await context.route("**/*",r=>{if(new URL(r.request().url()).origin!==origin){external.push(r.request().url());return r.abort();}return r.continue();});
    const open=async(scale:number)=>{
        const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
        await page.goto(origin);
        await page.evaluate(async scale=>{const load=(path:string)=>import(path);const f=await load("/sidebar.js");f.mount(scale);},scale);
        await page.waitForFunction(()=>!!(window as any).__sidebarFixture);
        return page;
    };
    const read=(p:Page)=>p.evaluate(()=>(window as any).__sidebarFixture.read());
    const locked=(p:Page)=>p.waitForFunction(()=>!!document.pointerLockElement,undefined,{timeout:5000,polling:50});
    const point=(p:Page,i:number)=>p.evaluate(i=>(window as any).__sidebarFixture.point(i),i);
    // Explicit diagnostic red baseline for this Chromium build, not a
    // requirement that every browser mishandle absolute pointer-lock motion.
    if(process.env.RA2_POINTER_SHOW_UNSAFE==="1"){
        const p=await open(1);
        try{
            await p.mouse.click(1164,252);await locked(p);
            await p.mouse.click(1227,252);await p.waitForTimeout(300);
            console.log("UNSAFE ABSOLUTE LOCKED BASELINE",JSON.stringify(await read(p)));
        }finally{await p.close();}
    }
    for(const [scale,resize] of [[1,1],[.975,.975],[1,.94]]){
        const p=await open(scale);
        try{
            const getPointer=()=>(window as any).__sidebarFixture.read().virtual;
            const first=await clickLogicalViewportPoint(p,await point(p,0),"left",getPointer);
            await locked(p);
            let state=await read(p);
            assert.deepEqual(state.hits,["TESTPOWER"]);assert.deepEqual(state.wire[0].bytes,[0,0,1,0,0,0,2,1,0]);
            assert.equal(state.queue[0].items[0].technoTypeName,"TESTPOWER");
            if(resize!==scale)await p.evaluate(next=>(window as any).__sidebarFixture.resize(next),resize);
            const second=await clickLogicalViewportPoint(p,await point(p,1),"left",getPointer);
            await locked(p);state=await read(p);
            assert.deepEqual(state.hits,["TESTPOWER","TESTBARR"]);
            assert.deepEqual(state.wire[1].bytes,[1,0,2,0,0,0,2,1,0]);
            assert.equal(state.queue[1].items[0].technoTypeName,"TESTBARR");
            assert.equal(second.wasLocked,true);
            assert.equal(state.hovers.at(-1),"TESTBARR");
            // Existing save/resume gate right-clicks the same UI after an
            // earlier real click. Verify the intended normal Pause action.
            const pause=await clickLogicalViewportPoint(p,await point(p,1),"right",getPointer);
            state=await read(p);
            assert.deepEqual(state.wire[2].bytes,[1,2]);assert.equal(state.queue[1].status,2);
            console.log("PASS real left/right HUD clicking, authored actions, scale/resize",JSON.stringify({scale,resize,first,second,pause,state}));
        }finally{await p.close();}
    }
    assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 }finally{await browser.close();}
}finally{server?.stop(true);await rm(out,{recursive:true,force:true});}
