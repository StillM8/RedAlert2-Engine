import assert from "node:assert/strict";
import {chromium} from "playwright";
import {prismReadinessCases} from "../src/test/helpers/NpatchPrismReadinessCases";
import {comparePrismReadinessGameplay,verifyPrismReadiness} from "../src/test/helpers/NpatchPrismReadinessAssertions";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-prism-readiness.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/readiness")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored paid prism readiness</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/readiness");await page.waitForFunction(()=>typeof(window as any).runPrismReadiness==="function");
    const results=await page.evaluate(()=>(window as any).runPrismReadiness());
    assert.deepEqual(Object.keys(results),[...prismReadinessCases]);
    for(const mode of prismReadinessCases){
        const {actual,silent}=results[mode];
        comparePrismReadinessGameplay(actual,silent,assert.deepEqual);verifyPrismReadiness(mode,actual,assert.deepEqual);
        for(const visual of actual.visuals){
            assert(visual.pixels.count>0&&visual.pixels.nearStart>0&&visual.pixels.nearMid>0,"Real support effect did not rasterize near its actual endpoints");
        }
        console.log("PASS",mode,JSON.stringify({ticks:actual.trace.length,ticket:actual.ticket,placements:actual.placements,
            statuses:actual.statuses,sales:actual.sales,phases:actual.phases.map((p:any)=>({name:p.label,hp:[p.before.hp,p.after.hp],
            fires:p.fires,beams:p.beams})),visuals:actual.visuals}));
    }
    assert.deepEqual(errors,[]);
    console.log("PASS ten actual paid prism readiness worlds",browser.version());
}finally{await browser.close();}
