import assert from "node:assert/strict";
import { chromium } from "playwright";
import { queueCases } from "../src/test/helpers/PhobosBuildLimitQueue";
import {summarizeQueueGroup,expectedQueueGroup} from "../src/test/helpers/PhobosBuildLimitQueueAssertions";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-build-limit-queue.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/queue-groups")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored Phobos Build Limit Queue</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/queue-groups");await page.waitForFunction(()=>typeof(window as any).runBuildLimitQueues==="function");
    const results=await page.evaluate(()=>(window as any).runBuildLimitQueues());
    assert.deepEqual(Object.keys(results),[...queueCases]);
    for(const mode of queueCases){
        const result=results[mode];
        assert.equal(result.captured.station,["bulk","ordinary","mixed","multi-record"].includes(mode)?"Amber":"Blue");
        assert.deepEqual(summarizeQueueGroup(result),expectedQueueGroup(mode));
    }
    assert.deepEqual(errors,[]);
    console.log("PASS ten authored Phobos group queue capture, reservation trim, refund and placement matches",JSON.stringify(results));
}finally{await browser.close();}
