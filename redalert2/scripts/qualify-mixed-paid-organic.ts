import {chromium} from "playwright";
import assert from "node:assert/strict";
import {BuildStatus} from "../src/game/gameobject/Building";
const result=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/mixed-paid-organic.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runMixedPaidOrganic==="function");
    for(const np of [false,true])for(const ph of [false,true]) {
        const r=await page.evaluate(([n,p])=>(window as any).runMixedPaidOrganic(n,p),[np,ph]);
        assert.equal(r.births,1);assert.equal(r.paid,120);assert.equal(r.credits,640);
        assert.equal(r.facilityStatus,np?BuildStatus.Ready:BuildStatus.BuildUp);
        assert.notEqual(r.ready,null);assert.equal(r.birth>=r.ready,np);assert.equal(r.held>300,np);
        assert.equal(r.activations.length,1);assert(r.before.present&&!r.before.active&&r.before.hp===100);
        assert.equal(r.effect.destroyed,!ph);assert.equal(r.effect.present,ph);assert.equal(r.effect.active,ph);
        assert.equal(r.after.present,ph);assert(!r.after.active);
        if(ph){assert.equal(r.effect.source,"iron-curtain");assert.equal(r.effect.hp,100);assert.equal(r.after.hp,100);assert.deepEqual(r.deaths,[]);}
        else assert.deepEqual(r.deaths.map((x:any)=>x.house),["Blue"]);
        console.log(JSON.stringify({np,ph,...r}));
    }
    assert.deepEqual(errors,[]);console.log("4 offline same-paid-unit profile combinations passed; no sockets, external requests, or page errors.");
}finally{await browser.close();}
