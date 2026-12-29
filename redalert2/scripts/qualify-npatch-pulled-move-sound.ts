import {chromium} from "playwright";
import assert from "node:assert/strict";
import {assertPulledMoveSound,pulledMoveCases} from "@/test/helpers/NpatchPulledMoveSoundAssertions";
import type {runPulledMoveSound} from "@/test/helpers/NpatchPulledMoveSound";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-pulled-move-sound.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    const origin="http://127.0.0.1:4469";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runPulledMoveSound==="function");
    let count=0;
    for(const cfg of pulledMoveCases){
        const [r,detached]:ReturnType<typeof runPulledMoveSound>[]=await page.evaluate(c=>{
            const run=(window as any).runPulledMoveSound;
            return [run(c,true),run(c,false)];
        },cfg);
        assert.equal(r.isBrowser,true);
        assertPulledMoveSound(cfg,r,detached);
        const i=r.ids.indexOf(r.target),held=r.trace.filter(t=>t.state.units[i].hold.active);
        count+=r.trace.length;
        console.log(JSON.stringify({cfg,moving:r.moving,acquired:r.acquired,switched:r.switched,released:r.released,
            heldSamples:held.length,heldPositionCount:new Set(held.map(t=>JSON.stringify(t.state.units[i].position))).size,
            shots:r.shots,soundEvents:r.soundEvents,hashSamples:r.trace.length}));
    }
    assert.deepEqual(errors,[]);
    console.log(pulledMoveCases.length+" offline B19 logical hold MoveSound cases, "+count+" exact attached/detached logical and hash samples; no page errors, external resources or sockets");
}finally{await browser.close();}
