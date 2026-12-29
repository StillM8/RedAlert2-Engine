import {chromium} from "playwright";
import assert from "node:assert/strict";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-replay-admission.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[];
    const origin="http://127.0.0.1:4437";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.href);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Automatic terminal recording</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    const cases=[
      {action:1,held:true,route:"alternate",victory:true,finalTick:121,terminalInput:true},
      {action:2,route:"primary",victory:false,finalTick:64},
      {action:1,exhaustion:true,route:"primary",victory:false,finalTick:79},
    ];
    const failures:string[]=[];
    for(const c of cases){
      const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
      await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).runTerminalRecording==="function");
      const r=await p.evaluate(c=>(window as any).runTerminalRecording(c),c);
      console.log(JSON.stringify({c,endEventTick:r.endEventTick,saveTick:r.saveTick,meta:r.meta,final:r.final,viewed:r.viewed,scoreText:r.scoreText,scoreButton:r.scoreButton,next:r.next,
        sameWorld:r.sameWorld,sameExtension:r.sameExtension,viewerFinished:r.viewerFinished,comparisons:r.rows.length,viewedComparisons:r.viewedRows.length},null,2));
      try {
      assert.equal(r.final.tick,c.finalTick);assert.equal(r.endEventTick,c.finalTick-1);
      assert.equal(r.meta.finishedTick,c.finalTick);assert.equal(r.saveTick,c.finalTick);
      assert.equal(r.saveCalls,1);assert.equal(r.animationStops,1);assert.equal(r.stopped,false);
      assert.equal(r.final.result.victory,c.victory);assert.equal(r.final.result.scripted,!c.exhaustion);
      assert.deepEqual(r.final,r.viewed);assert.deepEqual(r.rows,r.viewedRows);
      assert.equal(r.sameWorld,true);assert.equal(r.sameExtension,true);assert.equal(r.viewerFinished,true);assert.equal(r.viewerLocal,null);
      assert.equal(r.meta.keep,false);assert.equal(r.meta.world,false);assert.equal(r.meta.extension,false);assert.equal(r.meta.manifestCount,1);
      assert.equal(r.meta.history.length,c.terminalInput?2:1);assert.deepEqual(r.meta.history[0].slice(0,3),[3,0,16]);
      if(c.terminalInput)assert.deepEqual(r.meta.history[1].slice(0,3),[120,0,16]);
      assert(r.meta.history.every(a=>a[0]<r.meta.finishedTick));
      assert.equal(r.scoreText,c.victory?"Victory!":"Defeat!");assert.equal(r.scoreButton,c.victory?"GUI:NextMission":"GUI:Retry");
      assert.equal(r.next,c.victory?"river.map":"beacon.map");
      assert.deepEqual(r.errors,[]);assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
      }catch(e){failures.push(JSON.stringify(c)+": "+String(e));}
      await p.close();
    }
    const stock=await context.newPage();stock.on("pageerror",e=>errors.push(String(e)));
    await stock.goto(origin);await stock.waitForFunction(()=>typeof(window as any).runStockTerminalRecording==="function");
    const sk=await stock.evaluate(()=>(window as any).runStockTerminalRecording());
    console.log(JSON.stringify({stock: true,...sk,rows:sk.rows.length,observed:sk.observed.length},null,2));
    try{
        assert.equal(sk.meta.tick,sk.final.tick);assert.equal(sk.saveTick,sk.final.tick);assert.equal(sk.endEventTick,sk.final.tick-1);
        assert.deepEqual(sk.final,sk.viewed);assert.deepEqual(sk.rows,sk.observed);
        assert.equal(sk.finished,true);assert.equal(sk.viewerLocal,null);assert.equal(sk.campaign,false);assert.equal(sk.aborted,false);
        assert.equal(sk.meta.records.length,2);assert.deepEqual(sk.meta.records.map(a=>a.slice(0,3)),[[0,0,8],[0,0,9]]);
        assert.equal(sk.meta.world,false);assert.equal(sk.meta.extension,false);assert.equal(sk.saveCalls,1);assert.equal(sk.animationStops,1);assert.equal(sk.stopped,false);
        assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
    }catch(e){failures.push("stock skirmish: "+String(e));}
    await stock.close();
    assert.deepEqual(failures,[]);
    console.log("PASS automatic terminal solo replay OPFS and actual score path",browser.version());
}finally{await browser.close();}
