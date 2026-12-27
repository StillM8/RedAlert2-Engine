/** #169 B55 in a network-isolated synthetic Chromium skirmish. */
import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-owner-experience.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const origin="http://127.0.0.1:4424",ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await ctx.route("**/*",route=>{const u=new URL(route.request().url());if(u.origin!==origin){errors.push("external");return route.abort();}
        return u.pathname==="/bundle.js"?route.fulfill({contentType:"text/javascript",body:js}):route.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
    await ctx.routeWebSocket("**/*",socket=>{errors.push("websocket");socket.close();});
    const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));
    page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runOwnerExperience==="function");
    for(const [edition,blue,amber] of [["extended-169",false,false],["extended-169",false,true],["extended-169",true,false],["extended-169",true,true],["none",true,true]] as const){
        const r=await page.evaluate(args=>(window as any).runOwnerExperience(...args),[edition,blue,amber]);
        const award=edition==="extended-169"&&amber?60:75,threshold=edition==="extended-169"&&blue?51:101;
        assert.deepEqual(r.kills,r.targets);
        r.states.forEach((s:any,i:number)=>{
            const levels=Math.min(2,Math.floor((i+1)*award/threshold));
            assert.equal(s.level,levels);
            assert(Math.abs(s.xp-((i+1)*award/threshold-levels)*101)<1e-8);
        });
        console.log(JSON.stringify({edition,blue,amber,...r}));
    }
    const boundary=await page.evaluate(()=>(window as any).runOwnerExperience("extended-169",true,false,false,undefined,{vehicle:14,infantry:11,unitsBonus:.75}));
    assert.deepEqual(boundary.kills,boundary.targets);assert.deepEqual(boundary.states,[{level:1,xp:0},{level:2,xp:0}]);
    const r=await page.evaluate(()=>(window as any).rebindOwnerExperience());
    assert(r.displaced&&r.restored&&r.snapshotEqual);assert.deepEqual(r.source,r.rebound);
    assert(r.left.length>40);assert.deepEqual(r.left,r.right);
    assert.equal(r.source.states[1].level,1);assert(Math.abs(r.source.states[1].xp-r.source.states[0].xp-60)<1e-8);
    assert.deepEqual(errors,[]);console.log("PASS",browser.version(),"five owner rosters, exact-threshold kills, and strict independent-instance rebind after sale;",r.left.length,"matching continuation hashes; no page errors, external requests or sockets");
}finally{await browser.close();}
