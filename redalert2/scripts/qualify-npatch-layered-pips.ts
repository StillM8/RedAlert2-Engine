import assert from "node:assert/strict";
import {chromium} from "playwright";
import {pipLayerCases} from "../src/test/helpers/NpatchLayeredPipCases";
import {compareLayeredPipGameplay,verifyLayeredPips} from "../src/test/helpers/NpatchLayeredPipAssertions";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-layered-pips.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/pips")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored layered infantry pips</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/pips");await page.waitForFunction(()=>typeof(window as any).runLayeredPips==="function");
    const results=await page.evaluate(()=>(window as any).runLayeredPips());
    assert.deepEqual(Object.keys(results),pipLayerCases.map(c=>c.name));
    for(const c of pipLayerCases){
        const {actual,silent}=results[c.name];
        compareLayeredPipGameplay(actual,silent,assert.deepEqual);
        assert.equal(actual.realCanvas,true);
        // Keep compact evidence for the actual palette and raster before
        // asserting the exact independently authored fixture colors.
        console.log("SAMPLE",c.name,JSON.stringify({ticks:actual.trace.length,effective:actual.effective,
            phases:actual.phases.map((p:any)=>({name:p.label,cargo:p.visual.cargo,garrison:p.visual.garrison}))}));
        verifyLayeredPips(c,actual,assert.deepEqual,true);
        console.log("PASS",c.name);
    }
    assert.deepEqual(errors,[]);
    console.log("PASS nine actual layered cargo and generic occupation worlds",browser.version());
}finally{await browser.close();}
