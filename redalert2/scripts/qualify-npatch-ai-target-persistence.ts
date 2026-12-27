import {chromium} from "playwright";
import assert from "node:assert/strict";
import {persistenceCases,checkPersistencePair} from "@/test/helpers/NpatchAiTargetPersistenceCases";
import type {PersistenceResult} from "@/test/helpers/NpatchAiTargetPersistenceCases";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-ai-target-persistence.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[],origin="http://127.0.0.1:4484";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runAiTargetPersistence==="function");
    let scenarios=0,hashComparisons=0;
    for(const c of persistenceCases){
        const run=()=>page.evaluate(([stock,kind])=>(window as any).runAiTargetPersistence(stock,kind),[c.stock,c.kind]) as Promise<PersistenceResult>;
        const a=await run(),b=await run();scenarios+=2;hashComparisons+=checkPersistencePair(c,a,b);
        console.log(JSON.stringify({case:c,meta:a.meta,ids:a.ids,boarded:a.boarded,records:a.records,phaseAt:a.phaseAt,
            initial:a.original,other:a.other,deaths:a.deaths,fires:a.fires,hits:a.hits,
            after:a.after,chargeStarts:a.trace.filter(t=>t.wait===20).map(t=>({tick:t.tick,target:t.target,wait:t.wait}))}));
    }
    assert.equal(scenarios,16);assert.equal(hashComparisons,2072);assert.deepEqual(errors,[]);
    console.log(`${scenarios} offline Chromium #169/stock authored AI target-persistence scenarios, ${hashComparisons} matching complete tick projections and hashes, no external resource/socket/page error`);
}finally{await browser.close();}
