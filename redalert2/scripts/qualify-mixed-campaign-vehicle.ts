import {chromium} from "playwright";
import assert from "node:assert/strict";
const result=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/mixed-campaign-vehicle.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mixedCampaignVehicleExit==="function");
    for(const profile of ["stock","phobos","npatch","combined"]){
        const r=await page.evaluate(s=>(window as any).mixedCampaignVehicleExit(s),profile),selected=["phobos","combined"].includes(profile);
        assert.deepEqual([r.born,r.start.tick,r.start.id,r.start.price,r.start.wallet,r.start.built,r.start.task,r.start.enabled,r.start.launch],
            [66,70,5,75,925,1,"paid-vehicle-default-moving-exit",selected,false]);
        assert.deepEqual([r.clear,r.free,r.settled,r.second,r.paired],[77,78,87,selected?151:0,105]);
        assert.deepEqual([r.end.id,r.end.price,r.end.built,r.end.wallet,r.end.hp,r.end.cell,r.end.enabled,r.end.launch,r.end.second],[5,75,1,925,100,[24,18],false,false,selected]);
        assert.ok(r.equal&&r.initial&&r.settledCold&&r.world&&r.ext);console.log(JSON.stringify(r));
    }
    for(const kind of ["disable","omit","duplicate","retire","unretire-first","retire-tag","pending-tag","event-progress"]){
        const r=await page.evaluate(k=>(window as any).pendingRedeployTamper(k),kind);assert.deepEqual(r,{kind,rejected:true,world:true,ext:true,wallet:925});console.log(JSON.stringify(r));
    }
    assert.deepEqual(errors,[]);console.log("4 real mixed campaign/paid moving-exit worlds, 420 paired ticks, 8 strict trigger lifecycle refusals with unchanged economy; no sockets, external requests or page errors.");
}finally{await browser.close();}
