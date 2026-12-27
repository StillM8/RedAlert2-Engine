// RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-phobos-superweapon-tab.ts
import { chromium } from "playwright";
import assert from "node:assert/strict";
const bundle = await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-superweapon-tab.browser.ts"],
    target:"browser", define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if (!bundle.success) throw Error(bundle.logs.map(l=>l.message).join("\n"));
const script = await bundle.outputs[0].text();
const browser = await chromium.launch({executablePath:process.env.RA2_CHROMIUM || undefined});
try {
    const p = await browser.newPage({serviceWorkers:"block"}), errors:string[]=[];
    p.on("pageerror",e=>errors.push(e.message));
    const origin="http://127.0.0.1:4000";
    await p.route("**/*",r=>{
        const url=new URL(r.request().url());
        if(url.origin===origin && url.pathname==="/") return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/tab.js"></script></body>'});
        if(url.origin===origin && url.pathname==="/tab.js") return r.fulfill({contentType:"text/javascript",body:script});
        errors.push("Unexpected request: "+url); return r.abort();
    });
    await p.routeWebSocket("**/*",r=>{errors.push("Unexpected socket");r.close();});
    await p.goto(origin); await p.waitForFunction(()=>!!(window as any).tabFixture);
    const click=(name:string)=>p.getByRole("button",{name,exact:true}).click();
    const read=()=>p.evaluate(()=>(window as any).tabFixture.read());
    const step=(ticks:number)=>p.evaluate(n=>(window as any).tabFixture.step(n),ticks);
    await click("Tab 2"); let view = await read();
    assert.equal(view.tab,2); assert.deepEqual(view.names,["MECHANIC","South"]);
    await click("Slot 1"); await step(1); assert.deepEqual((await read()).launches,["South"]);
    await click("Tab 3"); view=await read(); assert.equal(view.tab,3); assert.deepEqual(view.names,["West"]);
    await click("Slot 0"); await step(1); assert.deepEqual((await read()).launches,["South"]);
    await step(100); await click("Slot 0"); await step(1);
    const final = await read();
    assert.deepEqual(final.launches,["South","West"]);
    assert.deepEqual(final.wire.map((bytes:number[]) => [bytes[0],bytes.length]),[[2,6],[3,6]]);
    assert.deepEqual(errors,[]);
    console.log("PASS: real Chromium clicks through authored DOM adapters, production tab/slot handlers and serialized solo actions: infantry South, charging West refused, ready West activated; no external requests.");
} finally { await browser.close(); }
