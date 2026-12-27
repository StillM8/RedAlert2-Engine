import assert from "node:assert/strict";
import { chromium } from "playwright";
import { assertSecretLabPlan } from "../src/test/helpers/AresSecretLabPlanAssertions";
import { secretLabCases } from "../src/test/helpers/AresSecretLabPlanSkirmish";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-secret-lab.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/secret-lab")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored Secret Lab</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/secret-lab");await page.waitForFunction(()=>typeof(window as any).runSecretLabPlan==="function");
    const results=await page.evaluate(()=>(window as any).runSecretLabPlan());
    assert.deepEqual(Object.keys(results),[...secretLabCases]);
    for(const mode of secretLabCases)assertSecretLabPlan(mode,results[mode]);
    assert.deepEqual(errors,[]);
    console.log("PASS authored Secret Lab capture, per-building plan, real paid production, sale/revocation, strict restore and legacy precedence worlds",JSON.stringify(results));
}finally{await browser.close();}
