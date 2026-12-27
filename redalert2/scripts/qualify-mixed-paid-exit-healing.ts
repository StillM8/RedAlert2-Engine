import {chromium} from "playwright";
import assert from "node:assert/strict";
const result=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/mixed-paid-exit-healing.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mixedPaidExitHealing==="function");
    for(const cap of ["60%","0.6","bad%"]){
        const r=await page.evaluate(s=>(window as any).mixedPaidExitHealing(s),cap),ok=cap!=="bad%";
        assert.equal(r.birth,66);assert.equal(r.snapshot,74);assert.equal(r.pending,"paid-infantry-default-factory-exit");assert.equal(r.price,75);assert.equal(r.startingHP,200);
        assert.equal(r.clear,78);assert.equal(r.settled,84);assert.equal(r.draws,0);assert.equal(r.paired,406);assert.ok(r.equal&&r.initial&&r.world&&r.ext);
        assert.deepEqual(r.changes,ok?[[106,100],[181,108],[271,116],[361,121]]:[[106,100],[181,108],[271,116],[361,124],[451,132]]);
        assert.deepEqual(r.end,{id:r.id,hp:ok?121:132,credits:925,built:1,location:[24,23],empty:true,births:1});console.log(JSON.stringify(r));
    }
    assert.deepEqual(errors,[]);console.log("3 offline original paid infantry/strict default exit/authored cap controls, 1218 compared ticks; no sockets, external requests or page errors.");
}finally{await browser.close();}
