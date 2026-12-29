import {chromium} from "playwright";
import assert from "node:assert/strict";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-replay-admission.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[];
    const origin="http://127.0.0.1:4433";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.href);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Deferred campaign content identity</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
    await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).runDeferredIdentity==="function");
    const r=await p.evaluate(()=>(window as any).runDeferredIdentity());
    console.log(JSON.stringify(r,null,2));
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
    assert.equal(r.mapMounted,true);assert.equal(r.winning,"authored.yro");assert.notEqual(r.shell,r.actual);
    assert.equal(r.initialAdmissions[0].hp,67);
    assert.equal(r.recorded,r.actual,"save must record the actual prepared content identity");
    assert.equal(r.sameFresh.routed,true);assert.equal(r.sameMounted.routed,true);assert.equal(r.changedFresh.routed,false);
    assert.deepEqual(r.sameFresh.resumed,{state:r.liveState,identity:r.actual});
    assert.equal(r.autoRecorded,r.actual);assert.equal(r.markerIdentity,r.actual);
    assert.equal(r.legacyFresh.routed,false);
    assert.equal(r.sameViewer.routed,true);assert.deepEqual(r.sameViewer.viewed,{state:{...r.liveState,local:null},finished:true});
    assert.equal(r.changedSelector.routed,false);
    assert.equal(r.changedViewer.viewed,undefined);assert.equal(r.legacyViewer.viewed,undefined);
    assert.equal(r.sameBackground.routed,true);assert.equal(r.sameBackground.identity,r.actual);
    assert.equal(r.changedBackground.routed,false);assert.equal(r.changedBackground.markerRetained,false);
    assert.deepEqual(r.legacyBackground,{routed:false,markerRetained:false});
    assert.equal(r.malformedSelector.routed,false);assert.equal(r.malformedSelector.current,r.shell);
    assert.equal(r.malformedSelector.errors.length,1);
    assert.equal(r.directLegacy.game,false);assert.equal(r.directLegacy.errors.length,1);
    console.log("PASS deferred campaign map archive actual content identity",browser.version());
}finally{await browser.close();}
