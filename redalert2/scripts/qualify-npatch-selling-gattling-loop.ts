import {chromium} from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-selling-gattling-loop.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-gpu-sandbox"]});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):u.pathname==="/"?r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'}):r.abort();});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runSellingGattlingLoop==="function");
    const cases=[["extended-169","gattling",true],["none","gattling",false],["extended-169","ordinary",false],["extended-169","one-shot",false]] as const;
    let fail=0;
    for(const [edition,mode,immediate] of cases){
        try{
            const a=await page.evaluate(async ([e,m])=>await (window as any).runSellingGattlingLoop(e,m),[edition,mode]);
            // Print genuine event/handle/turn hashes on both baseline and candidate.
            console.log("TRACE",JSON.stringify(a));assert.deepEqual(errors,[]);
            assert.equal(a.initial.hostActive.length,mode==="one-shot"?0:1);assert.equal(a.initial.otherActive.length,1);
            assert.deepEqual(a.foreign.hostActive,a.initial.hostActive);assert.equal(a.foreign.host,1);
            assert.equal(a.statusEvents.length,1);assert.equal(a.statusEvents[0].owner,"Blue");
            assert.equal(a.statusEvents[0].host,2);assert.equal(a.statusEvents[0].spawned,true);
            assert.equal(a.buildDown.disabled,true);assert.equal(a.buildDown.spawned,true);
            assert.deepEqual(a.statusEvents[0].hostActive,immediate?[]:a.initial.hostActive);
            assert.deepEqual(a.buildDown.hostActive,immediate?[]:a.initial.hostActive);
            assert.deepEqual(a.afterPoll.hostActive,[]);assert.equal(a.sales.length,1);
            assert.equal(a.sales[0].owner,"Blue");assert.equal(a.sales[0].spawned,false);
            assert.deepEqual(a.sales[0].hostActive,[]);assert.equal(a.sold.credits,a.initial.credits+100);
            assert.deepEqual(a.hostShotAfter,[]);assert.equal(a.hostStops,mode==="one-shot"?0:1);
            assert.equal(a.otherStops,0);assert.deepEqual(a.final.otherActive,a.initial.otherActive);
            if(mode==="one-shot")assert.ok(a.trace.some(t=>t.name==="ProbeReport"&&t.kind==="start"&&!t.loop));
            console.log("PASS",edition,mode,"build-down",a.statusEvents[0].tick,"refund",a.sales[0].tick,"hashes",a.hashes.length);
        }catch(e){fail++;console.error("FAIL",edition,mode,String(e));}
    }
    console.log("RESULT",cases.length-fail,"pass",fail,"fail",browser.version(),"symbolic no media");
    if(fail)process.exitCode=1;
}finally{await browser.close();}
