import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {PenetrationConfig} from "@/test/helpers/PhobosProtectionPenetration";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-iron-curtain-targeting.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const body=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4464";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountIron==="function");
    for(const force of [false,true]){
        await page.evaluate(()=>{const w=window as any;w.mountIron({npatch:true,stock:true,duration:35});w.protectIron();});
        const before=await page.evaluate(()=>(window as any).readIron());assert.equal(before.active[0],true);
        assert.deepEqual(await page.evaluate(f=>(window as any).inspectIron(f),force),{valid:false,noAction:true});
        await page.evaluate(f=>{const w=window as any;w.issueIron(f);w.advanceIron(8);},force);
        const saved=await page.evaluate(()=>(window as any).readIron());
        assert.deepEqual(await page.evaluate(()=>(window as any).eventsIron()),{shots:[],impacts:[]});
        assert.deepEqual(await page.evaluate(()=>(window as any).tasksIron()),[]);
        await page.evaluate(()=>(window as any).saveIron());
        const expired=await page.evaluate(()=>(window as any).advanceIron(27));assert.equal(expired.at(-1).tick,36);assert.equal(expired.at(-1).active[0],false);
        assert.equal((await page.evaluate(f=>(window as any).inspectIron(f),force)).valid,true);
        const future=await page.evaluate(f=>{const w=window as any;w.issueIron(f);return w.advanceIron(35);},force);
        assert.equal(future.at(-1).hp[0],460);
        assert.deepEqual(await page.evaluate(()=>(window as any).coldIron()),saved);
        assert.deepEqual(await page.evaluate(()=>(window as any).advanceIron(27)),expired);
        assert.deepEqual(await page.evaluate(f=>{const w=window as any;w.issueIron(f);return w.advanceIron(35);},force),future);
        console.log("PASS "+JSON.stringify({force,before:before.tick,saved:saved.tick,expired:36,end:future.at(-1).tick,hp:future.at(-1).hp[0]}));
    }
    const cases:PenetrationConfig[]=[{stock:true},{npatch:true,stock:true,protection:"force"},{npatch:true,iron:"yes"}];
    for(const cfg of cases){
        const r=await page.evaluate(c=>{const w=window as any;w.mountIron(c);w.protectIron();const admission=w.inspectIron(true);w.issueIron(true);return {admission,rows:w.advanceIron(8),events:w.eventsIron()};},cfg);
        assert.equal(r.admission.valid,true);assert.equal(r.events.shots.length,1);assert.equal(r.rows.at(-1).hp[cfg.protection==="force"?1:0],cfg.iron==="yes"?460:500);
    }
    const ai=await page.evaluate(()=>(window as any).runAiIron());assert.equal(ai.protected,true);assert.equal(ai.ai,true);assert.equal(ai.hp,500);
    assert.equal(ai.actual,ai.target);assert.deepEqual(ai.impacts,Array(5).fill(ai.tile));assert.deepEqual(ai.events.shots.map((s:any)=>s.tick),[8,12,16,20,24]);
    await page.evaluate(()=>(window as any).closeIron());assert.deepEqual(errors,[]);
    console.log("6 offline Chromium IC admission and AI/expiry cases passed",browser.version(),"no external requests, sockets or page errors");
}finally{await browser.close();}
