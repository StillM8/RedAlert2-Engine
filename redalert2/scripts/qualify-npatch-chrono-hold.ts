import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-chrono-hold.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runChronoHold==="function");
    const cases:any[][]=[];
    for(const edition of ["extended-169","none"]){
        for(const cause of ["none","unrelated","power","power-restored","charge","charge-restored"]){
            for(const frame of cause==="none"||cause==="unrelated"||edition==="none"?[true]:[true,false])cases.push([edition,cause,frame,false]);
        }
    }
    cases.push(["extended-169","power-restored",true,true],["extended-169","charge-restored",true,true]);
    for(const [edition,cause,frame,retry] of cases){
        const r=await page.evaluate(a=>(window as any).runChronoHold(...a),[edition,cause,frame,retry]);
        assert(r.initialPreview&&r.firstMode&&r.firstNoOrder);assert.deepEqual(r.before,[23,22]);
        const interrupted=cause!=="none"&&cause!=="unrelated",restored=cause.endsWith("-restored");
        assert.equal(r.heldStatus,cause.startsWith("power")?1:cause.startsWith("charge")?0:2);
        if(edition==="extended-169"&&interrupted){
            if(frame){assert.equal(r.afterFrameMode,false);assert.equal(r.afterFramePreview,false);}
            assert.equal(r.sent,false);assert.equal(r.previewAfterClick,false);assert.equal(r.pointerReset,true);
            assert.deepEqual(r.newLaunches,[]);assert.deepEqual(r.after,[23,22]);
            if(retry)assert.deepEqual(r.retryResult,[26,23]);
            else assert.equal(r.destroyedPreviews,1);
        } else {
            assert(r.afterFrameMode);assert(r.sent);
            const launched=!interrupted||restored;
            assert.equal(r.newLaunches.length,launched?1:0);assert.deepEqual(r.after,launched?[26,23]:[23,22]);
        }
        if(restored||!interrupted)assert.equal(r.readyAtSecond,2);
        console.log(JSON.stringify({edition,cause,frame,retry,...r}));
    }
    assert.deepEqual(errors,[]);console.log(cases.length+" offline Chromium two-click game scenarios passed; no page errors, sockets or external requests");
} finally {await browser.close();}
