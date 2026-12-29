import assert from "node:assert/strict";
import { chromium } from "playwright";
import { assertTunnelSkirmish } from "../src/test/helpers/AresTunnelAssertions";
import { tunnelCases } from "../src/test/helpers/AresTunnelSkirmish";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-tunnel.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/tunnel")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored Tunnel Networks</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/tunnel");await page.waitForFunction(()=>typeof(window as any).runTunnel==="function");
    const results=await page.evaluate(()=>(window as any).runTunnel());
    assert.deepEqual(Object.keys(results),[...tunnelCases]);
    for(const mode of tunnelCases)assertTunnelSkirmish(mode,results[mode]);
    assert.deepEqual(errors,[]);
    console.log("PASS authored shared tunnel FIFO, ordinary ground entry/ejection, capacity, ownership, loss/sale and strict mixed-container restore",JSON.stringify(results));
}finally{await browser.close();}
