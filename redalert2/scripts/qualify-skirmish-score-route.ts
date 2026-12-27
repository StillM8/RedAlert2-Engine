import {chromium} from "playwright";
import assert from "node:assert/strict";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-replay-admission.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[],origin="http://127.0.0.1:4443";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.href);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Skirmish score route</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    const failures:string[]=[];
    for(const lose of [false,true]){
        const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
        await p.goto(origin);await p.waitForFunction(()=>typeof (window as any).runSkirmishSeedReplay==="function");
        const r=await p.evaluate(lose=>(window as any).runSkirmishSeedReplay(lose),lose),score=r.scoreResult;
        console.log(JSON.stringify({lose,score,record:r.entry,final:r.rows.at(-1),observed:r.observed.at(-1),desync:r.desync,comparisons:r.rows.length},null,2));
        try{
            assert.equal(score.resultText,lose?"Defeat!":"Victory!");assert.deepEqual(score.buttons,["GUI:Continue"]);
            assert.deepEqual(score.destination,score.expectedReturn);assert.equal(score.destination.screen,score.skirmish);
            assert.equal(score.rootDestination,null);assert.equal(score.campaign,null);assert.equal(score.campaignState,null);assert.equal(score.gameCampaign,false);
            assert.equal(r.entry.recordOnly,true);assert.equal(r.entry.keep,false);assert.equal(r.entry.tick,r.rows.at(-1).tick);
            assert.equal(r.desync,null);assert.equal(r.finished,true);assert.deepEqual(r.rows,r.observed);assert.deepEqual(r.errors,[]);
        }catch(e){failures.push("skirmish lose="+lose+": "+String(e));}
        await p.close();
    }
    for(const c of [{action:1,held:true,route:"alternate",victory:true,terminalInput:true},{action:2,route:"primary",victory:false}]){
        const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
        await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).runTerminalRecording==="function");
        const r=await p.evaluate(c=>(window as any).runTerminalRecording(c),c);
        console.log(JSON.stringify({c,scoreText:r.scoreText,scoreButton:r.scoreButton,next:r.next,final:r.final,meta:r.meta,viewerFinished:r.viewerFinished},null,2));
        try{
            assert.equal(r.scoreText,c.victory?"Victory!":"Defeat!");assert.equal(r.scoreButton,c.victory?"GUI:NextMission":"GUI:Retry");
            assert.equal(r.next,c.victory?"river.map":"beacon.map");assert.deepEqual(r.final,r.viewed);
            assert.equal(r.viewerFinished,true);assert.deepEqual(r.rows,r.viewedRows);assert.deepEqual(r.errors,[]);
        }catch(e){failures.push("campaign: "+String(e));}
        await p.close();
    }
    const nonSolo=await context.newPage();nonSolo.on("pageerror",e=>errors.push(String(e)));
    await nonSolo.goto(origin);await nonSolo.waitForFunction(()=>typeof(window as any).runNonSoloScoreRoute==="function");
    const r=await nonSolo.evaluate(()=>(window as any).runNonSoloScoreRoute());
    console.log(JSON.stringify({nonSolo:r},null,2));
    try{
        assert.equal(r.left,1);assert.equal(r.reports,1);assert.equal(r.solo,false);assert.equal(r.gameCampaign,false);
        assert.equal(r.status,2);assert.equal(r.defeated,false);assert.deepEqual(r.buttons,["GUI:Continue"]);
        assert.equal(r.state,null);assert.deepEqual(r.destination,r.expectedReturn);assert.deepEqual(r.errors,[]);
    }catch(e){failures.push("non-solo: "+String(e));}
    await nonSolo.close();
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);assert.deepEqual(failures,[]);
    console.log("PASS actual score screen stock return and campaign continuation",browser.version());
}finally{await browser.close();}
