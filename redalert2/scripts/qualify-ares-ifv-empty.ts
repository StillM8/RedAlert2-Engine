// Paid authored vehicle and engineer, real board / repair / unload / attack.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { assertIfvEmpty } from "../src/test/helpers/AresIfvEmptyAssertions";
const origin="http://127.0.0.1:19791";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-ifv-empty.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],external:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/ifv")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored IFV reset</title><script type="module" src="/bundle.js"></script>'});
        external.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/ifv");await page.waitForFunction(()=>typeof(window as any).runIfvEmpty==="function");
    const results=[];
    for(const kind of ["explicit","legacy","stock"] as const){
        const result=await page.evaluate(kind=>(window as any).runIfvEmpty({kind}),kind);
        console.log("IFV EMPTY",JSON.stringify({kind,result}));
        assertIfvEmpty(kind,result);
        results.push(result);
    }
    assert.equal(results.length,3);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log(JSON.stringify({chromium:browser.version(),scenarios:3,pageErrors:errors.length,externalRequests:external.length}));
}finally{await browser.close();}
