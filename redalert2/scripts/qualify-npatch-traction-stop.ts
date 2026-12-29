import assert from "node:assert/strict";
import {chromium} from "playwright";
import {tractionStopCases,verifyTractionStopCase} from "../src/test/helpers/NpatchTractionStopCases";
const origin="http://127.0.0.1:4482";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-traction-stop.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/traction-stop")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored Stop-release</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/traction-stop");await page.waitForFunction(()=>typeof(window as any).runTractionStopCase==="function");
    const results:any[]=[];
    for(const [i,c] of tractionStopCases.entries()){
        const {actual,silent}=await page.evaluate(i=>(window as any).runTractionStopCase(i),i);
        const observations=actual.trace.filter((t:any)=>t.visual.pixels).map((t:any)=>({tick:t.logical.tick,held:t.logical.trait.active,count:t.visual.count,cyan:t.visual.pixels.cyan}));
        assert.equal(actual.realShape,true);
        assert.deepEqual(actual.trace.map((t:any)=>t.logical),silent.trace.map((t:any)=>t.logical));
        assert.deepEqual(actual.stopMeta,silent.stopMeta);
        verifyTractionStopCase(c,actual,assert.deepEqual);
        for(const frame of observations){
            if(frame.count)assert(frame.cyan>0,"Visible held link did not rasterize");
            else assert.equal(frame.cyan,0,"Inactive or nonmagnetic link leaked pixels");
        }
        if(c.mode==="normal"&&!c.options.complex)assert(observations.some((o:any)=>o.tick===actual.acquired&&o.cyan>0));
        assert(observations.some((o:any)=>o.tick>=actual.released&&o.cyan===0));
        results.push(actual);
        console.log(JSON.stringify({name:c.name,acquired:actual.acquired,released:actual.released,stop:actual.stopMeta.wire,
            moved:actual.stopMeta.movedAt,metrics:actual.metrics,observations}));
    }
    for(const [key,wire] of [[results[0],results[1]],[results[2],results[3]]]){
        assert.deepEqual(key.trace.map((t:any)=>t.logical),wire.trace.map((t:any)=>t.logical));
    }
    await page.evaluate(()=>(window as any).disposeTractionStopRenderer());
    assert.deepEqual(errors,[]);
    console.log("12 offline Chromium actual Stop-release cases, render/no-render and key/wire matched; no external resource/socket/page errors",browser.version());
}finally{await browser.close();}
