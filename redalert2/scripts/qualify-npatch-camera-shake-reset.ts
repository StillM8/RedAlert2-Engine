import {chromium} from "playwright";
import assert from "node:assert/strict";

const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-camera-shake-reset.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-gpu-sandbox"]});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):u.pathname==="/"?r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'}):r.abort();});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runCameraShakeReset==="function");
    const yes={edition:"extended-169",shake:true},no={edition:"extended-169",shake:false},stock={edition:"none",shake:true},impact={edition:"extended-169",shake:true,impact:true};
    const zero=[[0,0],[0,0]],shake=[[5,-3],[0,0]],hit=[[-7,4],[0,0]];
    for(const [first,second,oldXY,newXY] of [[yes,yes,shake,shake],[yes,no,shake,zero],[yes,stock,shake,zero],[no,yes,zero,shake],[stock,yes,zero,shake],[impact,yes,hit,shake],[yes,impact,shake,hit]] as const){
        const s=await page.evaluate(async ([a,b])=>await (window as any).runCameraShakeReset(a,b),[first,second]);
        assert.deepEqual(errors,[]);assert.deepEqual(s.active,oldXY);assert.deepEqual(s.resetDelta,zero);assert.deepEqual(s.activeNext,newXY);assert.deepEqual(s.expired,zero);
        assert.deepEqual(s.afterReset,s.base);assert.ok(s.distinct&&s.oldRemoved);assert.equal(s.elapsedAtReset,0);
        assert.equal(s.oldShot.shot.id,"Painter");assert.equal(s.nextShot.shot.id,"Painter");
        if("impact" in first)assert.equal(s.oldShot.impact.wh,"PaintWH");
        if("impact" in second)assert.equal(s.nextShot.impact.wh,"PaintWH");
        console.log("PASS",JSON.stringify({first,second,...s}));
    }
    console.log("PASS Chromium",browser.version(),"7 authored B79 actual WorldView/session cleanup and GPU cases; no external/page errors");
}finally{await browser.close();}
