import {chromium} from "playwright";
import assert from "node:assert/strict";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-replay-admission.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[],origin="http://127.0.0.1:4441";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.href);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Skirmish replay seed</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
    await p.goto(origin);await p.waitForFunction(()=>typeof (window as any).runSkirmishSeedReplay==="function");
    const r=await p.evaluate(()=>(window as any).runSkirmishSeedReplay());
    console.log(JSON.stringify({...r,rows:r.rows.length,observed:r.observed.length,final:r.rows.at(-1),viewFinal:r.observed.at(-1)},null,2));
    assert.equal(r.launch.gameId,"0");assert.equal(r.launch.timestamp,1798358400000);
    assert.equal(r.entry.timestamp,1798358400);assert.equal(r.entry.gameId,"0");assert.equal(r.entry.keep,false);
    assert.equal(r.entry.recordOnly,true);assert.deepEqual(r.entry.history,[[0,0,8],[0,0,9]]);
    assert.equal(r.entry.hashes.length,1);assert.equal(r.entry.hashes[0].tick,300);assert.equal(r.done,true);
    assert.equal(r.details.gameTimestamp,r.entry.timestamp);
    assert.deepEqual(r.details.players,[{name:"Blue",color:r.start.players[0][3]}]);
    assert.equal(r.viewerTime,r.launch.timestamp);assert.deepEqual(r.viewerStart,r.start);assert.equal(r.desync,null);
    assert.equal(r.finished,true);assert.equal(r.viewerLocal,null);assert.deepEqual(r.rows,r.observed);
    assert.deepEqual(r.errors,[]);assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
    console.log("PASS shipping offline skirmish launch and terminal replay seed",browser.version());
}finally{await browser.close();}
