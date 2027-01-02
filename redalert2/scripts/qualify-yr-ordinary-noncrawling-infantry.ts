import assert from "node:assert/strict";
import {chromium} from "playwright";
const entry="/scripts/fixtures/yr-ordinary-noncrawling-infantry.browser.ts",oldRoot=process.env.RA2_OLD_SOURCE_ROOT;
if(!oldRoot)throw Error("Need independent previous exact source and identical original authored browser fixture");
const build=async(root:string)=>{const r=await Bun.build({entrypoints:[root+entry],target:"browser",define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"', "__RA2_TAURI_BUILD__":"false"}});if(!r.success)throw Error(r.logs.map(l=>l.message).join("\n"));return r.outputs.find(o=>o.path.endsWith(".js"))!.text();};
const old=await build(oldRoot),next=await build(import.meta.dir+"/..");
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4451",external:string[]=[],pageErrors:string[]=[],consoleErrors:string[]=[];
const exact=(a:any,b:any)=>assert.equal(JSON.stringify(a),JSON.stringify(b),"Exact canonical noncrawling replay rows differ");
const clean=(r:any)=>{assert.deepEqual(r.media,[]);assert.deepEqual(r.playback,[]);};
const cases=process.env.RA2_NONCRAWL_CASES?.split(",")??["noncrawl","crawl","default","numeric","alias"];
const counts={creators:0,same:0,cross:0,held:0,knownActiveMismatch:0,forged:0,background:0,exactRows:0,bgRows:0};
try{
 for(const probe of cases)for(const creatorOld of [true,false]){
  const ctx=await browser.newContext({serviceWorkers:"block"});
  await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||!["/","/old.js","/new.js"].includes(u.pathname)){external.push(u.origin+u.pathname);return r.abort();}
    if(u.pathname==="/old.js"||u.pathname==="/new.js")return r.fulfill({contentType:"text/javascript",body:u.pathname==="/old.js"?old:next});
    return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="'+(u.searchParams.has("old")?"/old.js":"/new.js")+'"></script>'});});
  await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
  await ctx.addInitScript(()=>{const w=window as any;w.authoredPlaybackCalls=[];HTMLMediaElement.prototype.play=function(){w.authoredPlaybackCalls.push("HTMLMediaElement.play");return Promise.reject(Error("Media disabled"));};if(w.AudioBufferSourceNode)w.AudioBufferSourceNode.prototype.start=function(){w.authoredPlaybackCalls.push("AudioBufferSourceNode.start");throw Error("Audio disabled");};});
  const page=async<T>(useOld:boolean,fn:(p:any)=>Promise<T>)=>{const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));p.on("dialog",d=>{pageErrors.push("dialog "+d.type());void d.dismiss();});p.on("console",m=>{if(m.type()==="error"){consoleErrors.push(m.text());console.log("browser console error",m.text());}});try{await p.goto(origin+"/?"+new URLSearchParams({case:probe,...(useOld?{old:"1"}:{new:"1"})}));await p.waitForFunction(()=>typeof(window as any).createNoncrawl==="function");return await fn(p);}finally{await p.close();}};
  const r:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createNoncrawl()));counts.creators++;console.log("CREATOR",JSON.stringify({probe,creatorOld,r}));clean(r);assert.deepEqual(r.errors,[]);
  assert(r.witness.every((x:any)=>x.profile.id==="yr"&&x.profile.engine===4&&x.profile.activeEngine===4&&x.solo&&!x.campaign));
  const birth=r.events.births[0],a=r.prepared.bought,damage=r.events.hits;
  exact([birth.paid,birth.price,birth.id,a.targetId,a.wallet[0],a.hp],[true,200,a.targetId,a.targetId,800,100]);
  assert.equal(damage.length,2);assert(r.events.attacks.every((x:any)=>x.ordinary&&x.unmodified&&!x.incidental));
  const corrected=!creatorOld&&probe==="noncrawl",crawling=probe==="crawl"||probe==="default";
  exact(damage.map((x:any)=>x.appliedDamage),[16,corrected?16:8]);
  assert.equal(r.prepared.moving.move.velocity.x,corrected?15:crawling?7:30);
  const open=(useOld:boolean,kind:string,id:string,marker?:any)=>page(useOld,p=>p.evaluate((v:any)=>(window as any).openNoncrawl(v),{kind,id,marker}));
  const checkSame=(q:any,row:any,rows:any[])=>{clean(q);assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);assert.equal(q.identity,r.identity);exact(q.restored,row);exact(q.rows,rows);exact(q.final,r.final);counts.same++;counts.exactRows+=q.rows.length;};
  const cross=async(kind:string,id:string,marker?:any)=>{const q:any=await open(!creatorOld,kind,id,marker);console.log("CROSS",JSON.stringify({probe,creatorOld,q}));clean(q);assert(!q.admitted);assert.equal(q.witness.length,0);assert.notEqual(q.identity,r.identity);counts.cross++;};
  for(const kind of ["load","direct-load"]){
   const q:any=await open(creatorOld,kind,r.active.id),knownActiveMismatch=r.active.row.suppressed;
   console.log(knownActiveMismatch?"KNOWN_ACTIVE_MISMATCH":q.finished?"SAME":"HELD",JSON.stringify({probe,creatorOld,q}));
   if(knownActiveMismatch){
    // Existing historical save codec captures derived Prone and restores it
    // as persistent stance. Report RED, not a qualified continuation. Do not
    // weaken expected exact same-record equality for any non-affected route.
    clean(q);assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);exact(q.restored,r.active.row);
    const reference=r.rows.slice(r.active.row.tick),first=reference.findIndex((row:any,i:number)=>JSON.stringify(row)!==JSON.stringify(q.rows[i]));
    assert(first>=0);assert(!reference[first].suppressed&&!reference[first].prone&&q.rows[first].prone&&!q.rows[first].suppressed);
    assert(!r.final.prone&&q.final.prone);counts.knownActiveMismatch++;
   }else if(q.finished)checkSame(q,r.active.row,r.rows.slice(r.active.row.tick));else{clean(q);assert(q.admitted&&!q.finished);assert(q.errors.length);exact(q.final,r.active.row);counts.held++;}
   await cross(kind,r.active.id);
  }
  for(const kind of ["load","direct-load"]){
   const q:any=await open(creatorOld,kind,r.settled.id);console.log("SAME",JSON.stringify({probe,creatorOld,q}));checkSame(q,r.settled.row,r.rows.slice(r.settled.row.tick));await cross(kind,r.settled.id);
  }
  for(const kind of ["viewer","direct-viewer"]){
   const q:any=await open(creatorOld,kind,r.tape);console.log("SAME",JSON.stringify({probe,creatorOld,q}));checkSame(q,r.init,r.rows);await cross(kind,r.tape);
  }
  for(const targetOld of [!creatorOld,creatorOld]){
   const b:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createNoncrawlBackground()));console.log("BACKGROUND",JSON.stringify({probe,creatorOld,targetOld,b}));clean(b);assert.deepEqual(b.errors,[]);counts.background++;
   const q:any=await open(targetOld,"background",b.id,b.marker);console.log(targetOld===creatorOld?"BG_SAME":"CROSS",JSON.stringify({probe,creatorOld,q}));clean(q);
   if(targetOld!==creatorOld){assert(!q.admitted);assert.equal(q.witness.length,0);counts.cross++;}
   else{assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);exact(q.restored,b.row);exact([q.final.hp,q.final.wallet[0],q.final.cell],[r.final.hp,r.final.wallet[0],r.final.cell]);counts.same++;counts.bgRows+=q.rows.length;}
  }
  if(!creatorOld)for(const f of r.forged){for(const kind of ["direct-load","direct-viewer"]){
   const q:any=await open(creatorOld,kind,f.id);console.log("FORGED",JSON.stringify({probe,creatorOld,f,q}));clean(q);assert(!q.finished);assert(q.errors.length);exact(q.final,r.settled.row);counts.forged++;
  }}
  await ctx.close();
 }
 assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);assert.deepEqual(consoleErrors,[]);
 console.log("PASS actual mounted stock YR ordinary noncrawling infantry reaction and qualified OPFS/cross/forged gates; separately observed preexisting active prone-sticky RED",browser.version(),JSON.stringify(counts));
}finally{await browser.close();}
