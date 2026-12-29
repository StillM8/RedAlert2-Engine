import assert from "node:assert/strict";
import {chromium} from "playwright";
import {roofCases} from "../src/test/helpers/NpatchFactoryRoof";
import {verifyRoofCase,compareRoofCases} from "../src/test/helpers/NpatchFactoryRoofAssertions";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-factory-roof.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/roofs")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored factory roof</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/roofs");await page.waitForFunction(()=>typeof(window as any).runFactoryRoofs==="function");
    const results=await page.evaluate(()=>(window as any).runFactoryRoofs());
    assert.deepEqual(Object.keys(results),[...roofCases]);
    for(const mode of roofCases){
        const r=results[mode];
        assert.equal(r.realShape,true);verifyRoofCase(mode,r,assert.deepEqual);
        const key=mode==="stock-return"?"stock-continuous":mode==="ground-return"?"ground-continuous":"continuous";
        if(!mode.endsWith("continuous")&&mode!=="continuous"){
            const base=results[key];compareRoofCases(base,r,assert.deepEqual);
            for(const s of r.trace.filter((s:any)=>s.visible&&s.gpuFrame)){
                const reference=base.trace.find((x:any)=>x.world.tick===s.world.tick);
                assert.deepEqual(s.gpuFrame,reference.gpuFrame,"WebGL frame differs after returning to the same view");
            }
        }
        const visibleFrames=r.trace.filter((s:any)=>s.visible&&s.gpuFrame);
        assert(visibleFrames.length>=8,"No on-camera WebGL samples");
        assert(visibleFrames.every((s:any)=>s.gpuFrame.calls>0),"No actual WebGL draw calls");
        const idleFrames=visibleFrames.filter((s:any)=>s.world.tick>=r.released);
        assert.equal(new Set(idleFrames.map((s:any)=>s.gpuFrame.checksum)).size,1,"Idle art failed to settle");
        if(mode.endsWith("continuous")||mode==="return-during"){
            const active=visibleFrames.filter((s:any)=>s.world.tick>=r.delivered&&s.world.tick<r.released);
            assert.equal(new Set(active.map((s:any)=>s.gpuFrame.checksum)).size,5,"Opening art did not draw its five distinct frames");
        }
        console.log("PASS",mode,JSON.stringify({delivered:r.delivered,released:r.released,ticks:r.trace.length,
            offscreen:r.trace.filter((s:any)=>!s.visible).length,visibleGpu:visibleFrames.map((s:any)=>({tick:s.world.tick,...s.gpuFrame}))}));
    }
    assert.deepEqual(errors,[]);
    console.log("PASS seven actual paid factory roof/door camera lifecycle cases",browser.version());
}finally{await browser.close();}
