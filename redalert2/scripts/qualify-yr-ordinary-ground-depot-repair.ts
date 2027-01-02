import assert from "node:assert/strict";
import {chromium} from "playwright";
const entry="/scripts/fixtures/yr-ordinary-ground-depot-repair.browser.ts",oldRoot=process.env.RA2_OLD_SOURCE_ROOT;
if(!oldRoot)throw Error("Need independent previous exact source and identical original authored browser fixture");
const build=async(root:string)=>{const r=await Bun.build({entrypoints:[root+entry],target:"browser",define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"', "__RA2_TAURI_BUILD__":"false"}});if(!r.success)throw Error(r.logs.map(l=>l.message).join("\n"));return r.outputs.find(o=>o.path.endsWith(".js"))!.text();};
const old=await build(oldRoot),next=await build(import.meta.dir+"/..");
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4451",external:string[]=[],pageErrors:string[]=[],consoleErrors:string[]=[];
const exact=(a:any,b:any)=>assert.equal(JSON.stringify(a),JSON.stringify(b),"Exact canonical ground depot replay rows differ");
const clean=(r:any)=>{assert.deepEqual(r.media,[]);assert.deepEqual(r.playback,[]);};
const cases=process.env.RA2_GROUND_DEPOT_CASES?.split(",")??["default-funded-tank","default-underfunded-tank","default-native-rate-funded-tank","default-income-tank","funded-different-fee","default-discount-tank","near-full"];
const counts={creators:0,same:0,cross:0,held:0,forged:0,background:0,rows:0};
try{
 for(const probe of cases)for(const creatorOld of [true,false]){
  const ctx=await browser.newContext({serviceWorkers:"block"});
  await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||!["/","/old.js","/new.js"].includes(u.pathname)){external.push(u.origin+u.pathname);return r.abort();}
    if(u.pathname==="/old.js"||u.pathname==="/new.js")return r.fulfill({contentType:"text/javascript",body:u.pathname==="/old.js"?old:next});
    return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="'+(u.searchParams.has("old")?"/old.js":"/new.js")+'"></script>'});});
  await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
  await ctx.addInitScript(()=>{const w=window as any;w.authoredPlaybackCalls=[];HTMLMediaElement.prototype.play=function(){w.authoredPlaybackCalls.push("HTMLMediaElement.play");return Promise.reject(Error("Media disabled"));};if(w.AudioBufferSourceNode)w.AudioBufferSourceNode.prototype.start=function(){w.authoredPlaybackCalls.push("AudioBufferSourceNode.start");throw Error("Audio disabled");};});
  const page=async<T>(useOld:boolean,fn:(p:any)=>Promise<T>)=>{const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));p.on("dialog",d=>{pageErrors.push("dialog "+d.type());void d.dismiss();});p.on("console",m=>{if(m.type()==="error"){consoleErrors.push(m.text());console.log("browser console error",m.text());}});try{await p.goto(origin+"/?"+new URLSearchParams({case:probe,...(useOld?{old:"1"}:{new:"1"})}));await p.waitForFunction(()=>typeof(window as any).createGroundDepot==="function");return await fn(p);}finally{await p.close();}};
  const r:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createGroundDepot()));counts.creators++;console.log("CREATOR",JSON.stringify({probe,creatorOld,r}));clean(r);assert.deepEqual(r.errors,[]);
  assert(r.witness.every((x:any)=>x.profile.id==="yr"&&x.profile.engine===4&&x.profile.activeEngine===4&&x.solo&&!x.campaign));
  const birth=r.events.births[0],damage=r.events.damages[0],a=r.docked.actor;
  exact([birth.paid,birth.spawned,birth.value,a.id,a.dock,a.idle,a.reserved,damage.amount],[true,true,probe==="funded-different-fee"?1500:probe==="near-full"?300:probe==="default-discount-tank"?350:700,a.id,r.docked.host.id,true,null,probe==="near-full"?6:100]);
  assert.equal(birth.id,a.id);assert.equal(damage.target,a.id);assert.equal(r.docked.actor.price,birth.value);
  const held=!creatorOld&&["default-underfunded-tank","default-native-rate-funded-tank","default-income-tank","near-full"].includes(probe);
  // Actual current whole pulses and unchanged held profiles are asserted,
  // not native absolute tick equivalence.
  const first=r.rows.find((b:any,i:number)=>i>0&&r.rows[i-1].actor?.dock&&b.actor.hp>r.rows[i-1].actor.hp);
  if(probe==="default-underfunded-tank"){
   if(creatorOld)assert.equal(r.final.actor.hp,201);else{assert.equal(r.final.actor.hp,200);assert.equal(r.final.credits,1);assert.equal(first,undefined);}
  }else{
   assert(first);const p=r.rows[first.tick-2];const amount=creatorOld?(probe==="funded-different-fee"?9:probe==="near-full"?6:probe==="default-income-tank"?1:3):(probe==="funded-different-fee"?10:probe==="default-discount-tank"?3:probe==="near-full"?6:5);
   const fee=creatorOld?(probe==="funded-different-fee"?15:probe==="default-discount-tank"||probe==="default-income-tank"?1:2):(probe==="funded-different-fee"?16:probe==="default-discount-tank"?1:2);
   exact([first.actor.hp-p.actor.hp,p.credits-first.credits],[amount,fee]);
  }
  const open=(useOld:boolean,kind:string,id:string,marker?:any)=>page(useOld,p=>p.evaluate((v:any)=>(window as any).openGroundDepot(v),{kind,id,marker}));
  const checkSame=(q:any,row:any,rows:any[])=>{clean(q);assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);assert.equal(q.identity,r.identity);exact(q.restored,row);exact(q.rows,rows);exact(q.final,r.final);counts.same++;counts.rows+=q.rows.length;};
  const checkHeld=(q:any,row:any)=>{clean(q);assert(q.admitted&&!q.finished);assert(q.errors.some((e:any)=>/unqualified ordinary paid depot/.test(JSON.stringify(e))));exact(q.final,row);counts.held++;};
  const cross=async(kind:string,id:string,marker?:any)=>{const q:any=await open(!creatorOld,kind,id,marker);console.log("CROSS",JSON.stringify({probe,creatorOld,q}));clean(q);assert(!q.admitted);assert.equal(q.witness.length,0);assert.notEqual(q.identity,r.identity);counts.cross++;};
  for(const kind of ["load","direct-load"]){
   const q:any=await open(creatorOld,kind,r.active.id);console.log(held?"HELD":"SAME",JSON.stringify({probe,creatorOld,q}));
   if(held)checkHeld(q,r.active.row);else checkSame(q,r.active.row,r.rows.slice(r.active.row.tick));
   await cross(kind,r.active.id);
  }
  for(const kind of ["viewer","direct-viewer"]){
   const q:any=await open(creatorOld,kind,r.tape);console.log("SAME",JSON.stringify({probe,creatorOld,q}));checkSame(q,r.init,r.rows);await cross(kind,r.tape);
  }
  if(r.settled){
   const q:any=await open(creatorOld,"load",r.settled.id);console.log("SAME",JSON.stringify({probe,creatorOld,q}));checkSame(q,r.settled.row,[]);await cross("load",r.settled.id);
  }
  // New independent creator's actual background save follows the same
  // authored normal route. Seed belongs to that creator; compare its own
  // cold restored row, HP, bank and lease, not unrelated RNG seeds.
  for(const targetOld of [!creatorOld,creatorOld]){
   const b:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createGroundDepotBackground()));console.log("BACKGROUND",JSON.stringify({probe,creatorOld,targetOld,b}));clean(b);counts.background++;
   const q:any=await open(targetOld,"background",b.id,b.marker);console.log(targetOld===creatorOld?(held?"HELD":"BG_SAME"):"CROSS",JSON.stringify({probe,creatorOld,q}));
   clean(q);
   if(targetOld!==creatorOld){assert(!q.admitted);assert.equal(q.witness.length,0);counts.cross++;}
   else if(held)checkHeld(q,b.row);
   else{assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);exact(q.restored,b.row);exact([q.final.actor.hp,q.final.credits],[r.final.actor.hp,r.final.credits]);counts.same++;counts.rows+=q.rows.length;}
  }
  if(!creatorOld)for(const f of r.forged){
   for(const kind of ["direct-load","direct-viewer"]){
    const q:any=await open(creatorOld,kind,f.id);console.log("FORGED",JSON.stringify({probe,creatorOld,f,q}));clean(q);assert(!q.finished);assert(q.errors.some((e:any)=>/ordinary paid depot/.test(JSON.stringify(e))));exact(q.final,r.active.row);counts.forged++;
   }
  }
  await ctx.close();
 }
 assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);assert.deepEqual(consoleErrors,[]);
 console.log("PASS actual mounted stock YR ordinary ground service-depot whole pulse and strict OPFS/cross/forged gates",browser.version(),JSON.stringify(counts));
}finally{await browser.close();}
