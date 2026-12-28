import assert from "node:assert/strict";
import {chromium} from "playwright";
import {aiTractionRangeCases} from "../src/test/helpers/NpatchAiTractionRangeCases";
import {verifyAiTractionRange} from "../src/test/helpers/NpatchAiTractionRangeAssertions";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-ai-traction-range.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/traction")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored AI logical traction range</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/traction");await page.waitForFunction(()=>typeof(window as any).runAiTractionRange==="function");
    const results=await page.evaluate(()=>(window as any).runAiTractionRange());
    assert.deepEqual(Object.keys(results),aiTractionRangeCases.map(c=>c.name));
    for(const c of aiTractionRangeCases){
        const {actual,repeat}=results[c.name];verifyAiTractionRange(c,actual,assert.deepEqual);assert.deepEqual(actual,repeat);
        console.log("PASS",c.name,JSON.stringify({ticks:actual.trace.length,meta:actual.meta,commands:actual.commands,
            phases:actual.phases.map(({events,emissions,...p}:any)=>p),events:actual.events,emissions:actual.emissions,
            changes:actual.trace.filter((p:any,i:number)=>i===0||p.inRange!==actual.trace[i-1].inRange||
                p.hold.active!==actual.trace[i-1].hold.active||p.sourceTarget!==actual.trace[i-1].sourceTarget)
                .map((p:any)=>({tick:p.tick,inRange:p.inRange,sourceCell:p.sourceCell,targetCell:p.targetCell,hold:p.hold,hp:p.hp,target:p.sourceTarget}))}));
    }
    assert.deepEqual(errors,[]);
    console.log("PASS nine actual AI logical traction worlds repeated",browser.version());
}finally{await browser.close();}
