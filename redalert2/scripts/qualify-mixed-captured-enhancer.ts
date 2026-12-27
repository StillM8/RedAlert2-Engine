import {chromium} from "playwright";
import assert from "node:assert/strict";
const result=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/mixed-captured-enhancer.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mixedCapture==="function");
    for(const np of [false,true])for(const ph of [false,true]) {
        const r=await page.evaluate(([n,p])=>(window as any).mixedCapture(n,p),[np,ph]);
        assert.deepEqual(r.initial.power,[100,ph?175:100]);assert.deepEqual(r.changed.power,[ph?175:100,100]);
        assert.equal(r.changed.building.id,r.initial.building.id);assert.equal(r.changed.building.owner,"Blue");
        assert.equal(r.changed.building.present,true);assert.equal(r.changed.building.charged,false);
        assert.equal(r.after.building.id,r.initial.building.id);assert.equal(r.after.building.present,np);
        assert.equal(r.after.building.hp,np?200:0);assert.deepEqual(r.after.power,[np&&ph?175:100,100]);
        assert.equal(r.after.events.filter((e:any)=>e.kind==="destroy"&&e.id===r.initial.building.id).length,np?0:1);
        assert.equal(r.activeUnchanged,true);
        console.log(JSON.stringify({np,ph,id:r.initial.building.id,initial:r.initial.power,changed:r.changed.power,after:r.after.power,remaining:r.after.building.present}));
    }
    assert.deepEqual(errors,[]);console.log("4 offline same-captured-enhancer profile combinations passed; no sockets, external requests, or page errors.");
}finally{await browser.close();}
