import assert from "node:assert/strict";
import {chromium} from "playwright";
import {dominatorScoreCases} from "../src/test/helpers/NpatchDominatorScoreCases";
import {verifyDominatorScore} from "../src/test/helpers/NpatchDominatorScoreAssertions";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-dominator-score.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/score")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored dominator scoring</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/score");await page.waitForFunction(()=>typeof(window as any).runDominatorScore==="function");
    const results=await page.evaluate(()=>(window as any).runDominatorScore());
    assert.deepEqual(Object.keys(results),dominatorScoreCases.map(c=>c.name));
    for(const c of dominatorScoreCases){
        const {actual,repeat}=results[c.name];verifyDominatorScore(c,actual,assert.deepEqual);assert.deepEqual(actual,repeat);
        console.log("PASS",c.name,JSON.stringify({ticks:actual.trace.length,caster:actual.caster,local:actual.local,allies:actual.allies,meta:actual.meta,
            phases:actual.phases.map(({events,...p}:any)=>p),events:actual.events}));
    }
    assert.deepEqual(errors,[]);
    console.log("PASS eleven actual charged dominator score worlds repeated",browser.version());
}finally{await browser.close();}
