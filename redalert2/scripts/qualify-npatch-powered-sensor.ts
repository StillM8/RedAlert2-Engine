import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {SensorOptions} from "../src/test/helpers/NpatchPoweredSensor";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-powered-sensor.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runPoweredSensor==="function");
    const cases:[SensorOptions,boolean,boolean][]=[
        [{},true,true],[{edition:"none"},true,true],[{powered:false},true,false],[{edition:"none",powered:false},true,false],
        [{array:false},false,false],[{edition:"none",array:false},false,false],
        [{zeroDrain:true},true,true],[{edition:"none",zeroDrain:true},true,false],[{zeroDrain:true,powered:false},true,false],
    ];
    for(const [o,detects,gated] of cases){
        const r=await page.evaluate(o=>(window as any).runPoweredSensor(o),o);
        assert.deepEqual(r.outside.at,[29,24]);assert.deepEqual(r.entry.at,[25,23]);assert(r.outside.cloaked);
        assert(r.low.low);assert.equal(r.low.credits,1050);assert.equal(r.ready.credits,950);
        assert.equal(r.restored.low,false);assert.equal(r.restored.power,200);assert(r.left.cloaked);
        assert(Object.values(r).every((s:any)=>s.friendly&&s.id===r.outside.id&&s.hp===100));
        assert.equal(r.entry.cloaked,!detects);assert.equal(r.low.cloaked,!detects||gated);assert.equal(r.lowReentry.cloaked,!detects||gated);
        assert.equal(r.ready.cloaked,!detects||gated);assert.equal(r.restored.cloaked,!detects);assert.equal(r.recovered.cloaked,!detects);
        if(gated){const event=r.restored.events.at(-1);assert.equal(event.cloaked,false);assert.deepEqual(event.at,r.ready.at);assert.equal(event.tick,r.ready.tick);}
        console.log(JSON.stringify({o,phases:Object.fromEntries(Object.entries(r).map(([k,v]:[string,any])=>[k,{tick:v.tick,at:v.at,cloaked:v.cloaked,low:v.low,credits:v.credits}])),events:r.left.events}));
    }
    for(const zeroDrain of [false,true]){
        const r=await page.evaluate(z=>(window as any).rebindPoweredSensor(z),zeroDrain);
        assert(r.pre.low&&r.pre.cloaked);assert.deepEqual(r.post.at,r.pre.at);assert(!r.post.low&&!r.post.cloaked);assert(r.equal);assert.equal(r.compared,70);
        console.log(JSON.stringify({zeroDrain,rebind:r}));
    }
    assert.deepEqual(errors,[]);console.log("11 offline Chromium sensor scenarios passed, including 140 post-rebind hash/state matches; no page errors, sockets or external requests");
} finally {await browser.close();}
