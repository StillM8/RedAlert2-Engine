import assert from "node:assert/strict";
import {chromium} from "playwright";
const entry="/scripts/fixtures/yr-stock-buildings-cleared.browser.ts";
const oldRoot=process.env.RA2_OLD_SOURCE_ROOT;if(!oldRoot)throw Error("Need exact previous source and identical authored fixture");
const build=async(root:string)=>{const r=await Bun.build({entrypoints:[root+entry],target:"browser",define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"', "__RA2_TAURI_BUILD__":"false"}});if(!r.success)throw Error(r.logs.map(l=>l.message).join("\n"));return r.outputs.find(o=>o.path.endsWith(".js"))!.text();};
const old=await build(oldRoot),next=await build(import.meta.dir+"/..");
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4439",external:string[]=[],pageErrors:string[]=[],consoleErrors:string[]=[];
const exact=(a:any,b:any)=>assert.equal(JSON.stringify(a),JSON.stringify(b),"Exact canonical replay rows differ");
const clean=(r:any)=>{assert.deepEqual(r.media,[]);assert.deepEqual(r.playback,[]);};
const cases=process.env.RA2_CLEARED_CASES?.split(",")??["capture","delayed","initial","destroy","recapture","destroy-rebuilt","remaining"];
const counts={creators:0,same:0,cross:0,forged:0,background:0,rows:0};
try{
 for(const probe of cases){
 for(const creatorOld of [true,false]){
  const ctx=await browser.newContext({serviceWorkers:"block"});
  await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||!["/","/old.js","/new.js"].includes(u.pathname)){external.push(u.origin+u.pathname);return r.abort();}
    if(u.pathname==="/old.js"||u.pathname==="/new.js")return r.fulfill({contentType:"text/javascript",body:u.pathname==="/old.js"?old:next});
    return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="'+(u.searchParams.has("old")?"/old.js":"/new.js")+'"></script>'});});
  await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
  await ctx.addInitScript(()=>{const w=window as any;w.authoredPlaybackCalls=[];HTMLMediaElement.prototype.play=function(){w.authoredPlaybackCalls.push("HTMLMediaElement.play");return Promise.reject(Error("Media disabled"));};if(w.AudioBufferSourceNode)w.AudioBufferSourceNode.prototype.start=function(){w.authoredPlaybackCalls.push("AudioBufferSourceNode.start");throw Error("Audio disabled");};});
  const page=async<T>(useOld:boolean,fn:(p:any)=>Promise<T>)=>{const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));p.on("dialog",d=>{pageErrors.push("dialog "+d.type());void d.dismiss();});p.on("console",m=>{if(m.type()==="error"){consoleErrors.push(m.text());console.log("browser console error",m.text());}});try{await p.goto(origin+"/?"+new URLSearchParams({case:probe,...(useOld?{old:"1"}:{new:"1"})}));await p.waitForFunction(()=>typeof(window as any).createBuildingsClearedMission==="function");return await fn(p);}finally{await p.close();}};
  const r:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createBuildingsClearedMission()));counts.creators++;console.log("CREATOR",JSON.stringify({probe,creatorOld,r}));clean(r);assert.deepEqual(r.errors,[]);
  assert(r.witness.every((x:any)=>x.profile.id==="yr"&&x.profile.engine===4&&x.profile.activeEngine===4&&x.solo));
  const won=creatorOld?["destroy","destroy-rebuilt"].includes(probe):["capture","delayed","initial","destroy","recapture"].includes(probe);
  assert.equal(r.final.ended,won);assert.equal(r.final.flag,won);assert.equal(r.score,won?"gui:gameresultvictory":null);
  const expectedTick=creatorOld?({destroy:110,"destroy-rebuilt":241} as any)[probe]??360:({capture:60,delayed:241,initial:1,destroy:110,recapture:307} as any)[probe]??360;
  assert.equal(r.final.tick,expectedTick);
  assert(r.final.guard.some((a:any)=>a.name==="MECHANIC"&&a.world&&a.owned&&a.hp===50));
  if(["capture","delayed","recapture","remaining"].includes(probe)){
   const cap=r.events.filter((x:any)=>x.kind==="BuildingCapture");
   assert.equal(cap[0].id,r.init.guard.find((a:any)=>a.name==="DEPOT").id);
   exact([cap[0].tick,cap[0].previous,cap[0].owner,cap[0].hp],[59,"Guard","Commander",90]);
   assert(!r.events.some((x:any)=>x.kind==="ObjectDestroy"));
  }
  if(probe==="destroy-rebuilt"){const d=r.events.find((x:any)=>x.kind==="ObjectDestroy"),s=r.events.find((x:any)=>x.kind==="ObjectSpawn");
   exact([d.tick,d.name,d.owner,d.hp,s.tick,s.name,s.owner,s.hp],[109,"DEPOT","Guard",0,150,"DECOY","Guard",180]);}
  if(probe==="recapture"){const changes=r.events.filter((x:any)=>x.kind==="ObjectOwnerChange");
   exact(changes.map((x:any)=>[x.tick,x.name,x.previous,x.owner]),[[59,"DEPOT","Guard","Commander"],[120,"DEPOT","Commander","Guard"],[306,"DEPOT","Guard","Commander"]]);
   assert(changes.every((x:any)=>x.id===changes[0].id));}
  const open=(useOld:boolean,kind:string,id:string,marker?:any)=>page(useOld,p=>p.evaluate((v:any)=>(window as any).openBuildingsClearedMission(v),{kind,id,marker}));
  for(const kind of ["load","direct-load","viewer","direct-viewer"]){
   const id=kind.includes("viewer")?r.terminalId:r.saved?.id??r.initialId;
   const q:any=await open(creatorOld,kind,id);console.log("SAME",JSON.stringify({probe,creatorOld,q}));clean(q);assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);assert.equal(q.identity,r.identity);
   if(kind.includes("viewer")){exact(q.restored,r.init);exact(q.rows,r.rows);}
   else{const t=r.saved?.row.tick??0;exact(q.restored,r.saved?.row??r.init);exact(q.rows,r.rows.slice(t));}
   exact(q.final,r.final);counts.same++;counts.rows+=q.rows.length;
   const x:any=await open(!creatorOld,kind,id);console.log("CROSS",JSON.stringify({probe,creatorOld,x}));clean(x);assert(!x.admitted);assert.equal(x.witness.length,0);assert.notEqual(x.identity,r.identity);assert(x.errors.length>0);counts.cross++;
  }
  for(const targetOld of [!creatorOld,creatorOld]){
   const b:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createBuildingsClearedBackground()));console.log("BACKGROUND",JSON.stringify({probe,creatorOld,targetOld,b}));clean(b);exact(b.row,r.saved?.row??r.init);counts.background++;
   const q:any=await open(targetOld,"background",b.id,b.marker);console.log(targetOld===creatorOld?"SAME":"CROSS",JSON.stringify({probe,creatorOld,q}));clean(q);
   if(targetOld===creatorOld){assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);exact(q.restored,r.saved?.row??r.init);exact(q.rows,r.rows.slice(b.row.tick));exact(q.final,r.final);counts.same++;counts.rows+=q.rows.length;}
   else{assert(!q.admitted);assert.equal(q.witness.length,0);counts.cross++;}
  }
  if(!creatorOld)for(const f of r.forged){for(const kind of ["direct-load","direct-viewer"]){const x:any=await open(creatorOld,kind,f.id);console.log("FORGED",JSON.stringify({probe,creatorOld,f,x}));clean(x);assert(!x.finished);assert(x.errors.some((e:any)=>/Invalid condition progress|standing Buildings Cleared/.test(JSON.stringify(e))));exact(x.final,r.saved.row);counts.forged++;}}
  await ctx.close();
 }
 }
 assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);assert.deepEqual(consoleErrors,[]);
 console.log("PASS actual mounted stock YR Event10 standing ordinary building ownership, real Score, cold OPFS and forged gates",browser.version(),JSON.stringify(counts));
}finally{await browser.close();}
