import {chromium} from "playwright";
import assert from "node:assert/strict";
const result=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/mixed-paid-tail-bounty.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mixedPaidTailBounty==="function");
    for(const eligible of [true,false])for(const offset of [12,15]){
        const r=await page.evaluate(([e,o])=>(window as any).mixedPaidTailBounty(e,o),[eligible,offset]);
        assert.equal(r.born,66);
        assert.deepEqual(r.start,{tick:66+offset,id:7,price:75,wallet:925,phase:offset===12?"held-outside":"released-idle",kind:"paid-infantry-default-postclear-exit"});
        assert.deepEqual([r.paired,r.release,r.settle,r.removed,r.credit,r.draws],[138-offset,offset===12?79:81,84,101,eligible?101:0,0]);
        assert.deepEqual(r.after,{wallet:eligible?1000:925,built:1,id:7,price:75,births:1,kills:1,targetGone:true});
        assert.ok(r.initial&&r.all&&r.world&&r.ext);console.log(JSON.stringify(r));
    }
    assert.deepEqual(errors,[]);console.log("4 real authored paid infantry tail and later game bounty worlds, 498 matched continuation ticks; no external requests/page errors.");
}finally{await browser.close();}
