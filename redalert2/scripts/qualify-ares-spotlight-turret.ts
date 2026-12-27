import assert from "node:assert/strict";
import { chromium } from "playwright";
import { assertSpotlightTurret } from "../src/test/helpers/AresSpotlightTurretAssertions";
import { spotlightTurretCases } from "../src/test/helpers/AresSpotlightTurretSkirmish";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-spotlight-turret.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/spotlight-turret")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored Spotlight Turret</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/spotlight-turret");await page.waitForFunction(()=>typeof(window as any).runSpotlightTurret==="function");
    const results=await page.evaluate(()=>(window as any).runSpotlightTurret());
    assert.deepEqual(Object.keys(results),[...spotlightTurretCases]);
    for(const mode of spotlightTurretCases)assertSpotlightTurret(mode,results[mode]);
    assert.deepEqual(errors,[]);
    console.log("PASS authored real stationary-hull attack orders, current turret versus body spotlight, no-turret/stock controls and trigger 66",JSON.stringify(results));
}finally{await browser.close();}
