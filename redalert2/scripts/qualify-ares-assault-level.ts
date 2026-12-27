import assert from "node:assert/strict";
import { chromium } from "playwright";
import { assaultLevelCases } from "../src/test/helpers/AresAssaultLevelSkirmish";
import { assertAssaultLevel } from "../src/test/helpers/AresAssaultLevelAssertions";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-assault-level.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/assault-level")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored Ordinary Garrison</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/assault-level");await page.waitForFunction(()=>typeof(window as any).runAssaultLevel==="function");
    const r=await page.evaluate(()=>(window as any).runAssaultLevel());
    assert.deepEqual(Object.keys(r),[...assaultLevelCases]);
    for(const mode of assaultLevelCases)assertAssaultLevel(mode,r[mode]);
    assert.deepEqual(errors,[]);
    console.log("PASS authored negative Assaulter.Level ordinary occupancy, live ownership, neutral/raid, capacity and existing hostile rejection",JSON.stringify(r));
}finally{await browser.close();}
