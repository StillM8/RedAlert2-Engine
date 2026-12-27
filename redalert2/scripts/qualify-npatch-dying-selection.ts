import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-dying-selection.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const url=new URL(r.request().url());
        if(url.origin!==origin){errors.push("external");return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        if(url.pathname!=="/"){errors.push("unexpected path");return r.abort();}
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runB46Selection==="function");
    for(const edition of ["extended-169","none"])for(const preselected of [false,true])for(const lethal of [false,true]){
        const r=await page.evaluate(o=>(window as any).runB46Selection(o.edition,o.lethal,o.preselected),{edition,lethal,preselected});
        assert.equal(r.alive.pick,r.id);assert.deepEqual(r.alive.box,[r.id]);assert.equal(r.alive.state.hover,r.id);
        assert.deepEqual(r.before.selected,preselected?[r.id]:[]);assert(r.impact.elevation>0);assert(r.impact.present&&!r.impact.destroyed);
        assert.equal(r.impact.hp,lethal?0:7);assert.equal(r.impact.crashing,lethal);
        if(lethal){
            assert.equal(r.staleHover.hover,null);assert.deepEqual(r.staleHover.selected,[]);
            assert.equal(r.afterHit.pick,null);assert.deepEqual(r.afterHit.box,[]);assert.equal(r.afterHit.state.hover,null);
            assert.equal(r.accepted,false);assert.deepEqual(r.afterClick.selected,[]);
            assert.deepEqual(r.settled,{destroyed:true,present:false});assert.equal(r.afterDeath.rawSelected,false);
        }else{
            assert.equal(r.staleHover.hover,r.id);assert.deepEqual(r.staleHover.selected,preselected?[r.id]:[]);
            assert.equal(r.afterHit.pick,r.id);assert.deepEqual(r.afterHit.box,[r.id]);assert.equal(r.afterHit.state.hover,r.id);
            assert.equal(r.accepted,true);assert.deepEqual(r.afterClick.selected,[r.id]);assert.equal(r.afterClick.modelSelected,true);
            assert.deepEqual(r.settled,{destroyed:false,present:true});
        }
        console.log(JSON.stringify({edition,lethal,preselected,...r}));
    }
    assert.deepEqual(errors,[]);
    console.log("8 authored Chromium live-to-injured/dying infantry raycast and real default selection scenarios passed; no external requests, sockets or errors");
}finally{await browser.close();}
