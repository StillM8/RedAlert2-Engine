import assert from "node:assert/strict";
import { chromium } from "playwright";
import { derrickCases } from "../src/test/helpers/NpatchNeutralDerrick";
import {summarizeDerrick,expectedDerrickPresentation} from "../src/test/helpers/NpatchNeutralDerrickAssertions";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-neutral-derrick.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/derricks")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored Neutral Derrick</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/derricks");await page.waitForFunction(()=>typeof(window as any).runDerricks==="function");
    const results=await page.evaluate(()=>(window as any).runDerricks());
    assert.deepEqual(Object.keys(results),[...derrickCases]);
    for(const mode of derrickCases){
        assert.equal(results[mode].gpu,true);
        const r=summarizeDerrick(results[mode]),want=expectedDerrickPresentation(mode);
        const {state:before,...initial}=r.initial,{state:hit,...damaged}=r.damaged;
        const captured=r.captured?(({state,...presentation})=>presentation)(r.captured):null;
        assert.equal(before.hp,200);assert.equal(hit.hp,80);assert.equal(hit.shots,1);
        assert.equal(hit.neutral,mode!=="owned");assert.equal(hit.powered,mode==="owned");
        if(mode!=="owned"){assert.deepEqual(hit.payouts,[]);assert.equal(r.captured!.state.owner,"Blue");
            assert.equal(r.captured!.state.credits,mode==="noncash"?1000:1010);
            assert.deepEqual(r.captured!.state.payouts,mode==="noncash"?[]:[{amount:5,owner:"Blue",tick:77},{amount:5,owner:"Blue",tick:87}]);}
        assert.deepEqual(initial,want.initial);assert.deepEqual(damaged,want.damaged);assert.deepEqual(captured,want.captured);
        console.log("PASS",mode,JSON.stringify(r));
    }
    assert.deepEqual(errors,[]);
    console.log("PASS five authored neutral derrick real building renderable cases",browser.version());
}finally{await browser.close();}
