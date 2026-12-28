import {chromium} from "playwright";
import assert from "node:assert/strict";
import {bridgeCases,bridgeRoutes,checkBridgeCase} from "@/test/helpers/NpatchHighBridgeArcingCases";
import type {BridgeResult} from "@/test/helpers/NpatchHighBridgeArcingCases";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-high-bridge-arcing.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[],origin="http://127.0.0.1:4486";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runHighBridgeArcing==="function");
    let scenarios=0,hashComparisons=0;
    for(const c of bridgeCases){
        const results:BridgeResult[]=[];
        for(const route of bridgeRoutes(c))results.push(await page.evaluate(([s,c,p,k,f,r])=>(window as any).runHighBridgeArcing(s,c,p,k,f,r),
            [c.stock,c.cliff,c.subjectToCliffs,c.kind,c.force,route]));
        scenarios+=results.length;hashComparisons+=checkBridgeCase(c,results);
        const [ui,wire]=results;
        console.log(JSON.stringify({case:c,ids:wire.ids,geometry:wire.geom,pointer:ui.pointer,emitted:ui.emitted,los:wire.los,
            valid:wire.valid,wire:wire.wire,records:wire.records,shots:wire.shots,projectiles:wire.projectiles,
            projectileEnds:wire.projectileEnds,impacts:wire.impacts,hits:wire.hits,after:wire.after}));
    }
    assert.equal(scenarios,36);assert.equal(hashComparisons,2400);assert.deepEqual(errors,[]);
    console.log(`${scenarios} offline Chromium #169/stock authored high-bridge target scenarios, ${hashComparisons} matching complete tick projections and hashes, no external resource/socket/page error`);
}finally{await browser.close();}
