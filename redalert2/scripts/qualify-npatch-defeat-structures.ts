/** #169 B56, actual multiplayer short-game defeat in isolated browser. */
import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-defeat-structures.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const origin="http://127.0.0.1:4427",ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
  return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
 const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));p.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
 await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).returnStructuresSkirmish==="function");
 const base={edition:"extended-169",global:"omitted",unmarkedPlain:true};
 const run=(mode:string,profile:any)=>p.evaluate(([m,o])=>(window as any).returnStructuresSkirmish(m,undefined,o),[mode,{...base,...profile}]);
 const returned=(r:any,tech:string,urban:string)=>{
  assert(r.defeated&&!r.resigned&&!r.blueDefeated);assert(r.before.TECH.operational);assert.equal(r.before.URBAN.occupants,2);
  assert(r.after.TECH.alive&&!r.after.TECH.operational);assert.equal(r.after.TECH.house,tech);
  assert(r.after.URBAN.alive);assert.equal(r.after.URBAN.house,urban);assert.equal(r.after.URBAN.occupants,0);
  assert.equal(r.survivingOccupants,0);assert.equal(r.survivingOccupantObjects,0);
  for(const n of ["VETO","OWNTECH","FOREIGNTECH"])assert(!r.after[n].alive);
 };
 const standard=await run("defeat",{standard:true});returned(standard,"Civilian","Civilian");assert(!standard.after.PLAIN.alive);
 const district=await run("defeat",{});returned(district,"DistrictA","DistrictB");assert(!district.after.PLAIN.alive);
 for(const [mode,profile] of [["defeat",{edition:"none"}],["defeat",{global:"no"}],["campaign",{}]] as const){
  const r=await run(mode,profile);assert(r.defeated);assert(Object.values(r.after).every((o:any)=>!o.alive));
 }
 for(const mode of ["unknown","original-defeated"]){
  const r=await run(mode,{lethal:true});assert(r.defeated&&!r.resigned);assert(!r.after.TECH.alive);assert.equal(r.after.URBAN.house,"DistrictB");
 }
 const resign=await run("resign",{unmarkedPlain:false});assert(resign.resigned&&!resign.after.TECH.alive);assert.equal(resign.after.PLAIN.house,"DistrictB");
 const explicit=await run("defeat",{global:"no",unmarkedPlain:false});assert(!explicit.after.TECH.alive);assert.equal(explicit.after.PLAIN.house,"DistrictB");
 const a=await run("restore",{lethal:true,unmarkedPlain:false}),b=a.restored;
 returned(a,"DistrictA","DistrictB");returned(b,"DistrictA","DistrictB");
 assert.equal(b.displaced,4);assert.equal(b.restored,3);assert(b.hashDisplaced&&b.hashRestored&&b.rejected&&b.snapshotExact);
 assert.deepEqual(b.restoredWorld,a.worldBoundary);assert.deepEqual(b.trace,a.trace);assert.deepEqual(b.after,a.after);
 assert.equal(b.finalHash,a.finalHash);assert.equal(b.finalTick,a.finalTick);
 assert.deepEqual(errors,[]);console.log("PASS",browser.version(),"10 offline authored scenarios, matched strict rebind",JSON.stringify({trace:a.trace.map((r:any)=>[r.tick,r.hash]),finalTick:a.finalTick,finalHash:a.finalHash,returned:a.after}));
}finally{await browser.close();}
