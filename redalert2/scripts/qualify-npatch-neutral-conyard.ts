/** #169 B60 authored neutral-owner construction-yard transfer, ordinary skirmish input. */
import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-neutral-conyard.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const origin="http://127.0.0.1:4429",ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
  return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
 await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runNeutralConyard==="function");
 const check=(r:any,spare:boolean)=>{
    const {initial:i,beforeTransfer:b,transferred:t,held:h,final:f}=r,id=i.hub.id;
    assert(b.queue[0].spent>1&&b.queue[0].spent<200);assert.equal(t.flag,true);
    assert.deepEqual(t.events,[{id,from:0,to:2,tick:t.tick-1}]);
    assert.deepEqual(t.hub,{...i.hub,owner:2,country:"Civilian"});
    assert.deepEqual(t.membership,[false,false,true]);
    assert.deepEqual(t.production,[{count:spare?1:0,primary:spare?i.spare:null},{count:0,primary:null},null]);
    assert.deepEqual(t.power,[spare?100:0,0,100]);assert.deepEqual(h.events,t.events);assert.deepEqual(h.production,t.production);
    assert.equal(f.credits,i.credits-200);assert.equal(f.panelIds.length,1);assert.deepEqual(f.queue,[]);
    if(spare){
        assert(h.queue[0].spent>t.queue[0].spent&&h.available);assert.deepEqual(f.membership,t.membership);
        assert.deepEqual(f.power,[130,0,100]);
    }else{
        assert.equal(h.credits,i.credits);assert(!h.available);assert.deepEqual(t.queue,[]);assert.deepEqual(h.queue,[]);
        assert.deepEqual(r.recaptured.hub,i.hub);assert.deepEqual(r.recaptured.production,i.production);
        assert.deepEqual(r.recaptured.events,[...t.events,{id,from:2,to:0,tick:r.recaptured.tick-5}]);
        assert(!r.recaptured.engineerPresent);assert.deepEqual(f.power,[130,0,0]);
    }
 };
 for(const [edition,spare] of [["extended-169",false],["extended-169",true],["none",false]] as const){
   const r=await page.evaluate(a=>(window as any).runNeutralConyard(...a),[edition,spare]);check(r,spare);
   console.log("PASS transfer",JSON.stringify({edition,spare,partial:r.beforeTransfer.queue,transferred:r.transferred,final:r.final}));
 }
 const missing=await page.evaluate(()=>(window as any).runNeutralConyard("extended-169",false,"NonexistentHouse"));
 assert(missing.transferred.flag);assert.deepEqual(missing.transferred.events,[]);assert.deepEqual(missing.transferred.hub,missing.initial.hub);
 assert.deepEqual(missing.transferred.production,missing.initial.production);assert(missing.held.queue[0].spent>missing.transferred.queue[0].spent);
 for(const spare of [false,true]){
    const r=await page.evaluate(s=>(window as any).rebindNeutralConyard(s),spare);
    assert(r.displaced&&r.restored&&r.snapshotExact);assert.deepEqual(r.source,r.rebound);
    assert(r.left.length>20);assert.deepEqual(r.left,r.right);check(r.source,spare);
    console.log("PASS strict neutral-owner rebind",JSON.stringify({spare,matchedTicks:r.left.length,finalHash:r.source.final.hash}));
 }
 assert.deepEqual(errors,[]);console.log("PASS",browser.version(),"six synthetic neutral-conyard cases; no external requests or sockets");
}finally{await browser.close();}
