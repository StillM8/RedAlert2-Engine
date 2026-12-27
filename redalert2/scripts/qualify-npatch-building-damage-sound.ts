/** B65 authored actual weapon, repair and silent recording-sink sound routing. */
import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-building-damage-sound.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const origin="http://127.0.0.1:4434",ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
  return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
 await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runBuildingDamageSound==="function");
 const run=(...args:any[])=>page.evaluate(o=>(window as any).runBuildingDamageSound(...o),args);
 const shape=(r:any)=>Object.fromEntries(Object.entries(r).filter(([_k,v]:any)=>v?.hp!==undefined).map(([k,v]:any)=>[k,{tick:v.tick,hp:v.hp,level:v.level,hash:v.hash,damage:v.damage,heals:v.heals,shots:v.shots,calls:v.calls}]));
 for(const edition of ["extended-169","none"]){
   const r=await run(edition);
   assert.equal(r.half.hp,75);assert.equal(r.half.level,r.levels.Yellow);assert.equal(r.half.calls.length,1);
   assert.equal(r.below.hp,73);assert.equal(r.below.damage[1].before,50);
   assert.equal(r.below.calls.length,edition==="extended-169"?1:2);
   assert.equal(r.repaired.hp,77);assert.equal(r.repaired.level,r.levels.Green);assert.equal(r.repaired.heals.length,1);
   assert.equal(r.recross.hp,75);assert.equal(r.red.hp,30);assert.equal(r.red.level,r.levels.Red);
   assert.equal(r.belowRed.hp,26);assert.equal(r.belowRed.damage.at(-1).before,20);
   assert(r.lethal.dead);
   assert.deepEqual(r.lethal.calls.map((c:any)=>c.hp),edition==="extended-169"?[75,75,30]:[75,73,75,30,26,0]);
   for(const c of r.lethal.calls){assert.equal(c.target,r.initial.id);assert.equal(c.owner,"Blue");assert.equal(c.channel,r.effectChannel);assert.equal(c.loops,0);}
   console.log("PASS lifecycle",edition,JSON.stringify(shape(r)));
   for(const direct of [true,"yellow"]){
      const result=await run(edition,"building",direct);
      assert.equal(result.crossed.hp,direct===true?30:70);assert.equal(result.crossed.calls.length,1);
   }
   for(const kind of ["unit","wall"]){
      const result=await run(edition,kind);assert.equal(result.half.hp,75);assert.equal(result.below.hp,73);
      assert.equal(result.below.wall,kind==="wall");assert.deepEqual(result.below.calls,[]);
   }
 }
 assert.deepEqual(errors,[]);console.log("PASS",browser.version(),"10 authored actual action/sound recording cases, no audio playback, no external requests or sockets");
}finally{await browser.close();}
