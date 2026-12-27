import {chromium} from "playwright";
import assert from "node:assert/strict";
const result=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/mixed-repaired-gate.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).repairedGateRun==="function");
    for(const mode of ["gate","wall"] as const){
        const r=await page.evaluate(m=>(window as any).repairedGateRun(m),mode);
        assert.equal(r.start.tick,8);assert.equal(r.start.hp,100);assert.equal(r.start.order,"player-engineer-repair");
        assert.ok(r.coldAt&&r.post&&r.same);assert.equal(r.draws,0);assert.equal(r.hp,200);assert.equal(r.bank,10);
        assert.ok(r.consumed);assert.notEqual(r.walker,r.start.actorId);assert.equal(r.ticks,252);
        assert.equal(r.crossed,mode==="gate"?110:null);assert.equal(r.openDuringCross,mode==="gate");
        assert.deepEqual(r.sounds,mode==="gate"?[[33,"MixedOpen"],[40,"MixedClose"],[110,"MixedOpen"],[129,"MixedClose"]]:[]);
        if(mode==="gate")assert.deepEqual(r.endCell,[27,22]);
        console.log(JSON.stringify({mode,id:r.host,actor:r.start.actorId,walker:r.walker,snapshotTick:r.start.tick,hp:r.hp,bank:r.bank,cross:r.crossed,open:r.openDuringCross,end:r.endCell,sounds:r.sounds,paired:r.ticks}));
    }
    assert.deepEqual(errors,[]);console.log("2 offline same repaired building/ground passage controls passed, 504 paired ticks; no sockets, external requests, or page errors.");
}finally{await browser.close();}
