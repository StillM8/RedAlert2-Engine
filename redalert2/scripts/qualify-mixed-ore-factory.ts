import {chromium} from "playwright";
import assert from "node:assert/strict";
const result=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/mixed-ore-factory.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mixedOreFactory==="function");
    for(const phobos of [false,true])for(const allow of [false,true]) {
        const r=await page.evaluate(([p,a])=>(window as any).mixedOreFactory(p,a),[phobos,allow]);
        const price=phobos&&!allow?80:40;
        assert.equal(r.start.credits,30);assert.equal(r.maxCargo,2);
        assert.equal(r.reserved.tick,58);assert.equal(r.reserved.farReserved,true);assert.equal(r.reserved.serviceDocked,true);
        assert.equal(r.paid.tick,97);assert.equal(r.paid.credits,80);
        const b=r.produced;
        assert.equal(b.bankAtOrder,80);assert.equal(b.quote,price);assert.equal(b.committed,price);assert.equal(b.paid,price);
        assert.equal(b.bankAfter,80-price);assert.ok(b.birth>r.paid.tick);assert.equal(b.owner,"Blue");assert.equal(b.hp,100);
        console.log(JSON.stringify({phobos,allow,cargo:r.maxCargo,farReserved:r.reserved.tick,deposit:r.paid.tick,...b}));
    }
    assert.deepEqual(errors,[]);console.log("4 offline occupied-dock income and paid product worlds passed; no sockets, external requests, or page errors.");
}finally{await browser.close();}
