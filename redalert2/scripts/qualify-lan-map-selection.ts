import assert from "node:assert/strict";
import { chromium } from "playwright";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/lan-map-selection.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=await built.outputs.find(o=>o.path.endsWith(".js"))!.text(),origin="http://127.0.0.1:4626";
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const ctx=await browser.newContext({serviceWorkers:"block"}),blocked:string[]=[],errors:string[]=[];
    await ctx.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.href);return r.abort();}
        return r.fulfill(u.pathname==="/app.js"?{contentType:"application/javascript",body:js}:{contentType:"text/html",body:'<!doctype html><script src="/app.js" type="module"></script>'});
    });
    await ctx.routeWebSocket("**/*",s=>{blocked.push(s.url());s.close();});
    const p=await ctx.newPage();p.on("pageerror",e=>errors.push(String(e)));
    await p.goto(origin);await p.waitForFunction(()=>typeof (window as any).runLanMapSelection==="function");
    const useRtc=process.env.RA2_LAN_RTC==="1";
    const r=await p.evaluate(useRtc=>(window as any).runLanMapSelection(useRtc),useRtc);
    console.log(JSON.stringify(r,null,2));
    assert.deepEqual(r.transport,["open","open"]);assert(r.blockedUntilSync);
    assert.equal(r.first,r.expectedFirst);assert.notEqual(r.first,r.guestDigest);assert.equal(r.hostDigest,r.guestDigest);assert.equal(r.guestDigest,r.expectedSecond);
    assert.equal(r.selectionIds[0],r.selectionIds[1]);assert.equal(r.gameIds[0],r.gameIds[1]);assert.deepEqual(r.menuNames,["Blue","Amber"]);
    assert.deepEqual(r.humanOptions.map((o:any)=>[o.name,o.teamId]),[["Blue",0],["Amber",0]]);
    assert.equal(r.humanOptions[1].colorId,3);assert.equal(r.ai.difficulty,1);assert.equal(r.credits,4500);
    assert.notDeepEqual(r.positions[0],r.beforePositions[0]);assert.notDeepEqual(r.positions[1],r.beforePositions[1]);
    assert.deepEqual(r.matchingPositions,[r.positions,r.positions]);
    for(const type of ["map-chunk","map-complete","start-game","lan-game-turn","lan-game-load-progress"])assert(r.receivedTypes.includes(type));
    assert.equal(r.ticks,300);assert.equal(r.finalHashes[0],r.finalHashes[1]);
    assert(r.result.every((o:any)=>!o.ended&&!o.localDefeated&&o.opponents===1));assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
    console.log("PASS actual browser "+r.transportType+" room map transfer and two-client same-engine co-op lockstep movement",browser.version());
}finally{await browser.close();}
