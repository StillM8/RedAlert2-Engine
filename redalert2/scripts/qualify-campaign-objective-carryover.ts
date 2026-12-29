// Authored two-mission story flags, ordinary save/retry and actual next-map
// entry; no retail content or external services.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-objective-carryover.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(x=>x.message).join("\n"));
const js=await built.outputs.find(x=>x.path.endsWith(".js"))!.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4497",failures:string[]=[];
try{
    for(const c of [{result:1,alternate:false},{result:1,alternate:true},{result:2,alternate:true}]){
        const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
        ctx.on("page",p=>p.on("pageerror",e=>errors.push(String(e))));
        await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push(u.origin);return r.abort();}
            return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><title>Campaign objective carryover</title><script type="module" src="/bundle.js"></script>'});});
        await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
        try{
            const p=await ctx.newPage();await p.goto(origin);const saved=await p.evaluate(c=>(window as any).saveObjectiveSource(c),c);await p.close();
            const cold=await ctx.newPage();await cold.goto(origin);const result=await cold.evaluate(c=>(window as any).resumeObjectiveSource(c),c);
            await cold.getByRole("button",{name:c.result===1?"GUI:NextMission":"GUI:Retry",exact:true}).click();
            const stage=await cold.evaluate(()=>(window as any).openObjectiveDestination());await cold.close();
            console.log(JSON.stringify({c,saved,result,stage}));
            assert.deepEqual(saved.globals,[true,false,true,true]);assert.deepEqual(saved.locals,[false,false,false,true]);
            assert.deepEqual(saved,result.restored);assert.equal(result.victory,c.result===1);assert.equal(result.finished.terminal,true);
            if(c.result===2){
                assert.equal(result.early,null);assert.equal(result.committed,null);assert.equal(result.routeGlobals,null);assert.equal(result.disposedGlobals,null);assert.equal(stage.start,null);
                assert.equal(stage.initial.map,"beacon.map");assert.deepEqual(stage.initial.globals,[false,true,false,false]);
                assert.deepEqual(stage.launchGlobals,{"008":true,"0":false,"1":false,"60":true});
                continue;
            }
            assert.deepEqual(result.early,{"7":true,"8":false,"49":true});
            assert.deepEqual(result.committed,{"7":true,"8":false,"9":true,"49":true});
            assert.deepEqual(result.routeGlobals,result.committed);assert.equal(result.disposedGlobals,null);
            assert.deepEqual(stage.launchGlobals,{"7":true,"8":false,"9":true,"49":true,"0":false,"1":false,"60":true});
            assert.equal(stage.initial.map,c.alternate?"river.map":"ridge.map");
            assert.equal(stage.initial.tick,0);assert.deepEqual(stage.initial.globals,[true,false,true,false]);assert.equal(stage.initial.terminal,true);
            assert.equal(stage.initial.route,c.alternate);assert.equal(stage.initial.outside,true);
            assert.deepEqual(stage.following.locals,[true,true,true,false]);assert.equal(stage.following.tick,20);
            assert(stage.start);assert.deepEqual(stage.start.globals,stage.launchGlobals);assert.deepEqual(stage.start.hashes,[{tick:0,hash:stage.initial.hash}]);
            const reopened=await ctx.newPage();await reopened.goto(origin);
            const restored=await reopened.evaluate(({c,id})=>(window as any).restoreObjectiveDestination(c,id),{c,id:stage.start.id});await reopened.close();
            assert.deepEqual(restored.initial,stage.initial);assert.deepEqual(restored.following,stage.following);assert.deepEqual(errors,[]);
            console.log(JSON.stringify({c,reopened:restored}));
        }catch(e){failures.push(JSON.stringify(c)+": "+String(e));}
        finally{await ctx.close();}
    }
    assert.deepEqual(failures,[]);console.log("PASS committed campaign globals across real mission score route and cold destination, local reset and defeat retry",browser.version());
}finally{await browser.close();}
