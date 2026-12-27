/** #169 B64 genuine capture, cloak/decloak, release and actual authored Anim geometry. */
import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-hidden-mind-marker.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const origin="http://127.0.0.1:4434",ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
 await ctx.route("**/*",r=>{if(new URL(r.request().url()).origin!==origin){errors.push("external");return r.abort();}
  return new URL(r.request().url()).pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
 await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runHiddenMindMarker==="function");
 const run=(o:any[]=[])=>page.evaluate(args=>(window as any).runHiddenMindMarker(...args),o);
 let n=0;
 for(const args of [[],["none","BenchRing"],["extended-169",""],["extended-169","none"],["extended-169","BenchRing",false],["extended-169","BenchRing",false,true]]){
   const r=await run(args);assert(r.gpu&&r.removed);assert.equal(r.captured.state.owner,"Blue");
   for(const p of [r.initial,r.captured,r.hidden,r.fired,r.rehidden,r.released])assert(p.presentationOnly);
   if(args.length===0){
     for(const v of Object.values(r.captured.views) as any[])assert(v.marker&&v.drawn&&v.meshes>0);
     assert(r.hidden.state.cloaked&&r.hidden.state.controller===r.controllerId);
     for(const v of Object.values(r.hidden.views) as any[])assert(!v.marker&&!v.drawn&&v.meshes===0);
     assert(r.hidden.views.owner.unitVisible&&r.hidden.views.ally.unitVisible&&!r.hidden.views.enemy.unitVisible);
     assert(!r.fired.state.cloaked&&r.fired.views.enemy.drawn&&r.fired.views.owner.meshes>0);
     assert(r.rehidden.state.cloaked&&!r.rehidden.views.owner.marker);
     assert.equal(r.released.state.owner,"Amber");assert.equal(r.released.state.controller,null);
     assert.equal(r.metrics.created,2);assert.equal(r.metrics.disposed,2);assert(r.metrics.realMeshes>0);
   }else if(args[2]===false&&args[3]!==true){
     assert(r.hidden.views.owner.marker&&r.rehidden.views.owner.meshes>0&&!r.released.views.owner.marker);
     assert.equal(r.metrics.created,1);assert.equal(r.metrics.disposed,1);
   }else{
     assert.equal(r.metrics.created,0);assert.equal(r.metrics.realMeshes,0);
     if(args[3]===true)assert(r.released.state.permanent&&r.released.state.owner==="Blue");
   }
   console.log("PASS",JSON.stringify({args,metrics:r.metrics,states:[r.captured,r.hidden,r.fired,r.rehidden,r.released].map((p:any)=>({tick:p.state.tick,cloaked:p.state.cloaked,controller:p.state.controller,views:p.views}))}));n++;
 }
 assert.deepEqual(errors,[]);console.log("PASS",browser.version(),n,"cases with authored SHP/Anim render geometry; no external requests or sockets");
}finally{await browser.close();}
