import assert from "node:assert/strict";
import {chromium} from "playwright";
const entry="/scripts/fixtures/yr-ordinary-paid-aircraft-repair.browser.ts",oldRoot=process.env.RA2_OLD_SOURCE_ROOT;
if(!oldRoot)throw Error("Need independent previous exact source and identical original authored browser fixture");
const build=async(root:string)=>{const r=await Bun.build({entrypoints:[root+entry],target:"browser",define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"', "__RA2_TAURI_BUILD__":"false"}});if(!r.success)throw Error(r.logs.map(l=>l.message).join("\n"));return r.outputs.find(o=>o.path.endsWith(".js"))!.text();};
const old=await build(oldRoot),next=await build(import.meta.dir+"/..");
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4465",external:string[]=[],pageErrors:string[]=[],consoleErrors:string[]=[];
const exact=(a:any,b:any)=>assert.equal(JSON.stringify(a),JSON.stringify(b),"Exact canonical aircraft repair replay rows differ");
const clean=(r:any)=>{assert.deepEqual(r.media,[]);assert.deepEqual(r.playback,[]);};
const cases=process.env.RA2_AIRCRAFT_REPAIR_CASES?.split(",")??["rounding","minimum","underfunded","tail","discount","exact"];
const counts={creators:0,same:0,cross:0,held:0,forged:0,background:0,rows:0};
try{
 for(const probe of cases)for(const creatorOld of [true,false]){
  const ctx=await browser.newContext({serviceWorkers:"block"});
  await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||!["/","/old.js","/new.js"].includes(u.pathname)){external.push(u.origin+u.pathname);return r.abort();}
    if(u.pathname==="/old.js"||u.pathname==="/new.js")return r.fulfill({contentType:"text/javascript",body:u.pathname==="/old.js"?old:next});
    return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="'+(u.searchParams.has("old")?"/old.js":"/new.js")+'"></script>'});});
  await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
  await ctx.addInitScript(()=>{const w=window as any;w.authoredPlaybackCalls=[];HTMLMediaElement.prototype.play=function(){w.authoredPlaybackCalls.push("HTMLMediaElement.play");return Promise.reject(Error("Media disabled"));};if(w.AudioBufferSourceNode)w.AudioBufferSourceNode.prototype.start=function(){w.authoredPlaybackCalls.push("AudioBufferSourceNode.start");throw Error("Audio disabled");};});
  const page=async<T>(useOld:boolean,fn:(p:any)=>Promise<T>)=>{const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));p.on("dialog",d=>{pageErrors.push("dialog "+d.type());void d.dismiss();});p.on("console",m=>{if(m.type()==="error"){consoleErrors.push(m.text());console.log("browser console error",m.text());}});try{await p.goto(origin+"/?"+new URLSearchParams({case:probe,...(useOld?{old:"1"}:{new:"1"})}));await p.waitForFunction(()=>typeof(window as any).createAircraftRepair==="function");return await fn(p);}finally{await p.close();}};
  const r:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createAircraftRepair()));counts.creators++;console.log("CREATOR",JSON.stringify({probe,creatorOld,r}));clean(r);assert.deepEqual(r.errors,[]);
  assert(r.witness.every((x:any)=>x.profile.id==="yr"&&x.profile.engine===4&&x.profile.activeEngine===4&&x.solo&&!x.campaign));
  const birth=r.events.births[0],damage=r.events.damages[0],a=r.docked.actor;
  const cfg=({rounding:[700,300,50,3,2,5,2,266,280],minimum:[80,300,50,15,1,5,1,916,910],underfunded:[999,300,50,1,1,0,0,0,1],tail:[700,300,2,2,2,2,2,298,298],discount:[350,300,50,3,1,3,1,633,633],exact:[400,100,50,5,5,5,5,550,550]} as Record<string,number[]>)[probe];
  assert(cfg);const [paid,maxHp,damageHp,oldStep,oldFee,newStep,newFee,oldBank,newBank]=cfg;
  exact([birth.paid,birth.spawned,birth.value,a.id,a.dock,a.idle,a.reserved,damage.amount,a.ammo],[true,true,paid,a.id,r.docked.host.id,true,null,damageHp,3]);
  assert.equal(birth.id,a.id);assert.equal(damage.target,a.id);assert.equal(a.price,birth.value);
  assert.equal(birth.queue.items[0].creditsSpent,paid);assert.equal(birth.queue.status,3);
  assert.equal(!!a.origin,!creatorOld&&probe!=="discount");
  assert.equal(r.final.credits,creatorOld?oldBank:newBank);
  if(probe==="underfunded")assert.equal(r.final.actor.hp,creatorOld?251:250);
  else assert.equal(r.final.actor.hp,maxHp);
  const first=r.rows.find((b:any,i:number)=>i>0&&r.rows[i-1].actor?.dock&&b.actor.hp>r.rows[i-1].actor.hp);
  if(probe==="underfunded"&&!creatorOld)assert.equal(first,undefined);
  else{assert(first);const prev=r.rows[first.tick-2];exact([first.actor.hp-prev.actor.hp,prev.credits-first.credits],creatorOld?[oldStep,oldFee]:[newStep,newFee]);}
  const open=(useOld:boolean,kind:string,id:string,marker?:any)=>page(useOld,p=>p.evaluate((v:any)=>(window as any).openAircraftRepair(v),{kind,id,marker}));
  const checkSame=(q:any,row:any,rows:any[])=>{clean(q);assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);assert.equal(q.identity,r.identity);exact(q.restored,row);exact(q.rows,rows);exact(q.final,r.final);counts.same++;counts.rows+=q.rows.length;};
  const checkFlight=(q:any)=>{clean(q);assert(!q.finished);assert(q.errors.some((e:any)=>/unclassified|ordinary paid aircraft/.test(JSON.stringify(e))));if(!creatorOld&&probe!=="discount")exact(q.final,r.flight.row);counts.held++;};
  const cross=async(kind:string,id:string,marker?:any)=>{const q:any=await open(!creatorOld,kind,id,marker);console.log("CROSS",JSON.stringify({probe,creatorOld,q}));clean(q);assert(!q.admitted);assert.equal(q.witness.length,0);assert.notEqual(q.identity,r.identity);counts.cross++;};
  for(const kind of ["load","direct-load"]){
   const q:any=await open(creatorOld,kind,r.active.id);console.log("SAME",JSON.stringify({probe,creatorOld,q}));
   checkSame(q,r.active.row,r.rows.slice(r.active.row.tick));
   await cross(kind,r.active.id);
  }
  for(const kind of ["load","direct-load"]){const q:any=await open(creatorOld,kind,r.flight.id);console.log("FLIGHT_HELD",JSON.stringify({probe,creatorOld,q}));checkFlight(q);await cross(kind,r.flight.id);}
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
   const b:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createAircraftRepairBackground()));console.log("BACKGROUND",JSON.stringify({probe,creatorOld,targetOld,b}));clean(b);counts.background++;
   const q:any=await open(targetOld,"background",b.id,b.marker);console.log(targetOld===creatorOld?"BG_SAME":"CROSS",JSON.stringify({probe,creatorOld,q}));
   clean(q);
   if(targetOld!==creatorOld){assert(!q.admitted);assert.equal(q.witness.length,0);counts.cross++;}
   else{assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);exact(q.restored,b.row);exact([q.final.actor.hp,q.final.credits],[r.final.actor.hp,r.final.credits]);counts.same++;counts.rows+=q.rows.length;}
  }
  if(!creatorOld)for(const f of r.forged){
   for(const kind of ["direct-load","direct-viewer"]){
    const q:any=await open(creatorOld,kind,f.id);console.log("FORGED",JSON.stringify({probe,creatorOld,f,q}));clean(q);assert(!q.finished);assert(q.errors.some((e:any)=>/ordinary paid aircraft/.test(JSON.stringify(e))));exact(q.final,r.active.row);counts.forged++;
   }
  }
  await ctx.close();
 }
 assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);assert.deepEqual(consoleErrors,[]);
 console.log("PASS actual mounted stock YR paid full-magazine aircraft service whole pulse and strict OPFS/cross/forged gates",browser.version(),JSON.stringify(counts));
}finally{await browser.close();}
