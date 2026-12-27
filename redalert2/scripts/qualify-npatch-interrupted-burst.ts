import {chromium} from "playwright";
import assert from "node:assert/strict";
import {interruptedCases,checkInterruptedPair} from "@/test/helpers/NpatchInterruptedBurstCases";
import type {BurstResult} from "@/test/helpers/NpatchInterruptedBurstCases";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-interrupted-burst.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[],origin="http://127.0.0.1:4485";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runInterruptedBurst==="function");
    let scenarios=0,hashComparisons=0;
    for(const c of interruptedCases){
        const run=()=>page.evaluate(([stock,kind,mode])=>(window as any).runInterruptedBurst(stock,kind,mode),
            [c.stock,c.kind,c.mode]) as Promise<BurstResult>;
        const a=await run(),b=await run();scenarios+=2;hashComparisons+=checkInterruptedPair(c,a,b);
        console.log(JSON.stringify({case:c,ids:a.ids,meta:a.meta,live:a.live,post:a.post,stopped:a.stopped,observed:a.observed,
            moved:a.moved,fresh:a.fresh,finalStop:a.finalStop,after:a.after,records:a.records,shots:a.shots,hits:a.hits,deaths:a.deaths}));
    }
    assert.equal(scenarios,40);assert.equal(hashComparisons,6102);assert.deepEqual(errors,[]);
    console.log(`${scenarios} offline Chromium #169/stock authored interrupted-burst scenarios, ${hashComparisons} matching complete tick projections and hashes, no external resource/socket/page error`);
}finally{await browser.close();}
