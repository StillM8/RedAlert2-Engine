import {chromium} from "playwright";
import assert from "node:assert/strict";
const result=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/mixed-garrison-crate.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mixedGarrisonCrate==="function");
    for(const mode of ["ordinary","special"] as const) {
        const r=await page.evaluate(m=>(window as any).mixedGarrisonCrate(m),mode);
        assert.equal(r.paired,136);assert.equal(r.refusals,3);assert.deepEqual(r.entered,[39]);
        assert.equal(r.pickups.length,1);assert.equal(r.pickups[0].source,r.actor);assert.equal(r.credits,mode==="special"?5000:460);
        assert.deepEqual(r.goal,[24,26]);assert.deepEqual(r.after,r.goal);assert(r.finalEqual);
        console.log(JSON.stringify(r));
    }
    assert.deepEqual(errors,[]);console.log("2 offline same-soldier garrison and crate cold continuations passed (272 paired ticks); no sockets, external requests, or page errors.");
}finally{await browser.close();}
