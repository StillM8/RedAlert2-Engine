import assert from "node:assert/strict";
import { chromium } from "playwright";
import { phobosSaleCases } from "../src/test/helpers/AresDockSaleSkirmish";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-sale-presentation.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/sales")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored Phobos Sale</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/sales");await page.waitForFunction(()=>typeof(window as any).runPhobosSale==="function");
    const results=await page.evaluate(()=>(window as any).runPhobosSale());
    assert.deepEqual(Object.keys(results),[...phobosSaleCases]);
    for(const mode of phobosSaleCases){
        const result=results[mode],building=mode.endsWith("building");
        const sold=mode!=="blocked",present=sold&&!mode.startsWith("stock"),custom=!mode.startsWith("default");
        assert.deepEqual(result.sales.map((s:any)=>[s.owner,s.name]),sold?[["Blue",building?"DEPOT":"MAINTVAN"]]:[]);
        assert.equal(result.refund,sold?(building?375:120):0);
        assert.deepEqual(result.voices,present?[
            {owner:"Blue",name:custom?"AuthoredSaleSound":"AuthoredDefaultSale",channel:"Effect"},
            {owner:"Blue",name:custom?"EVA_AuthoredSale":building?"EVA_StructureSold":"EVA_UnitSold",channel:"EVA"}
        ]:[]);
    }
    for(const [a,b] of [["building","default-building"],["vehicle","default-vehicle"]]){
        assert.equal(results[a].hash,results[b].hash);assert.equal(results[a].tick,results[b].tick);
        assert.deepEqual(results[a].sales,results[b].sales);
    }
    assert.deepEqual(errors,[]);
    console.log("PASS seven authored Phobos owner-only sale presentations and identical world hashes",JSON.stringify(results));
}finally{await browser.close();}
