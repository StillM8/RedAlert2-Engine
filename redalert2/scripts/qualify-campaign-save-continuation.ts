// Offline, synthetic end-to-end: submit an actual player selection, binary OPFS
// save, cold load, real mission result, click Next Mission/Retry and control
// a freshly loaded simulation. No original content, audio or network.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-save-continuation.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(x=>x.message).join("\n"));
const js=await bundle.outputs.find(x=>x.path.endsWith(".js"))!.text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined}),origin="http://127.0.0.1:4488";
try {
    const failures:string[]=[];
    for(const c of [{result:1,auto:false,alternate:true},{result:2,auto:false,alternate:false},{result:1,auto:true,alternate:false},{result:2,auto:true,alternate:true}]){
        const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
        ctx.on("page",p=>p.on("pageerror",e=>errors.push(String(e))));
        await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push(u.origin);return r.abort();}
            return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><title>Mission continuation</title><script type="module" src="/bundle.js"></script>'});});
        await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
        try {
            const p=await ctx.newPage();await p.goto(origin);
            const saved=await p.evaluate(c=>(window as any).saveForContinuation(c),c);await p.close();
            assert(saved.world&&saved.extension&&saved.tick===9);
            const cold=await ctx.newPage();await cold.goto(origin);
            const result=await cold.evaluate(c=>(window as any).resumeAndFinish(c),c);
            assert.equal(result.restoredHash,saved.hash);assert.equal(result.restoredTick,saved.tick);
            assert.equal(result.outcome,c.result===1);assert(result.finishedTick>saved.tick);
            const expected=c.result===1?"GUI:NextMission":"GUI:Retry";
            await cold.getByRole("button",{name:result.buttons[0],exact:true}).click();
            const follow=await cold.evaluate(()=>(window as any).openContinuation());
            console.log(JSON.stringify({c,saved,result,follow}));
            assert.equal(result.buttons[0],expected);assert.equal(follow.entered,true);assert.equal(follow.menuFallback,false);
            assert.equal(follow.map,c.result===1?(c.alternate?"river.map":"ridge.map"):"beacon.map");
            assert.equal(follow.difficulty,"hard");assert.equal(follow.exactMapBytes,true);assert.equal(follow.tick,6);assert.equal(follow.armed,true);
            assert.equal(follow.ended,false);assert.equal(follow.credits,c.result===2?10:c.alternate?19:17);assert.deepEqual(errors,[]);
        }catch(e){failures.push(JSON.stringify(c)+": "+String(e));}
        finally{await ctx.close();}
    }
    assert.deepEqual(failures,[]);console.log("PASS saved campaigns resume, score, and play the correct next mission or retry across manual and background recovery",browser.version());
}finally{await browser.close();}
