import {chromium} from "playwright";
import assert from "node:assert/strict";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-replay-admission.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[];
    const origin="http://127.0.0.1:4439";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.href);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Campaign checkpoint history</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
    await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).runCampaignResumeHash==="function");
    const r=await p.evaluate(()=>(window as any).runCampaignResumeHash());
    console.log(JSON.stringify({...r,rows:r.rows.length,coldRows:r.coldRows.length,viewedRows:r.viewedRows.length,last:r.rows.at(-1)},null,2));
    assert.notEqual(r.hash300,r.otherHash);assert.equal(r.saved.tick,310);assert.equal(r.saved.both,true);
    assert.deepEqual(r.saved.hashes,[{tick:300,hash:r.hash300}]);assert.deepEqual(r.record.hashes,r.saved.hashes);
    assert.deepEqual(r.saved.history.map((a:any)=>a.slice(0,3)),[[3,0,16],[300,0,16]]);
    assert.deepEqual(r.record.history,r.saved.history);assert.equal(r.record.tick,361);
    assert.equal(r.record.recordsOnly,true);assert.equal(r.record.keep,false);
    assert.equal(r.terminalWrites,1);assert.equal(r.scoreRoute,true);assert.equal(r.noViewerLocal,true);
    assert.deepEqual(r.rows,r.coldRows);assert.deepEqual(r.rows,r.viewedRows);
    assert.equal(r.rows.at(-1)[3],"river.map");assert.deepEqual(r.errors,[]);assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
    assert.equal(r.refusal.tick,300);assert.equal(r.refusal.hash,r.otherHash);assert.equal(r.refusal.stopped,true);
    assert.deepEqual(r.recordOnlyRefusal,r.refusal);
    assert.equal(r.refusal.writes,0);assert.match(r.refusal.refusal,/tick 300/);
    console.log("PASS actual campaign OPFS pre-turn validation, cold terminal replay and viewer",browser.version());
}finally{await browser.close();}
