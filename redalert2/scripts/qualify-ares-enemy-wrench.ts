import assert from "node:assert/strict";
import { chromium } from "playwright";

const url=new URL(process.env.RA2_PLAYTEST_URL??"http://127.0.0.1:4000");
if(!["127.0.0.1","localhost","[::1]"].includes(url.hostname))throw Error("Require a local game server");
// Bundle the authored fixture, not Vite's hot-reload client. Chromium may
// refuse a local HMR websocket on intercepted documents despite the actual
// same-origin game rendering being perfectly valid. This harness needs no
// real network or live development server.
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-enemy-wrench.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,
    args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-gpu-sandbox"]});
try{
    const context=await browser.newContext({serviceWorkers:"block",ignoreHTTPSErrors:true});
    const errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());if(u.origin!==url.origin){errors.push(u.origin);return route.abort();}
        if(u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.pathname==="/__ares_enemy_wrench")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored repair cue</title><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected local resource: "+u.pathname);return route.abort();
    });
    await context.routeWebSocket("**/*",socket=>{errors.push("unexpected websocket: "+socket.url());socket.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(url.origin+"/__ares_enemy_wrench");
    await page.waitForFunction(()=>typeof (window as any).runEnemyWrench==="function");
    const results=await page.evaluate(()=>(window as any).runEnemyWrench());
    const all=(yes:boolean)=>({enemy:yes,owner:yes,ally:yes,observer:yes,unbound:yes,enemyAgain:yes});
    const friendly={enemy:false,owner:true,ally:true,observer:true,unbound:true,enemyAgain:false};
    let pixels=0,lit=0;
    for(const [mode,r] of Object.entries(results) as [string,any][]){
        assert.equal(r.clicks,2);assert.equal(r.allied,true);assert.equal(r.authoredFlag,mode!=="no");
        assert.equal(r.initial.state.enabled,false);assert.equal(r.repairing.state.enabled,true);
        assert.ok(r.repairing.state.credits<r.initial.state.credits);
        assert.equal(r.cancelled.state.enabled,false);
        assert.deepEqual(r.initial.views,all(false));assert.deepEqual(r.repairing.views,mode==="no"?friendly:all(true));assert.deepEqual(r.cancelled.views,all(false));
        assert.equal(r.counters.stale,0);assert.equal(r.counters.created,r.counters.disposed);
        for(const s of [r.initial,r.repairing,r.changed,r.recovered,r.cancelled])if(s)assert.equal(s.presentationOnly,true);
        assert.equal(r.fullOverlay,true);assert.ok(r.gpuSamples>=18);assert.ok(r.gpuVisible>=4);assert.equal(r.gpuMismatch,0);
        pixels+=r.gpuSamples;lit+=r.gpuVisible;
    }
    assert.deepEqual(results.no.alliance,{hostile:false,restored:true});
    assert.equal(results.cloaked.changed.state.cloaked,true);assert.equal(results.cloaked.changed.state.enabled,true);assert.deepEqual(results.cloaked.changed.views,friendly);
    assert.equal(results.temporal.changed.state.warped,true);assert.equal(results.temporal.changed.state.enabled,true);assert.deepEqual(results.temporal.changed.views,all(false));
    assert.equal(results.temporal.recovered.state.warped,false);assert.equal(results.temporal.recovered.state.enabled,true);assert.deepEqual(results.temporal.recovered.views,all(true));
    assert.equal(Object.keys(results).length,5);assert.deepEqual(errors,[]);
    console.log("PASS five actual paid repair worlds; authored cue WebGL samples (visible/nonvisible)",pixels,lit,JSON.stringify(results));
}finally{await browser.close();}
