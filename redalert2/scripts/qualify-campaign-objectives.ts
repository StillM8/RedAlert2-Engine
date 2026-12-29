import assert from "node:assert/strict";
import { chromium } from "playwright";
import { objectiveCases } from "../src/test/helpers/CampaignObjectivesFixture";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-objectives.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs.find(x=>x.path.endsWith(".js"))!.text();
const origin="http://127.0.0.1:4449",browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block",viewport:{width:700,height:340}});
    const errors:string[]=[],requests:string[]=[],failures:string[]=[];
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/")return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored campaign objectives</title><script type="module" src="/bundle.js"></script>'});
        requests.push(u.href);return r.abort();
    });
    await context.routeWebSocket("**/*",s=>{requests.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));await page.goto(origin);
    await page.waitForFunction(()=>typeof(window as any).runMissionObjectives==="function");
    let count=0;
    for(const [i,c] of objectiveCases.entries()){
        // Network-marked/unsupported admissions are covered by the focused
        // pure boundary tests, not by launching a public multiplayer match.
        if(c.name==="network"||c.name==="cncnet")continue;
        try{
            const r=await page.evaluate(i=>(window as any).runMissionObjectives(i),i);
            assert.equal(r.hasButton,c.expected!==undefined);assert.equal(r.text,c.expected??null);
            assert.equal(r.closed,true);assert.equal(r.campaign,c.name!=="skirmish");
            assert.equal(r.owned,c.name!=="observer");
            const paused={...r.before,desired:Number.EPSILON,opened:1,worldEnabled:false,locked:false};
            assert.deepEqual(r.paused,paused);
            for(const state of [r.first,r.back,r.second,r.lastPaused])if(state)assert.deepEqual(state,paused);
            assert.equal(r.resumed.tick,r.before.tick+1,"only the ordinary Resume path ticks");
            assert.equal(r.resumed.desired,r.before.desired);assert.equal(r.resumed.opened,1);assert.equal(r.resumed.cancelled,1);
            assert.equal(r.resumed.worldEnabled,true);assert.equal(r.resumed.locked,true);assert.equal(r.resumed.quit,0);assert.equal(r.resumed.saves,0);assert.equal(r.queue,0);
            if(c.expected){assert.equal(r.escaped,true);assert.equal(r.focusable,true);assert.equal(r.correctHeading,true);assert.equal(r.readableControl,true);}
            if(c.name==="long")assert.equal(r.scroll,true);
            console.log("PASS "+c.name+" "+JSON.stringify({...r,text:r.text?.slice(0,100)??null}));
            count++;
        }catch(e){failures.push(c.name+": "+String(e));console.log("FAIL "+failures.at(-1));}
    }
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);assert.deepEqual(failures,[]);
    console.log("PASS live authored campaign pause menu, objectives, Back and Resume",count,browser.version());
}finally{await browser.close();}
