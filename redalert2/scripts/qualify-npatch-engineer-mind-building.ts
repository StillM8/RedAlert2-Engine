/** #169 B68 genuine temporary building-control, engineer capture and controller death. */
import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-engineer-mind-building.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const origin="http://127.0.0.1:4430",ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
  return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
 await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runEngineerMindBuilding==="function");
 const run=(opts:any={})=>page.evaluate(o=>(window as any).runEngineerMindBuilding(o),opts);
 const check=(r:any)=>{
  const {initial:i,acquired:a,captured:c,final:f}=r;
  assert.equal(a.work.owner,1);assert.equal(a.work.linked,i.controller.id);assert.equal(a.work.original,2);
  assert.deepEqual(a.roster,[i.work.id]);assert(a.capacity);assert.deepEqual(a.power,[0,100,0]);
  assert.equal(c.work.owner,0);assert.equal(c.captureCount,1);assert(!c.engineerPresent);
  assert.equal(c.work.linked,null);assert.equal(c.work.original,null);assert(!c.work.permanent);
  assert.deepEqual(c.roster,[]);assert(!c.capacity);assert.deepEqual(c.power,[100,0,0]);
  assert.equal(f.work.owner,0);assert.equal(f.work.linked,null);assert(!f.controller.present);
  assert.deepEqual(f.power,[100,0,0]);assert.deepEqual(f.events.filter((e:any)=>e.kind==="owner").map((e:any)=>[e.from,e.to]),[[2,1],[1,0]]);
  assert.equal(f.events.find((e:any)=>e.kind==="destroy").killer,i.gun);
 };
 const capture=await run();check(capture);
 console.log("PASS actual acquisition/capture/controller destruction",JSON.stringify({acquired:capture.acquired,captured:capture.captured,final:capture.final}));
 for(const o of [{edition:"none"},{immunity:true},{immunity:"omitted"}]){
    const r=await run({...o,mode:"acquire-only"});assert.equal(r.acquired.work.owner,2);assert.equal(r.acquired.work.linked,null);assert.deepEqual(r.acquired.roster,[]);
 }
 const release=await run({mode:"release"});assert.equal(release.captured.work.owner,1);assert.equal(release.final.work.owner,2);assert.deepEqual(release.final.power,release.initial.power);
 const damage=await run({mode:"damage"});assert.equal(damage.captured.work.hp,150);assert.equal(damage.captured.work.owner,1);
 assert.equal(damage.captured.captureCount,0);assert.equal(damage.captured.work.linked,damage.initial.controller.id);assert.equal(damage.final.work.owner,2);
 const reuse=await run({mode:"reuse"});assert.equal(reuse.reused.work.owner,0);assert.equal(reuse.reused.subject.owner,1);
 assert.deepEqual(reuse.reused.roster,[reuse.initial.subject.id]);assert.equal(reuse.final.work.owner,0);assert.equal(reuse.final.subject.owner,2);
 for(const edition of ["extended-169","none"]){
    const r=await run({edition,immunity:"omitted",permanent:true});assert.equal(r.acquired.work.owner,1);assert(r.acquired.work.permanent);
    assert.equal(r.acquired.work.linked,null);assert.deepEqual(r.acquired.roster,[]);assert.equal(r.captured.work.owner,0);assert(r.captured.work.permanent);assert.equal(r.final.work.owner,0);
 }
 for(const at of ["acquired","captured"]){
    const r=await page.evaluate(a=>(window as any).rebindEngineerMindBuilding(a),at);
    assert(r.displaced&&r.restored&&r.snapshotExact);assert.deepEqual(r.source,r.rebound);assert(r.left.length>20);assert.deepEqual(r.left,r.right);
    check(r.source);console.log("PASS strict",at,JSON.stringify({matchedTicks:r.left.length,finalHash:r.source.final.hash}));
 }
 assert.deepEqual(errors,[]);console.log("PASS",browser.version(),"11 synthetic mind-controlled building cases; no external requests or sockets");
}finally{await browser.close();}
