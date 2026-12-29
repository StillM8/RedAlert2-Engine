import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {BasePlanOptions} from "../src/test/helpers/NpatchBasePlanSkirmish";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-base-plan.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runNpatchBasePlan==="function");
    const cases:[string,BasePlanOptions,number,number][]=[
        ["hard",{difficulty:0,count:3},3,3],["normal",{difficulty:4,count:3},3,3],["easy",{difficulty:2,count:3},3,3],
        ["zero",{count:0},1,1],["omitted",{},1,1],["prebuilt",{count:3,prebuilt:true},3,2],
        ["valid limit",{count:3,cap:3},3,3],["overdeclared count",{count:4,cap:2},2,2],
        ["wrong side",{count:3,side:0},0,0],["prerequisite",{count:3,prereq:"COURIER"},0,0],
        ["retail",{edition:"none",count:3},0,0],["Ares vector",{edition:"none",count:8,extraTags:"AIBuildCounts=2,1,1"},2,2],
        ["independent economy",{count:1,powerDemand:true},3,3],["ordinary economy",{edition:"none",count:1,powerDemand:true},3,3],
        ["capture and drive",{count:2,captureSecond:true},2,2],
    ];
    let economy;
    for(const [name,opts,total,paid] of cases){
        const {plan:p,capture:c}=await page.evaluate(o=>(window as any).runNpatchBasePlan(o),opts);
        assert(p.botIsAi);assert.equal(p.placements.length,total);assert.equal(new Set(p.placements.map((b:any)=>b.x+","+b.y)).size,total);
        assert.deepEqual([p.credits,p.purchases,p.places,p.cancels,p.queue],[2000-100*paid,paid,paid,0,0]);
        if(name==="independent economy")economy=p;if(name==="ordinary economy")assert.deepEqual(p,economy);
        if(c){assert.equal(c.before,false);assert.equal(c.after,true);assert(c.firstOwnedByBot);assert.equal(c.capturedId,p.placements[1].id);
            assert.equal(c.queued,1);assert.equal(c.paid,75);assert.equal(c.produced.owner,"Blue");assert.equal(c.produced.source,c.capturedId);
            assert(c.insideAtBirth);assert.deepEqual(c.early,{inside:true,task:"ExitFactoryTask"});
            assert.deepEqual(c.clearance.at,[25,20]);assert(c.clearance.tick>c.produced.tick+1);
            assert(c.produced.tick>c.captureTick);assert.deepEqual(c.to,[20,18]);assert.notDeepEqual(c.from,c.to);
            assert.equal(c.replacementIds.length,2);assert(!c.replacementIds.includes(c.capturedId));assert.equal(c.botCreditsAfterCapture,1700);}
        console.log(JSON.stringify({name,placements:p.placements,credits:p.credits,capture:c}));
    }
    assert.deepEqual(errors,[]);console.log(cases.length+" offline Chromium AI matches passed; no page errors, sockets or external requests");
} finally {await browser.close();}
