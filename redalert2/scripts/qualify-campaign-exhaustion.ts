import {chromium} from "playwright";
import assert from "node:assert/strict";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-replay-admission.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[];
    const origin="http://127.0.0.1:4436";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.href);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored campaign exhaustion</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
    await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).runOutcomeIdentity==="function");
    const r=await p.evaluate(()=>(window as any).runOutcomeIdentity({action:1,target:"Lead",hold:false,route:"primary",exhaustion:true}));
    assert.equal(r.final.tick,79);assert.equal(r.final.result.outcome,"force-end");assert.equal(r.final.result.victory,false);
    assert.equal(r.final.scripted,false);assert.equal(r.final.defeated,true);assert.equal(r.final.observer,false);assert.equal(r.final.resigned,false);assert.equal(r.final.owned,0);
    assert.deepEqual(r.final.survivors,[["Guard",false,1],["Support",false,1]]);
    assert.deepEqual(r.final.enemies,[["Guard","Support"]]);
    assert.deepEqual(r.liveRows,r.coldRows);assert.deepEqual(r.liveRows,r.viewerRows);
    assert.deepEqual(r.observerFinal,r.final);assert.equal(r.viewerLocal,null);assert.equal(r.observerFinished,true);
    assert.deepEqual(r.recordOnly.viewerRows,r.liveRows);assert.deepEqual(r.recordOnly.observerFinal,r.final);
    assert.equal(r.recordOnly.viewerLocal,null);assert.equal(r.recordOnly.observerFinished,true);
    assert.equal(r.scoreText,"Defeat!");assert.equal(r.scoreButton,"GUI:Retry");assert.equal(r.routedScore,"beacon.map");
    assert.equal(r.record.length,1);assert.deepEqual(r.record[0].slice(0,3),[3,0,16]);
    assert.deepEqual(r.errors,[]);assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
    console.log(JSON.stringify({checkpoint:r.checkpoint,final:r.final,score:r.scoreText,retry:r.routedScore,
        comparisons:r.liveRows.length,record:r.record,recordOnlyFinished:r.recordOnly.observerFinished,
        strictSnapshotFinished:r.observerFinished,externalRequests:blocked.length,pageErrors:errors.length},null,2));
    console.log("PASS authored unscripted solo defeat, strict cold/terminal and record-only viewer, score retry",browser.version());
}finally{await browser.close();}
