import assert from "node:assert/strict";
import {chromium} from "playwright";
const entry="/scripts/fixtures/yr-stock-paid-infantry-adjacent-tail.browser.ts";
const oldRoot=process.env.RA2_OLD_SOURCE_ROOT;if(!oldRoot)throw Error("Need exact previous source and identical authored fixture");
const build=async(root:string)=>{const r=await Bun.build({entrypoints:[root+entry],target:"browser",define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"', "__RA2_TAURI_BUILD__":"false"}});if(!r.success)throw Error(r.logs.map(l=>l.message).join("\n"));return r.outputs.find(o=>o.path.endsWith(".js"))!.text();};
const old=await build(oldRoot),next=await build(import.meta.dir+"/..");
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4438",external:string[]=[],pageErrors:string[]=[],consoleErrors:string[]=[];
const exact=(a:any,b:any)=>assert.equal(JSON.stringify(a),JSON.stringify(b),"Exact canonical replay rows differ");
const clean=(r:any)=>{assert.deepEqual(r.media,[]);assert.deepEqual(r.playback,[]);};
try{
 for(const creatorOld of [true,false]){
  const ctx=await browser.newContext({serviceWorkers:"block"});
  await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||!["/","/old.js","/new.js"].includes(u.pathname)){external.push(u.origin+u.pathname);return r.abort();}
    if(u.pathname==="/old.js"||u.pathname==="/new.js")return r.fulfill({contentType:"text/javascript",body:u.pathname==="/old.js"?old:next});
    return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="'+(u.searchParams.has("old")?"/old.js":"/new.js")+'"></script>'});});
  await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
  await ctx.addInitScript(()=>{const w=window as any;w.authoredPlaybackCalls=[];HTMLMediaElement.prototype.play=function(){w.authoredPlaybackCalls.push("HTMLMediaElement.play");return Promise.reject(Error("Media disabled"));};if(w.AudioBufferSourceNode)w.AudioBufferSourceNode.prototype.start=function(){w.authoredPlaybackCalls.push("AudioBufferSourceNode.start");throw Error("Audio disabled");};});
  const page=async<T>(useOld:boolean,fn:(p:any)=>Promise<T>)=>{const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));p.on("dialog",d=>{pageErrors.push("dialog "+d.type());void d.dismiss();});p.on("console",m=>{if(m.type()==="error"){consoleErrors.push(m.text());console.log("browser console error",m.text());}});try{await p.goto(origin+"/?"+new URLSearchParams(useOld?{old:"1"}:{new:"1"}));await p.waitForFunction(()=>typeof(window as any).createAdjacentTailMission==="function");return await fn(p);}finally{await p.close();}};
  const r:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createAdjacentTailMission()));console.log("CREATOR",JSON.stringify({creatorOld,r}));clean(r);assert.deepEqual(r.errors,[]);
  assert(r.witness.every((x:any)=>x.profile.id==="yr"&&x.profile.engine===4&&x.profile.activeEngine===4&&x.solo));
  assert.equal(r.final.tick,241);assert.equal(r.final.ended,true);assert.equal(r.score,"gui:gameresultvictory");exact(r.final.banks,[100,0]);
  exact(r.events.filter((e:any)=>e.kind==="factory").map((e:any)=>[e.name,e.price,e.paid,e.tick]),[["RANGER",100,true,74],["SCOUT",100,true,154]]);
  assert(r.saves.length>=2&&r.saves.some((s:any)=>s.row.tick===200)&&r.saves.some((s:any)=>s.row.tail.move.locomotorState.endPauseFrames===0));
  const t200=r.saves.find((s:any)=>s.row.tick===200);
  for(const s of r.saves){const a=s.row.tail;
   assert(s.originalTaskAndNode);exact(a.actorTile,[26,23]);assert.equal(a.holder,null);assert.equal(a.hostStatus,0);
   assert(a.task.lineAlias&&a.task.ignoredOwn&&!a.task.pathFinderIgnoredOwn);assert.equal(a.task.ignored,null);assert.equal(a.task.nodeInPath,-1);assert.equal(a.task.nodeIsWaypoint,false);exact(a.task.reservedIndices,[]);
   assert.equal(s.record.savedTask.type,creatorOld?"unclassified-move-subclass":"paid-infantry-stock-campaign-adjacent-released-tail-v1");
   if(!creatorOld){assert.equal(s.record.savedTask.releaseReceipt.blocker,5);assert.equal(s.record.savedTask.releaseReceipt.member,6);assert.equal(s.record.savedTask.releaseReceipt.factory,2);assert.equal(s.record.savedTask.ignoredBlockersAbsent,true);}
  }
  const open=(useOld:boolean,kind:string,id:string,marker?:any)=>page(useOld,p=>p.evaluate((v:any)=>(window as any).openAdjacentTailMission(v),{kind,id,marker}));
  for(const s of r.saves){
   for(const kind of ["load","direct-load","viewer","direct-viewer"]){
    const q:any=await open(creatorOld,kind,s.id);console.log("SAME",JSON.stringify({creatorOld,savedTick:s.row.tick,q}));clean(q);assert(q.admitted);
    if(creatorOld){assert(!q.finished);assert(q.errors.some((e:any)=>JSON.stringify(e).includes("post-clear paid infantry exit")));exact(q.failureFrontier,s.row);}
    else{assert(q.finished);assert.deepEqual(q.errors,[]);assert.equal(q.identity,r.identity);
      if(kind.includes("viewer")){exact(q.restored,r.init);exact(q.rows,r.rows.slice(0,s.row.tick));exact(q.final,s.row);}
      else{exact(q.restored,s.row);exact(q.rows,r.rows.slice(s.row.tick));exact(q.final,r.final);}
    }
   }
  }
  for(const kind of ["load","direct-load","viewer","direct-viewer"]){const q:any=await open(!creatorOld,kind,t200.id);console.log("CROSS",JSON.stringify({creatorOld,q}));clean(q);assert(!q.admitted&&q.witness.length===0);assert.notEqual(q.identity,r.identity);}
  for(const kind of ["viewer","direct-viewer"]){const q:any=await open(creatorOld,kind,r.terminalId);console.log("PURE",JSON.stringify({creatorOld,q}));clean(q);assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);exact(q.restored,r.init);exact(q.rows,r.rows);exact(q.final,r.final);}
  for(const targetOld of [!creatorOld,creatorOld]){const b:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createAdjacentTailBackground()));console.log("BACKGROUND",JSON.stringify({creatorOld,targetOld,b}));clean(b);exact(b.row,t200.row);
   const q:any=await open(targetOld,"background",b.id,b.marker);console.log(targetOld===creatorOld?"SAME_BACKGROUND":"CROSS_BACKGROUND",JSON.stringify({creatorOld,q}));clean(q);
   if(targetOld!==creatorOld){assert(!q.admitted&&q.witness.length===0);}
   else if(creatorOld){assert(q.admitted&&!q.finished);assert(q.errors.some((e:any)=>JSON.stringify(e).includes("post-clear paid infantry exit")));exact(q.failureFrontier,b.row);}
   else{assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);exact(q.restored,b.row);exact(q.rows,r.rows.slice(b.row.tick));exact(q.final,r.final);}
  }
  if(!creatorOld){assert.equal(r.forged.length,11);for(const f of r.forged)for(const kind of ["direct-load","direct-viewer"]){const q:any=await open(false,kind,f.id);console.log("FORGED",JSON.stringify({f,q}));clean(q);assert(q.admitted&&!q.finished);assert(q.errors.some((e:any)=>/paid infantry|adjacent tail/i.test(JSON.stringify(e))));exact(q.failureFrontier,t200.row);}}
  await ctx.close();
 }
 assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);assert.deepEqual(consoleErrors,[]);
 console.log("PASS exact old/new actual mounted stock paid adjacent infantry final-tail persistence, same original action, real Score, cold OPFS, cross/forged",browser.version());
}finally{await browser.close();}
