import assert from "node:assert/strict";
import { chromium } from "playwright";
import { groupCases } from "../src/test/helpers/PhobosOwnedBuildLimitGroup";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-owned-build-limit-group.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/groups")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored Phobos Build Limit Group</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/groups");await page.waitForFunction(()=>typeof(window as any).runBuildLimitGroups==="function");
    const results=await page.evaluate(()=>(window as any).runBuildLimitGroups());
    assert.deepEqual(Object.keys(results),[...groupCases]);
    for(const mode of groupCases){
        const r=results[mode];
        const limited=!["stock","omitted","duplicate","queue-mode","extra-max"].includes(mode),blockedAfterCapture=["ordinary","one-way","candidate-weight"].includes(mode);
        assert.deepEqual(r.initial,{scouts:0,available:true,other:true,rival:true,credits:1000});
        assert.deepEqual(r.first,{scouts:1,available:!limited,other:true,rival:true,credits:900});
        assert.equal(r.secondQueued,!limited);
        assert.deepEqual(r.captured,{scouts:limited?1:2,available:!blockedAfterCapture,other:true,rival:true,credits:limited?800:700});
        assert.equal(r.thirdQueued,!blockedAfterCapture);
        assert.equal(r.after.scouts,blockedAfterCapture?1:limited?2:3);
        assert.equal(r.after.credits,blockedAfterCapture?800:limited?700:600);
        assert.deepEqual(r.events.map((e:any)=>[e.name,e.owner]),[
            ["SCOUT","Blue"],...(!limited?[["SCOUT","Blue"]]:[]),["OTHER","Blue"],...(!blockedAfterCapture?[["SCOUT","Blue"]]:[])
        ]);
    }
    assert.deepEqual(errors,[]);
    console.log("PASS ten authored Phobos live-owner build-limit group and paid production matches",JSON.stringify(results));
}finally{await browser.close();}
