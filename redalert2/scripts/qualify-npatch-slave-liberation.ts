/** #169 B94 actual authored superweapon/input and slave-owner continuity. */
import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-slave-liberation.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const origin="http://127.0.0.1:4432",ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
  return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
 await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runSlaveLiberation==="function");
 const run=(opts:any={})=>page.evaluate(o=>(window as any).runSlaveLiberation(o),opts);
 const check=(r:any,owner:number,weapon=false)=>{
  const {initial:i,contact:c,final:f}=r;
  assert.deepEqual(i.workerCounts,[0,2,0,0]);assert(i.miner.present&&i.miner.owner===1&&i.miner.hp===200);assert.deepEqual(i.events,[]);
  assert.equal(i.workers.length,2);assert.deepEqual(c.miner,{...i.miner,hp:0,present:false});
  const membership=[0,1,2,3].map(n=>n===owner),workers=i.workers.map((o:any)=>({...o,owner,membership}));
  assert.deepEqual(c.workers,workers);assert.deepEqual(f.workers,workers);assert.deepEqual(c.workerCounts,membership.map(x=>x?2:0));assert.deepEqual(f.workerCounts,c.workerCounts);
  const deathTick=c.tick-1;
  assert.deepEqual(c.events,[...workers.map((o:any)=>({kind:"owner",id:o.id,from:1,to:owner,tick:deathTick})),
    {kind:"destroy",id:i.miner.id,player:owner,weapon:weapon?"Probe":null,source:weapon?i.gun:null,tick:deathTick}]);
  assert.deepEqual(f.events,c.events);assert.deepEqual(f.kills,[0,1,2].map(n=>n===owner?1:0));assert.equal(f.amberLosses,1);
  assert.deepEqual(c.warheads,[{owner,tick:deathTick}]);assert.deepEqual(c.shots,weapon?[{id:i.gun,weapon:"Probe",tick:deathTick}]:[]);
 };
 for(const mode of ["storm","dominator"]){
  for(const [edition,caster,owner] of [["extended-169","Blue",0],["extended-169","Azure",2],["none","Blue",0]] as const){
   const r=await run({mode,edition,caster});check(r,owner);
   console.log("PASS liberation",JSON.stringify({mode,edition,caster,contact:r.contact,finalHash:r.final.hash}));
  }
 }
 check(await run({mode:"weapon"}),0,true);
 const damage=await run({mode:"nonlethal"});assert(damage.contact.miner.present&&damage.contact.miner.hp===180);
 assert.deepEqual(damage.final.workers,damage.initial.workers);assert.deepEqual(damage.final.workerCounts,[0,2,0,0]);assert.deepEqual(damage.final.events,[]);assert.deepEqual(damage.final.kills,[0,0,0]);
 for(const mode of ["storm","dominator"])for(const at of ["initial","contact"]){
  const r=await page.evaluate(([a,m])=>(window as any).rebindSlaveLiberation(a,m),[at,mode]);
  assert(r.displaced&&r.restored&&r.snapshotExact);assert.deepEqual(r.source,r.rebound);assert(r.left.length>=45);assert.deepEqual(r.left,r.right);check(r.source,0);
  console.log("PASS matched-roster strict",mode,at,JSON.stringify({matchedTicks:r.left.length,finalHash:r.source.final.hash}));
 }
 assert.deepEqual(errors,[]);console.log("PASS",browser.version(),"12 B94 synthetic owner-attribution cases; no external requests or sockets");
}finally{await browser.close();}
