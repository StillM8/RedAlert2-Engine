import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-crowded-alternate.browser.ts"],target:"browser",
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runB16AlternateFactory==="function");
    for(const edition of ["extended-169","none"])for(const kind of ["alternate-open","both-blocked","primary-only"]){
        const r=await page.evaluate(o=>(window as any).runB16AlternateFactory(o.edition,o.kind),{edition,kind}),A=r.initial.fields[0].id,B=r.initial.fields[1].id;
        assert.equal(r.initial.credits,1000);assert.equal(r.initial.primary,A);assert.deepEqual(r.initial.fields.map(f=>[f.build,f.status]),[[1,0],[1,0]]);
        assert.equal(r.firstDelivery.units[0].inA,true);assert.equal(r.firstDelivery.fields[0].status,1);
        assert(r.births.every(b=>b.build===1&&b.paid===100&&b.value===100&&b.owner==="Blue"&&b.hp===100));
        assert.equal(new Set(r.births.map(b=>b.id)).size,r.births.length);
        if(kind==="alternate-open"){
            assert.deepEqual(r.births.map(b=>b.facilityId),[A,B,A]);assert.equal(r.routed.units[0].inA,true);
            assert.deepEqual(r.sales.map(s=>s.facility),["FIELD_A"]);assert.equal(r.settled.credits,750);
        }else if(kind==="both-blocked"){
            assert.deepEqual(r.births.map(b=>b.facilityId),[A,B,B]);assert.deepEqual(r.atBlockedSecond.units.map(u=>[u.inA,u.inB]),[[true,false],[false,true]]);
            assert.equal(r.held.credits,700);assert.deepEqual(r.held.queue,{status:3,size:1,spent:100,progress:1});
            assert.equal(r.holdTicks,180);assert(r.holdConsistent&&r.routed.units[0].inA&&!r.routed.units[1].inB);
            assert.deepEqual(r.sales.map(s=>s.facility),["FIELD_B","FIELD_A"]);assert.equal(r.settled.credits,800);
        }else{
            assert.deepEqual(r.births.map(b=>b.facilityId),[A,A]);assert.equal(r.held.credits,800);
            assert.deepEqual(r.held.queue,{status:3,size:1,spent:100,progress:1});assert.equal(r.holdTicks,180);assert(r.holdConsistent);
            assert.deepEqual(r.sales.map(s=>s.facility),["FIELD_A"]);assert.equal(r.settled.credits,850);
        }
        assert(r.sales.every(s=>s.refund===50));assert.equal(r.routed.primary,A);assert.equal(r.settled.primary,A);assert(r.primaryUnchanged);
        assert.deepEqual(r.primaryChanges,[]);assert(r.physicalPositions.every(n=>n>2));
        assert(r.settled.units.every(u=>u.live&&!u.inA&&!u.inB&&u.hp===100&&u.owner==="Blue"&&u.value===100));assert.deepEqual(r.settled.fields.map(f=>f.status),[0,0]);
        assert.equal(r.settled.queue.size,0);assert.equal(r.settled.births,r.births.length);
        console.log(JSON.stringify({edition,kind,...r}));
    }
    assert.deepEqual(errors,[]);
    console.log("6 actual authored Chromium paid-alternate-factory scenarios passed; no external requests, sockets or errors");
}finally{await browser.close();}
