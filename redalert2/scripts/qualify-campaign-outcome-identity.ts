import {chromium} from "playwright";
import assert from "node:assert/strict";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-replay-admission.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[];
    const origin="http://127.0.0.1:4435";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.href);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Canonical campaign outcome</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    const cases=[
        {action:1,target:"Lead",hold:true,route:"alternate",victory:true,slot:0},
        {action:2,target:"Lead",hold:false,route:"primary",victory:false,slot:0},
        {action:2,target:"Guard",hold:true,route:"primary",victory:true,slot:1},
    ];
    for(const c of cases){
        const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
        await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).runOutcomeIdentity==="function");
        const r=await p.evaluate(c=>(window as any).runOutcomeIdentity(c),c);
        const route=c.route==="alternate"?"river.map":"ridge.map";
        assert.equal(r.final.result.victory,c.victory);assert.equal(r.final.result.house,c.target);
        assert.equal(r.final.result.slot,c.slot);assert.equal(r.final.result.next,route);assert.equal(r.final.defeated,false);
        assert.deepEqual(r.coldRows,r.liveRows);assert.deepEqual(r.viewerRows,r.liveRows);
        assert.deepEqual(r.observerFinal,r.final);assert.equal(r.viewerLocal,null);assert.equal(r.observerFinished,true);
        assert.equal(r.scoreText,c.victory?"Victory!":"Defeat!");
        assert.equal(r.scoreButton,c.victory?"GUI:NextMission":"GUI:Retry");
        assert.equal(r.routedScore,c.victory?route:"beacon.map");
        if(c.hold){assert.equal(r.checkpoint.hold,1);assert.deepEqual(r.checkpoint.pending,[c.action===1?"win":"lose",c.slot]);
            assert.equal(r.final.hold,0);assert.equal(r.checkpoint.ended,false);assert(r.final.tick>r.checkpoint.tick);}
        assert.equal(r.record.length,1);assert.deepEqual(r.record[0].slice(0,3),[3,0,16]);
        assert.deepEqual(r.errors,[]);assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
        console.log(JSON.stringify({c,checkpoint:r.checkpoint,final:r.final,scoreText:r.scoreText,scoreButton:r.scoreButton,routedScore:r.routedScore,
            comparisons:r.liveRows.length,record:r.record,observerFinished:r.observerFinished,externalRequests:blocked.length,pageErrors:errors.length},null,2));
        await p.close();
    }
    console.log("PASS canonical authored solo campaign outcomes and deferred AllowWin replay, cold resume and score progression",browser.version());
}finally{await browser.close();}
