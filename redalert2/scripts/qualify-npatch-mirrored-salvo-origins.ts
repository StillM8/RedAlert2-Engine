import {chromium} from "playwright";
import assert from "node:assert/strict";
import {assertMirroredSalvoOrigins,mirroredSalvoCases} from "@/test/helpers/NpatchMirroredSalvoOriginsAssertions";
import type {runMirroredSalvoOrigins} from "@/test/helpers/NpatchMirroredSalvoOrigins";

const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-mirrored-salvo-origins.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    const origin="http://127.0.0.1:4471";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runMirroredSalvoOrigins==="function");
    let hashes=0,sprites=0;
    for(const cfg of mirroredSalvoCases){
        const [r,detached]:ReturnType<typeof runMirroredSalvoOrigins>[]=await page.evaluate(c=>(window as any).runMirroredSalvoOrigins(c),cfg);
        assert(r.isBrowser);
        assertMirroredSalvoOrigins(cfg,r,detached,true);
        hashes+=r.trace.length;sprites+=r.visuals.length;
        console.log(JSON.stringify({cfg,ready:r.ready.tick,origin:r.origins.map(o=>({tick:o.tick,position:o.origin,face:o.facing})),
            pixels:r.visuals.map(v=>v.pixels),hashSamples:r.trace.length,removals:r.removals.length}));
    }
    assert.deepEqual(errors,[]);
    console.log(mirroredSalvoCases.length+" offline B43 fictional sprite salvo scenarios, "+sprites+" GPU-visible actual spawned sprites and "+hashes+" exact attached/detached simulation samples, no page errors, external resources or sockets");
}finally{await browser.close();}
