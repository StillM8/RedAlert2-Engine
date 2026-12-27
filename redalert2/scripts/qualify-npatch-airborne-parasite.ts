/** #169 B26 actual infestation, takeoff and fatal self-caused airborne ejection. */
import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-airborne-parasite.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const origin="http://127.0.0.1:4434",ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
  return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
 await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runAirborneParasite==="function");
 const run=(...args:any[])=>page.evaluate(o=>(window as any).runAirborneParasite(...o),args);
 for(const attempt of [false,true]){
    const r=await run("extended-169",true,false,attempt);
    assert.equal(r.initial.host.zone,r.ground);assert.equal(r.infested.parasite,r.initial.drone.id);
    assert(r.airborne.host.alt>0&&r.ejected.host.crash&&!r.ejected.drone.dead);
    assert.equal(r.ejected.drone.alt,r.ejected.host.alt);assert.equal(r.ejected.drone.zone,r.air);
    assert.deepEqual(r.ejected.drone.tile,r.ejected.host.tile);assert.equal(r.ejected.parasite,null);
    assert.deepEqual(r.trace.map((s:any)=>s.alt),Array.from({length:26},(_,i)=>400-i*16));
    assert(r.trace.every((s:any)=>JSON.stringify(s.tile)===JSON.stringify(r.ejected.drone.tile)));
    assert(r.final.drone.dead&&!r.final.ownerHasDrone);assert.equal(r.final.drone.alt,0);assert.equal(r.final.drone.zone,r.ground);
    assert.deepEqual(r.final.ledger,{blueKilled:1,blueLost:1,amberKilled:0,amberLost:1});
    assert.equal(r.final.events.find((e:any)=>e.kind==="death"&&e.id===r.initial.host.id).killer,r.initial.drone.id);
    assert.equal(r.final.events.find((e:any)=>e.kind==="death"&&e.id===r.initial.drone.id).killer,null);
    if(attempt){assert(r.attempted&&r.attemptedStop&&r.refusal.unchanged);assert(r.refusal.message.includes("npatch-169-parasite-fall"))}
    console.log("PASS actual fatal ejection",JSON.stringify({attempt,infested:r.infested,airborne:r.airborne,ejected:r.ejected,trace:r.trace,final:r.final,refusal:r.refusal}));
 }
 const stock=await run("none");assert(stock.ejected.host.alt>0&&stock.ejected.host.crash);assert.equal(stock.ejected.drone.alt,0);assert(!stock.final.drone.dead);
 const ground=await run("extended-169",false);assert.equal(ground.ejected.drone.alt,0);assert(!ground.final.drone.dead);
 const external=await run("extended-169",true,true);assert(external.airborne.host.alt>0&&external.final.host.dead&&external.final.drone.dead);assert.equal(external.ejected,undefined);
 assert.deepEqual(errors,[]);console.log("PASS",browser.version(),"five authored actual B26 lifecycle cases; no external requests or sockets");
}finally{await browser.close();}
