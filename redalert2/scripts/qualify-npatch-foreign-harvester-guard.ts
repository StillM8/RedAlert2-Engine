import {chromium} from "playwright";
import assert from "node:assert/strict";
import {guardCases,guardRoutes,checkGuardCase} from "@/test/helpers/NpatchForeignHarvesterGuardCases";
import type {GuardResult} from "@/test/helpers/NpatchForeignHarvesterGuardCases";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-foreign-harvester-guard.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[],origin="http://127.0.0.1:4483";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runForeignHarvesterGuard==="function");
    let scenarios=0,hashComparisons=0;
    for(const c of guardCases){
        const results:GuardResult[]=[];
        for(const route of guardRoutes)results.push(await page.evaluate(([s,o,p,r])=>(window as any).runForeignHarvesterGuard(s,o,p,r),
            [c.stock,c.own,c.phase,route]));
        assert(results.every(r=>r.browser));
        scenarios+=results.length;hashComparisons+=checkGuardCase(c,results);
        const [key,wire,idle]=results;
        console.log(JSON.stringify({case:c,meta:key.meta,before:key.before,
            keyRecords:key.records,wireRecords:wire.records,canonical:wire.commands.map(c=>c.canonical),
            pay:key.payments,idlePay:idle.payments,after:key.after,finalHashes:results.map(r=>r.after.hash)}));
    }
    assert.equal(scenarios,24);assert.equal(hashComparisons,8400);assert.deepEqual(errors,[]);
    console.log(`${scenarios} offline Chromium #169/stock authored ore-collector Guard scenarios, ${hashComparisons} matching full gameplay traces and per-tick hashes, no external resource/socket/page error`);
}finally{await browser.close();}
