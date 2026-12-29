// Actual authored win -> Score Next Mission -> fresh destination -> new page
// Load Game. Old manual checkpoint must remain intact; no external requests.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-save-continuation.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(x=>x.message).join("\n"));
const js=await bundle.outputs.find(x=>x.path.endsWith(".js"))!.text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined}),origin="http://127.0.0.1:4491";
try{
    const failures:string[]=[];
    for(const c of [{result:1,auto:false,alternate:true},{result:1,auto:false,alternate:false},{result:2,auto:false,alternate:false},{result:1,auto:false,alternate:true,failStartSave:true}]){
        const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
        ctx.on("page",p=>p.on("pageerror",e=>errors.push(String(e))));
        await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push(u.origin);return r.abort();}
            return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><title>Mission start checkpoint</title><script type="module" src="/bundle.js"></script>'});});
        await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
        try{
            const p=await ctx.newPage();await p.goto(origin);
            const original=await p.evaluate(c=>(window as any).saveForContinuation(c),c);await p.close();
            const cold=await ctx.newPage();await cold.goto(origin);
            const result=await cold.evaluate(c=>(window as any).resumeAndFinish(c),c);
            assert.equal(result.buttons[0],c.result===1?"GUI:NextMission":"GUI:Retry");
            await cold.getByRole("button",{name:result.buttons[0],exact:true}).click();
            const follow=await cold.evaluate(()=>(window as any).openContinuation());
            console.log(JSON.stringify({c,follow}));
            await cold.close();
            assert.equal(follow.progress.previous.tick,9);
            assert.equal(follow.progress.previous.map,"beacon.map");
            assert.equal(follow.progress.previous.digest,original.digest);
            if(c.result===2){assert.equal(follow.progress.startSave,null);assert.equal(follow.progress.entries.length,1);continue;}
            if(c.failStartSave){
                assert.equal(follow.progress.startSave,null);assert.equal(follow.progress.entries.length,1);
                assert.equal(follow.entered,true);assert.equal(follow.armed,true);
                assert.deepEqual(follow.startToasts,["Could not save mission start. Save the game manually."]);
                continue;
            }
            assert.deepEqual(follow.startToasts,["Mission start saved"]);
            const save=follow.progress.startSave;assert(save,"Missing mission-start checkpoint after genuine Next Mission");
            assert.equal(follow.progress.entries.length,2);assert.notEqual(save.id,follow.progress.previous.id);
            assert.equal(save.tick,0);assert.equal(save.map,c.alternate?"river.map":"ridge.map");assert(save.raw);assert(save.recordOnly);assert.equal(save.history,0);
            assert.deepEqual(save.hashes,[{tick:0,hash:follow.progress.startHash}]);
            const reopened=await ctx.newPage();await reopened.goto(origin);
            const restored=await reopened.evaluate(({c,id})=>(window as any).resumeMissionStart(c,id),{c,id:save.id});await reopened.close();
            console.log(JSON.stringify({c,restored}));
            assert.equal(restored.start.tick,0);assert.equal(restored.start.error,false);assert.equal(restored.start.hash,follow.progress.startHash);
            assert.equal(restored.start.map,save.map);assert.equal(restored.tick,6);
            assert.equal(restored.afterHash,follow.afterHash);assert.equal(restored.armed,true);assert.equal(restored.saves,1);
            const bad=await ctx.newPage();await bad.goto(origin);
            const tampered=await bad.evaluate(({c,id})=>(window as any).resumeMissionStart(c,id,true),{c,id:save.id});await bad.close();
            assert(tampered.start.refusal);assert.equal(tampered.start.error,true);assert.equal(tampered.start.tick,0);
            assert.deepEqual(errors,[]);
        }catch(e){failures.push(JSON.stringify(c)+": "+String(e));}
        finally{await ctx.close();}
    }
    assert.deepEqual(failures,[]);console.log("PASS distinct mission-start saves, strict cold entry and continued orders, old save retained, retry excluded",browser.version());
}finally{await browser.close();}
