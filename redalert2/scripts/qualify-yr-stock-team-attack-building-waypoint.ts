import assert from "node:assert/strict";
import {chromium} from "playwright";
const entry="/scripts/fixtures/yr-stock-team-attack-building-waypoint.browser.ts";
const oldRoot=process.env.RA2_OLD_SOURCE_ROOT;if(!oldRoot)throw Error("Need exact previous source and identical authored fixture");
const build=async(root:string)=>{const r=await Bun.build({entrypoints:[root+entry],target:"browser",define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"', "__RA2_TAURI_BUILD__":"false"}});if(!r.success)throw Error(r.logs.map(l=>l.message).join("\n"));return r.outputs.find(o=>o.path.endsWith(".js"))!.text();};
const old=await build(oldRoot),next=await build(import.meta.dir+"/..");
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4438",external:string[]=[],pageErrors:string[]=[],consoleErrors:string[]=[];
const exact=(a:any,b:any)=>{assert.equal(JSON.stringify(a),JSON.stringify(b),"Exact canonical replay rows differ");};
const clean=(r:any)=>{assert.deepEqual(r.media,[]);assert.deepEqual(r.playback,[]);};
try{
 for(const probe of ["building","empty","nonbuilding"]){
 for(const creatorOld of [true,false]){
  const ctx=await browser.newContext({serviceWorkers:"block"});
  await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||!["/","/old.js","/new.js"].includes(u.pathname)){external.push(u.origin+u.pathname);return r.abort();}
    if(u.pathname==="/old.js"||u.pathname==="/new.js")return r.fulfill({contentType:"text/javascript",body:u.pathname==="/old.js"?old:next});
    return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="'+(u.searchParams.has("old")?"/old.js":"/new.js")+'"></script>'});});
  await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
  await ctx.addInitScript(()=>{const w=window as any;w.authoredPlaybackCalls=[];HTMLMediaElement.prototype.play=function(){w.authoredPlaybackCalls.push("HTMLMediaElement.play");return Promise.reject(Error("Media disabled"));};if(w.AudioBufferSourceNode)w.AudioBufferSourceNode.prototype.start=function(){w.authoredPlaybackCalls.push("AudioBufferSourceNode.start");throw Error("Audio disabled");};});
  const page=async<T>(useOld:boolean,fn:(p:any)=>Promise<T>)=>{const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));p.on("dialog",d=>{pageErrors.push("dialog "+d.type());void d.dismiss();});p.on("console",m=>{if(m.type()==="error"){consoleErrors.push(m.text());console.log("browser console error",m.text());}});try{await p.goto(origin+"/?"+new URLSearchParams({case:probe,...(useOld?{old:"1"}:{new:"1"})}));await p.waitForFunction(()=>typeof(window as any).createBuildingAttackMission==="function");return await fn(p);}finally{await p.close();}};
  const r:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createBuildingAttackMission("normal")));console.log("CREATOR",JSON.stringify({probe,creatorOld,r}));
  clean(r);assert.deepEqual(r.errors,[]);assert.deepEqual(r.notices,creatorOld?["Game saved","Game saved"]:["Game saved"]);
  assert(r.witness.every((x:any)=>x.profile.id==="yr"&&x.profile.engine===4&&x.profile.activeEngine===4&&x.solo));
  assert.equal(r.init.target.hp,90);if(creatorOld||probe!=="building")assert.equal(r.final.target.hp,90);else assert.equal(r.final.target,null);assert.equal(r.final.decoy.hp,180);
  assert.equal(r.final.ended,!creatorOld);assert.equal(r.final.tick,creatorOld?320:probe==="building"?135:18);
  if(probe!=="building"){exact(r.final.nonbuilding,r.init.nonbuilding);exact(r.final.occupants,r.init.occupants);assert.equal(r.final.flags[1],false);}
  assert.equal(r.score,creatorOld?null:"gui:gameresultvictory");assert.deepEqual(r.complete.records,[]);
  assert.deepEqual(r.events,creatorOld||probe!=="building"?[]:[{tick:96,id:1,actor:5,weapon:"WaypointProbe",damage:30,hp:60},{tick:114,id:1,actor:5,weapon:"WaypointProbe",damage:30,hp:30},{tick:132,id:1,actor:5,weapon:"WaypointProbe",damage:30,hp:0}]);
  assert(r.active.unchanged);if(creatorOld){assert.equal(r.active.error,null);assert(r.active.marker);assert.equal(r.active.after-r.active.before,2);}
  else {assert.match(r.active.error,/active stock team waypoint attack/i);assert.equal(r.active.marker,null);assert.equal(r.active.after,r.active.before);assert(r.forged);if(probe!=="building")assert(r.active.row.team.scripts?.[0].attackWaypointSkip);}
  for(const targetOld of [!creatorOld,creatorOld]){
   for(const [kind,entry] of [["load",r.initialId],["direct-load",r.initialId],["background",null],["viewer",r.terminalId],["direct-viewer",r.terminalId]]){
    let id=entry,marker:any;
    if(kind==="background"){const b:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createBuildingAttackBackground()));console.log("BACKGROUND",JSON.stringify({probe,creatorOld,targetOld,b}));exact(b.row,r.init);id=b.id;marker=b.marker;}
    const x:any=await page(targetOld,p=>p.evaluate(({kind,id,marker})=>(window as any).openBuildingAttackMission({kind,id,marker}),{kind,id,marker}));console.log("OPEN",JSON.stringify({probe,creatorOld,targetOld,x}));clean(x);
    if(targetOld!==creatorOld){assert(!x.admitted);assert.deepEqual(x.witness,[]);assert.equal(x.rows.length,0);assert.notEqual(x.identity,r.identity);}
    else {assert(x.admitted&&x.finished);assert.deepEqual(x.errors,[]);assert.deepEqual(x.notices,[]);assert.equal(x.identity,r.identity);exact(x.restored,r.init);exact(x.rows,r.rows);exact(x.final,r.final);}
   }
  }
  if(!creatorOld){
   for(const kind of ["load","direct-load","background","viewer","direct-viewer"]){
    const id=kind==="background"?r.forged.autoId:r.forged.id,marker=kind==="background"?r.forged.marker:undefined;
    const x:any=await page(false,p=>p.evaluate(({kind,id,marker})=>(window as any).openBuildingAttackMission({kind,id,marker}),{kind,id,marker}));
    console.log("FORGED",JSON.stringify({probe,x}));clean(x);assert(!x.admitted);assert.deepEqual(x.witness,[]);assert.equal(x.rows.length,0);
   }
   if(probe==="empty"){
   const z:any=await page(false,p=>p.evaluate(()=>(window as any).createBuildingAttackMission("settled")));console.log("SETTLED",JSON.stringify(z));clean(z);
   assert(z.settled);assert.equal(z.settled.row.tick,30);assert.equal(z.settled.row.target.hp,90);assert.equal(z.settled.row.ended,false);assert.equal(z.settled.row.team.scripts,undefined);assert(z.final.ended);assert.equal(z.score,"gui:gameresultvictory");
   for(const kind of ["load","direct-load"]){const x:any=await page(false,p=>p.evaluate(({kind,id})=>(window as any).openBuildingAttackMission({kind,id,scenario:"settled"}),{kind,id:z.settled.id}));console.log("SETTLED_OPEN",JSON.stringify(x));clean(x);assert(x.admitted&&x.finished);exact(x.restored,z.settled.row);exact(x.rows,z.rows.slice(30));exact(x.final,z.final);}
  }
  }
  await ctx.close();
 }
 }
 assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);assert.deepEqual(consoleErrors,[]);
 console.log("PASS mounted stock YR native building-only waypoint actual attack and null continuation, real Score, all cold and forged gates",browser.version());
}finally{await browser.close();}
