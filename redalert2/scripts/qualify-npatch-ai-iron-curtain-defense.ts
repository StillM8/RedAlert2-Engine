import assert from "node:assert/strict";
import {chromium} from "playwright";
import {verifyAiIronCurtainDefense} from "../src/test/helpers/NpatchAiIronCurtainDefenseAssertions";
// Bundle the shared cases separately from the browser's actual runtime import.
import {defenseCases} from "../src/test/helpers/NpatchAiIronCurtainDefenseCases";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-ai-iron-curtain-defense.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/defense")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored AI defense after temporary protection</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/defense");await page.waitForFunction(()=>typeof(window as any).runAiIronCurtainDefense==="function");
    const results=await page.evaluate(()=>(window as any).runAiIronCurtainDefense());
    assert.deepEqual(Object.keys(results),defenseCases.map(c=>c.name));
    for(const c of defenseCases){
        const {actual,repeat}=results[c.name];
        verifyAiIronCurtainDefense(c,actual,assert.deepEqual);assert.deepEqual(actual,repeat);
        console.log("PASS",c.name,JSON.stringify({ticks:actual.trace.length,owners:actual.owners,actions:actual.actionWitness,
            changes:actual.trace.filter((p:any,i:number)=>i===0||p.target!==actual.trace[i-1].target||p.active!==actual.trace[i-1].active)
                .map((p:any)=>({tick:p.tick,active:p.active,target:p.target,hp:p.hp,cells:p.cells})),events:actual.events}));
    }
    assert.deepEqual(errors,[]);
    console.log("PASS eleven actual AI owned static defense worlds repeated",browser.version());
}finally{await browser.close();}
