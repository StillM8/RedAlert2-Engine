import {chromium} from "playwright";
import assert from "node:assert/strict";
const result=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/mixed-survivor-healing.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!result.success)throw Error(result.logs.map(x=>x.message).join("\n"));
const js=await result.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[],origin="http://127.0.0.1:4000";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{const u=new URL(r.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:js});
        if(u.origin===origin&&u.pathname==="/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected request: "+u.pathname);return r.abort();});
    await page.routeWebSocket("**/*",s=>{errors.push("unexpected socket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mixedSurvivorHealing==="function");
    for(const selected of [false,true])for(const explicit of [false,true])for(const healing of [false,true]){
        const r=await page.evaluate(([a,b,c])=>(window as any).mixedSurvivorHealing(a,b,c),[selected,explicit,healing]),alive=selected||explicit;
        assert.equal(r.initialHp,75);assert.equal(r.id,r.rider);assert.ok(r.held);assert.equal(r.boarded,42);assert.equal(r.death,46);assert.equal(r.tick,545);
        assert.equal(r.moved,alive);assert.equal(r.alive,alive);assert.equal(r.hp,alive?(healing?100:75):0);assert.equal(r.score.infantryLosses,alive?0:2);
        assert.deepEqual(r.pulses.map((p:any)=>[p.tick,p.hp]),healing?(alive?[[0,82],[180,89],[360,96],[540,100]]:[[0,82]]):[]);
        assert.ok(r.pulses.every((p:any)=>p.id===r.rider&&p.spawned&&p.registered&&!p.held));console.log(JSON.stringify(r));
    }
    assert.deepEqual(errors,[]);console.log("8 offline original boarded passenger/grounded outcome/global healing worlds; no sockets, external requests, or page errors.");
}finally{await browser.close();}
