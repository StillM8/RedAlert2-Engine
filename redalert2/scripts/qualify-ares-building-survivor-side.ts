import assert from "node:assert/strict";
import { chromium } from "playwright";
import { survivorCases } from "../src/test/helpers/AresBuildingSurvivorSide";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-building-survivor-side.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/survivors")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored Building Crew</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/survivors");await page.waitForFunction(()=>typeof(window as any).runBuildingSurvivors==="function");
    const results=await page.evaluate(()=>(window as any).runBuildingSurvivors());
    assert.deepEqual(Object.keys(results),[...survivorCases]);
    for(const mode of survivorCases){
        const owner=mode==="capture"?"Blue":"Amber";
        const type=mode==="capture"?"RIGGER":mode==="original"?"STEWARD":"BASIC";
        assert.deepEqual(results[mode],{initial:"Amber",owner,crew:mode==="uncrewed"?[]:[{type,owner,owned:true,health:65}],
            shots:mode==="sale"?0:1,sales:mode==="sale"?1:0,deaths:mode==="sale"?0:1});
    }
    assert.deepEqual(errors,[]);
    console.log("PASS nine authored current-owner survivor, capture, sale and exclusion matches",JSON.stringify(results));
}finally{await browser.close();}
