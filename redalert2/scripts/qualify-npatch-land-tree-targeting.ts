import {chromium} from "playwright";
import assert from "node:assert/strict";
import {treeCases,routesFor,checkTreeCase} from "@/test/helpers/NpatchLandTreeTargetingCases";
import type {TreeResult} from "@/test/helpers/NpatchLandTreeTargetingCases";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-land-tree-targeting.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[],origin="http://127.0.0.1:4482";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runLandTreeTargeting==="function");
    let scenarios=0,hashComparisons=0;
    for(const c of treeCases){
        const results:TreeResult[]=[];
        for(const route of routesFor(c))results.push(await page.evaluate(([s,m,a,k,f,r])=>(window as any).runLandTreeTargeting(s,m,a,k,f,r),
            [c.stock,c.landMode,c.actorKind,c.kind,c.force,route]));
        scenarios+=results.length;hashComparisons+=checkTreeCase(c,results);
        const [ui,wire]=results;
        console.log(JSON.stringify({case:c,cell:wire.actualCell,pointer:ui.pointer,emitted:ui.emitted,wire:wire.wire,recorded:wire.recorded,
            before:wire.before,after:wire.after,shots:wire.shots,tasks:[...new Set(wire.tasks.flat())]}));
    }
    assert.equal(scenarios,152);assert.equal(hashComparisons,5980);assert.deepEqual(errors,[]);
    console.log(`${scenarios} offline Chromium #169/stock authored water-unit land-tree scenarios, ${hashComparisons} matching per-tick hashes, no external resource/socket/page error`);
}finally{await browser.close();}
