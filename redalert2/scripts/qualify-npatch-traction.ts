import assert from "node:assert/strict";
import {chromium} from "playwright";
import {tractionCases} from "../src/test/helpers/NpatchTractionCases";
import {verifyTractionCase} from "../src/test/helpers/NpatchTractionAssertions";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-traction.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/traction")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored suspended link</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/traction");await page.waitForFunction(()=>typeof(window as any).runTractionCases==="function");
    const results=await page.evaluate(()=>(window as any).runTractionCases());
    assert.deepEqual(Object.keys(results),[...tractionCases]);
    const failures:string[]=[];
    for(const mode of tractionCases){
        const {actual,silent}=results[mode];
        const observed=actual.trace.filter((t:any)=>t.visual.pixels).map((t:any)=>({tick:t.logical.tick,held:t.logical.trait.active,
            sourceAlive:t.logical.sourceAlive,targetAlive:t.logical.targetAlive,cloaked:t.logical.cloaked,hidden:t.logical.hidden,
            count:t.visual.count,camera:t.visual.onCamera,cyan:t.visual.pixels.cyan}));
        console.log("FRAME",mode,JSON.stringify(observed));
        try{
            assert.equal(actual.realShape,true);assert.deepEqual(actual.trace.map((t:any)=>t.logical),silent.trace.map((t:any)=>t.logical));
            verifyTractionCase(mode,actual,assert.deepEqual);
            for(const frame of observed){
                if(frame.count&&frame.camera)assert(frame.cyan>0,"Visible held link did not rasterize");
                else assert.equal(frame.cyan,0,"Hidden/released link leaked pixels");
            }
            console.log("PASS",mode,actual.acquired,actual.released,actual.trace.length);
        }catch(e){failures.push(mode);console.error("FAIL",mode,e);}
    }
    assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
    console.log("PASS actual authored suspended link cases",browser.version());
}finally{await browser.close();}
