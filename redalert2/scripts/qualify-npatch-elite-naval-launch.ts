import assert from "node:assert/strict";
import {chromium} from "playwright";
import {eliteNavalLaunchCases} from "../src/test/helpers/NpatchEliteNavalLaunchCases";
import {verifyEliteNavalLaunch} from "../src/test/helpers/NpatchEliteNavalLaunchAssertions";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-elite-naval-launch.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/rank")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored ranked naval virtual launch</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/rank");await page.waitForFunction(()=>typeof(window as any).runEliteNavalLaunch==="function");
    const results=await page.evaluate(()=>(window as any).runEliteNavalLaunch());
    assert.deepEqual(Object.keys(results),eliteNavalLaunchCases.map(c=>c.name));
    for(const c of eliteNavalLaunchCases){
        const {actual,repeat}=results[c.name];verifyEliteNavalLaunch(c,actual,assert.deepEqual);assert.deepEqual(actual,repeat);
        console.log("PASS",c.name,JSON.stringify({ticks:actual.trace.length,meta:actual.meta,commands:actual.commands,
            phases:actual.phases.map(({events,...p}:any)=>p),events:actual.events}));
    }
    assert.deepEqual(errors,[]);
    console.log("PASS ten actual ranked naval virtual launch worlds repeated",browser.version());
}finally{await browser.close();}
