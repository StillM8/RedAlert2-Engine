import {chromium} from "playwright";
import assert from "node:assert/strict";
const result=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/mixed-vehicle-tail-group.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mixedVehicleTailGroup==="function");
    for(const profile of ["phobos","stock","npatch","combined"])for(const offset of [11,15]){
        const r=await page.evaluate(([p,o])=>(window as any).mixedVehicleTailGroup(p,o),[profile,offset]),selected=profile==="phobos";
        assert.equal(r.born,60);assert.deepEqual(r.begin,{tick:60+offset,id:9,kind:"paid-vehicle-default-postclear-exit",phase:offset===11?"held-outside":"released-idle",price:100,wallet:2900});
        assert.ok(r.initial&&r.equal&&r.state);assert.equal(r.paired,140-offset);assert.equal(r.settle,81);
        assert.deepEqual(r.partial,{tick:91,wallet:2873,spent:27,items:1});
        assert.deepEqual(r.captured,{tick:92,wallet:selected?2900:2864,queue:selected?"Idle":"Active",weight:3,units:2});
        assert.deepEqual(r.end,{wallet:selected?2900:2750,queue:"Idle",weight:selected?3:5,units:selected?2:3,paid:100,actorId:9,actorHP:300});console.log(JSON.stringify(r));
    }
    assert.deepEqual(errors,[]);console.log("8 real authored tracked paid tail cold and subsequent capture/group partial refund worlds, 1016 matched continuation ticks; no external requests or page errors.");
}finally{await browser.close();}
