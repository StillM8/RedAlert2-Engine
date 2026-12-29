import assert from "node:assert/strict";
import {chromium} from "playwright";
import {briefingCases,fallbackBrief} from "../src/test/helpers/CampaignLoadingBriefingFixture";

const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-loading-briefing.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs.find(o=>o.path.endsWith(".js"))!.text();
const css=(await Bun.file(import.meta.dir+"/../public/css/main-legacy.css").text()).match(/#ra2web-root \.loading-screen[^{}]*\{[^{}]*\}/g)?.join("\n")??"";
const origin="http://127.0.0.1:4448",browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block",viewport:{width:800,height:600}}),errors:string[]=[],requests:string[]=[],failures:string[]=[];
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){requests.push(u.href);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:source});
        if(u.pathname==="/style.css")return r.fulfill({contentType:"text/css",body:css});
        if(u.pathname==="/ls/ls800obs.png")return r.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1"/></svg>'});
        if(u.pathname==="/")return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored campaign loading screen</title><link rel="stylesheet" href="/style.css"><script type="module" src="/bundle.js"></script>'});
        requests.push(u.href);return r.abort();
    });
    await context.routeWebSocket("**/*",s=>{requests.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));await page.goto(origin);
    await page.waitForFunction(()=>typeof(window as any).runCampaignLoadingBriefing==="function");
    for(const [i,c] of briefingCases.entries()){
        try{
            const r=await page.evaluate(i=>(window as any).runCampaignLoadingBriefing(i),i);
            const actualExpected=c.expected===undefined?fallbackBrief:c.expected||null;
            assert.equal(r.result,"ready");assert.equal(r.entered,1);assert.equal(r.disposed,1);assert.equal(r.unchanged,true);assert.equal(r.removed,true);
            assert.equal(r.first.brief,actualExpected);
            assert.equal(r.first.mission,!!c.expected);
            assert.equal(r.first.special,c.expected===undefined?"Fixture special unit":null);
            assert.equal(r.first.loading,"Loading...");
            assert.equal(r.first.progress,0);assert.equal(r.updated.progress,53);
            assert.deepEqual({...r.first,progress:53},r.updated);
            assert.equal(r.first.escaped,true);
            if(c.expected){assert.equal(r.first.whiteSpace,"pre-wrap");assert.equal(r.first.avoidsProgress,true);}
            if(c.name==="long")assert.equal(r.first.scrollable,true);
            console.log("PASS "+c.name+" "+JSON.stringify({...r.first,brief:r.first.brief?.slice(0,100)??null}));
        }catch(e){failures.push(c.name+": "+String(e));console.log("FAIL "+failures.at(-1));}
    }
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);assert.deepEqual(failures,[]);
    console.log("PASS actual GameLoader -> loading API -> production JSX/React mission text, progress and fallback",briefingCases.length,browser.version());
}finally{await browser.close();}
