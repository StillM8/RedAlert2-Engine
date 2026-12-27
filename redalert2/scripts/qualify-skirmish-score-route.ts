import assert from "node:assert/strict";
import {chromium} from "playwright";

const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/skirmish-score-route.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[],origin="http://127.0.0.1:4445";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.href);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Score route</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    const failures:string[]=[];
    for(const campaign of [false,true])for(const lose of [false,true]){
        const page=await context.newPage();page.on("pageerror",e=>errors.push(String(e)));
        await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runScoreRoute==="function");
        const r=await page.evaluate(({lose,campaign})=>(window as any).runScoreRoute(lose,campaign),{lose,campaign});
        console.log(JSON.stringify({campaign,lose,...r}));
        try{
            assert.equal(r.text,lose?"Defeat!":"Victory!");assert.equal(r.realCampaign,campaign);assert.deepEqual(r.errors,[]);
            if(campaign){
                assert.equal(r.buttons[0],lose?"GUI:Retry":"GUI:NextMission");
                assert.equal(r.root.map,lose?"beacon.map":"river.map");
                assert(r.campaignState);
            }else{
                assert.deepEqual(r.buttons,["GUI:Continue"]);assert.deepEqual(r.menu,r.expectedReturn);
                assert.equal(r.root,null);assert.equal(r.campaignState,null);assert.equal(r.initialCampaignState,null);
            }
        }catch(e){failures.push(String(e));}
        await page.close();
    }
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);assert.deepEqual(failures,[]);
    console.log("PASS public beta stock and campaign score routing",browser.version());
}finally{await browser.close();}
