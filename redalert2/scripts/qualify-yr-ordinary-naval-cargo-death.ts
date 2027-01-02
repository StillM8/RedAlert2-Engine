import assert from "node:assert/strict";
import {chromium} from "playwright";
const entry="/scripts/fixtures/yr-ordinary-naval-cargo-death.browser.ts";
const oldRoot=process.env.RA2_OLD_SOURCE_ROOT;if(!oldRoot)throw Error("Need exact previous source and identical authored fixture");
const build=async(root:string)=>{const r=await Bun.build({entrypoints:[root+entry],target:"browser",define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"', "__RA2_TAURI_BUILD__":"false"}});if(!r.success)throw Error(r.logs.map(l=>l.message).join("\n"));return r.outputs.find(o=>o.path.endsWith(".js"))!.text();};
const old=await build(oldRoot),next=await build(import.meta.dir+"/..");
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4470",external:string[]=[],pageErrors:string[]=[],consoleErrors:string[]=[];
const exact=(a:any,b:any)=>assert.equal(JSON.stringify(a),JSON.stringify(b),"Exact canonical replay rows differ");
const clean=(r:any)=>{assert.deepEqual(r.media,[]);assert.deepEqual(r.playback,[]);};
const cases=process.env.RA2_NAVAL_CARGO_CASES?.split(",")??["coast","deep","land","unload","preplaced","armed","passenger-by-size","cargo-metadata"];
const counts={creators:0,same:0,cross:0,activeHeld:0,background:0,rows:0};
try{
 for(const probe of cases){
 for(const creatorOld of [true,false]){
  const ctx=await browser.newContext({serviceWorkers:"block"});
  await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||!["/","/old.js","/new.js"].includes(u.pathname)){external.push(u.origin+u.pathname);return r.abort();}
    if(u.pathname==="/old.js"||u.pathname==="/new.js")return r.fulfill({contentType:"text/javascript",body:u.pathname==="/old.js"?old:next});
    return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="'+(u.searchParams.has("old")?"/old.js":"/new.js")+'"></script>'});});
  await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
  await ctx.addInitScript(()=>{const w=window as any;w.authoredPlaybackCalls=[];HTMLMediaElement.prototype.play=function(){w.authoredPlaybackCalls.push("HTMLMediaElement.play");return Promise.reject(Error("Media disabled"));};if(w.AudioBufferSourceNode)w.AudioBufferSourceNode.prototype.start=function(){w.authoredPlaybackCalls.push("AudioBufferSourceNode.start");throw Error("Audio disabled");};});
  const page=async<T>(useOld:boolean,fn:(p:any)=>Promise<T>)=>{const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));p.on("dialog",d=>{pageErrors.push("dialog "+d.type());void d.dismiss();});p.on("console",m=>{if(m.type()==="error"){consoleErrors.push(m.text());console.log("browser console error",m.text());}});try{await p.goto(origin+"/?"+new URLSearchParams({case:probe,...(useOld?{old:"1"}:{new:"1"})}));await p.waitForFunction(()=>typeof(window as any).createNavalCargoMission==="function");return await fn(p);}finally{await p.close();}};
  const r:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createNavalCargoMission()));counts.creators++;console.log("CREATOR",JSON.stringify({probe,creatorOld,r}));clean(r);assert.deepEqual(r.errors,[]);
  assert(r.witness.every((x:any)=>x.profile.id==="yr"&&x.profile.engine===4&&x.profile.activeEngine===4&&x.profile.activeMod===undefined&&x.profile.extensionRuntime===undefined&&x.solo));
  assert(r.witness.every((x:any)=>x.waterTiles===60));
  assert.equal(r.final.tick,660);assert.equal(r.final.ended,false);
  const paid=r.events.find((e:any)=>e.kind==="FactoryProduceUnit"&&e.name==="FERRY");
  if(probe==="preplaced")assert.equal(paid,undefined);else {assert(paid&&paid.paid&&paid.price===150&&paid.hp===300);}
  const entry=r.events.find((e:any)=>e.kind==="EnterObject"&&e.name==="FERRY");assert(entry);
  const cargo=r.events.find((e:any)=>e.kind==="ObjectUnspawn"&&e.name==="MECHANIC");assert(cargo&&cargo.id===entry.source);
  const die=probe==="deep"||(!creatorOld&&["coast","preplaced","armed"].includes(probe));
  const death=r.events.find((e:any)=>e.kind==="ObjectDestroy"&&e.name==="FERRY");
  if(probe==="unload"){assert.equal(death,undefined);assert(r.events.some((e:any)=>e.kind==="LeaveTransport"&&e.name==="FERRY"));exact(r.final.losses,[0,0]);}
  else{assert(death?.source&&death.killerOwner==="Guard"&&death.hp===0);exact(r.final.losses,[die?1:0,1]);exact(r.final.kills,[die?1:0,1]);}
  const riderDeath=r.events.find((e:any)=>e.kind==="ObjectDestroy"&&e.id===cargo.id);
  if(die){assert(riderDeath&&riderDeath.tick===death.tick&&riderDeath.source===death.source&&riderDeath.killerOwner===death.killerOwner);assert(!r.final.lead.some((o:any)=>o.id===cargo.id));assert(!r.events.some((e:any)=>e.kind==="ObjectSpawn"&&e.id===cargo.id&&e.tick>=cargo.tick));}
  else assert(r.final.lead.some((o:any)=>o.id===cargo.id&&o.hp===50&&o.spawned&&o.owned));
  const open=(useOld:boolean,kind:string,id:string,marker?:any)=>page(useOld,p=>p.evaluate((v:any)=>(window as any).openNavalCargoMission(v),{kind,id,marker}));
  const same=(q:any,row:any,rows:any[])=>{clean(q);assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);assert.equal(q.identity,r.identity);exact(q.restored,row);exact(q.rows,rows);exact(q.final,r.final);counts.same++;counts.rows+=q.rows.length;};
  const cross=async(kind:string,id:string,marker?:any)=>{const q:any=await open(!creatorOld,kind,id,marker);console.log("CROSS",JSON.stringify({probe,creatorOld,q}));clean(q);assert(!q.admitted);assert.equal(q.witness.length,0);assert.notEqual(q.identity,r.identity);counts.cross++;};
  for(const save of r.saves){
   for(const kind of ["load","direct-load"]){
    const q:any=await open(creatorOld,kind,save.id);console.log("SAME_SAVE",JSON.stringify({probe,creatorOld,at:save.row.tick,q}));clean(q);
    if(save.row.tick===420&&probe!=="unload"){
     assert(!q.finished);assert(q.errors.some((e:any)=>/Cannot restore unit order task unclassified-plain-move/.test(JSON.stringify(e))));counts.activeHeld++;
    } else same(q,save.row,r.rows.slice(save.row.tick));
    await cross(kind,save.id);
   }
  }
  for(const kind of ["viewer","direct-viewer"]){const q:any=await open(creatorOld,kind,r.terminalId);console.log("SAME_TAPE",JSON.stringify({probe,creatorOld,q}));same(q,r.init,r.rows);await cross(kind,r.terminalId);}
  for(const targetOld of [!creatorOld,creatorOld]){
   const b:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createNavalCargoBackground()));console.log("BACKGROUND",JSON.stringify({probe,creatorOld,targetOld,b}));clean(b);counts.background++;
   const q:any=await open(targetOld,"background",b.id,b.marker);console.log(targetOld===creatorOld?"BG_SAME":"CROSS",JSON.stringify({probe,creatorOld,q}));clean(q);
   if(targetOld!==creatorOld){assert(!q.admitted);assert.equal(q.witness.length,0);counts.cross++;}
   else{assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);exact(q.restored,b.row);exact(q.final.losses,r.final.losses);exact(q.final.kills,r.final.kills);counts.same++;counts.rows+=q.rows.length;}
  }
  await ctx.close();
 }
 }
 assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);assert.deepEqual(consoleErrors,[]);
 console.log("PASS actual mounted stock YR ordinary naval own-cell cargo, paid routes, persisted cold and mixed identity",browser.version(),JSON.stringify(counts));
}finally{await browser.close();}
