import assert from "node:assert/strict";
import { chromium } from "playwright";
import { scriptedDestroyCases } from "../src/test/helpers/ScriptedDestroySkirmish";
import { assertScriptedDestroy } from "../src/test/helpers/ScriptedDestroyAssertions";
import { assertTunnelSkirmish } from "../src/test/helpers/AresTunnelAssertions";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/scripted-destroy.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/scripted-destroy")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored Scripted House Loss</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/scripted-destroy");await page.waitForFunction(()=>typeof(window as any).runScriptedDestroy==="function");
    const r=await page.evaluate(()=>(window as any).runScriptedDestroy());
    assert.deepEqual(Object.keys(r.stock),[...scriptedDestroyCases]);
    for(const mode of scriptedDestroyCases)assertScriptedDestroy(mode,r.stock[mode]);
    assertTunnelSkirmish("land-loss",r.tunnel);
    assert.deepEqual(errors,[]);
    console.log("PASS authored timed retail destruction with normal public EventsApi, no invented kill credit, actual combat and held tunnel losses",JSON.stringify(r));
}finally{await browser.close();}
