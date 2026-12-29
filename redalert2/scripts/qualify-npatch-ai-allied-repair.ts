import assert from "node:assert/strict";
import {chromium} from "playwright";
import {aiAlliedRepairCases} from "../src/test/helpers/NpatchAiAlliedRepairCases";
import {verifyAiAlliedRepair} from "../src/test/helpers/NpatchAiAlliedRepairAssertions";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-ai-allied-repair.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/repair")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored AI allied repair</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/repair");await page.waitForFunction(()=>typeof(window as any).runAiAlliedRepair==="function");
    const results=await page.evaluate(()=>(window as any).runAiAlliedRepair());
    assert.deepEqual(Object.keys(results),aiAlliedRepairCases.map(c=>c.name));
    for(const c of aiAlliedRepairCases){
        const {actual,repeat}=results[c.name];verifyAiAlliedRepair(c,actual,assert.deepEqual);assert.deepEqual(actual,repeat);
        console.log("PASS",c.name,JSON.stringify({ticks:actual.trace.length,meta:actual.meta,commands:actual.commands,
            phases:actual.phases.map(({events,...p}:any)=>p),events:actual.events,
            transitions:actual.trace.filter((p:any,i:number)=>i===0||p.hp!==actual.trace[i-1].hp||
                p.repairTarget!==actual.trace[i-1].repairTarget||p.repairTask?.type!==actual.trace[i-1].repairTask?.type||
                JSON.stringify(p.repairCell)!==JSON.stringify(actual.trace[i-1].repairCell))
                    .map((p:any)=>({tick:p.tick,hp:p.hp,cell:p.repairCell,target:p.repairTarget,task:p.repairTask?.type,options:p.repairTask?.options}))}));
    }
    assert.deepEqual(errors,[]);
    console.log("PASS thirteen actual AI allied repair worlds repeated",browser.version());
}finally{await browser.close();}
