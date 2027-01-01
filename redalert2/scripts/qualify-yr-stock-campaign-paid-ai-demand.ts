import assert from "node:assert/strict";
import {chromium} from "playwright";
const entry="/scripts/fixtures/yr-stock-campaign-paid-ai-demand.browser.ts";
const group=process.env.RA2_PAID_DEMAND_PROBE_GROUP??"wildcard";
const kind=process.env.RA2_PAID_DEMAND_PROBE_KIND??"infantry";
if(!["infantry","vehicle","pair","mixed"].includes(kind))throw Error("Unknown authored paid demand member kind");
const vehicle=kind==="vehicle",pair=kind==="pair",mixed=kind==="mixed",settleTick=mixed?230:pair?260:vehicle?240:130,expectedEnd=mixed?198:pair?232:vehicle?196:123,expectedBank=mixed||pair?0:100,initialBank=mixed?300:200,rawBank=mixed?3:2;
if(!["wildcard","default"].includes(group))throw Error("Unknown authored paid-demand qualification group");
const oldRoot=process.env.RA2_OLD_SOURCE_ROOT;if(!oldRoot)throw Error("Need exact frozen previous source with identical authored fixture");
const build=async(root:string)=>{const r=await Bun.build({entrypoints:[root+entry],target:"browser",define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"',"__RA2_TAURI_BUILD__":"false"}});if(!r.success)throw Error(r.logs.map(l=>l.message).join("\n"));return r.outputs.find(o=>o.path.endsWith(".js"))!.text();};
const old=await build(oldRoot),newCode=await build(import.meta.dir+"/..");
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4436",external:string[]=[],pageErrors:string[]=[],consoleErrors:string[]=[];
const assertRows=(x:any[],y:any[])=>{
 assert.equal(x.length,y.length);
 assert.deepEqual(x.map(Object.keys),y.map(Object.keys));
 const a=JSON.stringify(x),b=JSON.stringify(y);
 assert.equal(a.length,b.length);assert.equal(a===b,true,"Exact canonical replay rows differ");
};
try{
 for(const creatorOld of [true,false]){
  const ctx=await browser.newContext({serviceWorkers:"block"});
  await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||!["/","/old.js","/new.js"].includes(u.pathname)){external.push(u.origin+u.pathname);return r.abort();}
   if(u.pathname==="/old.js"||u.pathname==="/new.js")return r.fulfill({contentType:"text/javascript",body:u.pathname==="/old.js"?old:newCode});
   return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="'+(u.searchParams.has("old")?"/old.js":"/new.js")+'"></script>'});});
  await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
  await ctx.addInitScript(()=>{const w=window as any;w.authoredPlaybackCalls=[];HTMLMediaElement.prototype.play=function(){w.authoredPlaybackCalls.push("HTMLMediaElement.play");return Promise.reject(Error("Media disabled"));};if(w.AudioBufferSourceNode)w.AudioBufferSourceNode.prototype.start=function(){w.authoredPlaybackCalls.push("AudioBufferSourceNode.start");throw Error("Audio disabled");};});
  const page=async<T>(useOld:boolean,fn:(p:any)=>Promise<T>)=>{const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));p.on("dialog",d=>{pageErrors.push("dialog "+d.type());void d.dismiss();});p.on("console",m=>{if(m.type()==="error"){consoleErrors.push(m.text());console.log("browser console error",m.text());}});try{const params=new URLSearchParams({group,kind});if(useOld)params.set("old","1");await p.goto(origin+"/?"+params);await p.waitForFunction(()=>typeof(window as any).createPaidMission==="function");return await fn(p);}finally{await p.close();}};
  const r:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createPaidMission("normal")));
  console.log("CREATOR",JSON.stringify({creatorOld,result:r}));
  assert.deepEqual(r.init.banks,[10,initialBank]);assert.deepEqual(r.init.raw,[10,rawBank]);assert.deepEqual(r.initialSave.worldBanks?.map((a:any)=>a[1]),[10,initialBank,0]);
  assert.equal(r.initialSave.finishedTick,0);assert.equal(r.final.ended,!creatorOld);
  assert.equal(r.final.tick,creatorOld?320:expectedEnd);assert.deepEqual(r.final.banks,[10,creatorOld?initialBank:expectedBank]);assert.equal(r.final.flags[0],!creatorOld);
  assert.equal(r.score,creatorOld?null:"gui:gameresultvictory");
  assert.deepEqual(r.events,creatorOld?[]:mixed?[{tick:63,target:"RANGER",owner:"Guard",id:8,paid:true,price:100,hp:100},{tick:64,target:"SCOUT",owner:"Guard",id:9,paid:true,price:200,hp:200}]:
   [{tick:63,target:vehicle?"SCOUT":"RANGER",owner:"Guard",id:7,paid:true,price:100,hp:vehicle?200:100},...(pair?[{tick:143,target:"RANGER",owner:"Guard",id:8,paid:true,price:100,hp:100}]:[])]);
  assert.deepEqual(r.errors,[]);assert.deepEqual(r.media,[]);assert.deepEqual(r.playback,[]);
  assert.equal(r.active.unchanged,true);
  if(creatorOld){assert.equal(r.active.error,null);assert(r.active.marker);assert.equal(r.active.after-r.active.before,2);}
  else {assert.match(r.active.error,/active stock campaign paid AI team demand/i);assert.equal(r.active.marker,null);assert.equal(r.active.after,r.active.before);assert(r.forged);}
  if(pair){
   if(creatorOld)assert.deepEqual(r.pairHolds,[]);
   else{
    assert.deepEqual(r.pairHolds.map((h:any)=>h.tick),[85,100,160,195]);
    for(const h of r.pairHolds){assert.match(h.error,/active stock campaign paid AI team demand/i);assert.equal(h.before,h.after);assert.equal(h.marker,null);assert.equal(h.unchanged,true);}
    const first=r.rows[83],second=r.rows[143],script=r.rows[189];
    assert.deepEqual(first.team.pendingPaidAiDemand.pair,{required:2,first:7,factory:2,rally:[25,22],secondExit:null,secondNode:null});
    assert.deepEqual(second.team.pendingPaidAiDemand.pair,{required:2,first:7,factory:2,rally:[25,22],secondExit:[26,23],secondNode:[26,23]});
    assert.deepEqual(script.team.scripts[0].members,[7,8]);
    assert.deepEqual(r.final.people.map((x:any)=>[x.id,x.tile,x.hp,x.purchase]),[[7,[24,24],100,100],[8,[24,24],100,100]]);
   }
  }
  if(mixed){
   if(creatorOld)assert.deepEqual(r.mixedHolds,[]);
   else{
    assert.deepEqual(r.mixedHolds.map((h:any)=>h.tick),[65,85,100,130]);
    for(const h of r.mixedHolds){assert.match(h.error,/active stock campaign paid AI team demand/i);assert.equal(h.before,h.after);assert.equal(h.marker,null);assert.equal(h.unchanged,true);}
    const latch=r.rows[8],both=r.rows[64],first=r.rows[83],script=r.rows[121];
    assert.deepEqual(latch.team.pendingPaidAiDemand.slots.map((x:any)=>[x.type,x.phase,x.factory,x.price,x.addWire]),[["SCOUT","paid",4,200,[3,0,1,0,0,0,7,1,0]],["RANGER","paid",2,100,[2,0,1,0,0,0,3,1,0]]]);
    assert.deepEqual(both.mixed.factories.map((f:any)=>f.member),[8,9]);
    assert.deepEqual(first.mixed.recruited,[8]);
    assert.deepEqual(first.people.map((x:any)=>[x.id,x.idle,x.assigned]),[[8,true,"DEMANDTEAM"],[9,false,"DEMANDTEAM"]]);
    assert.deepEqual(script.team.scripts[0].members,[8,9]);
    assert.deepEqual(r.final.people.map((x:any)=>[x.id,x.name,x.tile,x.hp,x.purchase,x.idle]),[[8,"RANGER",[24,24],100,100,true],[9,"SCOUT",[25,24],200,200,true]]);
   }
  }
  assert.equal(r.complete.identity,r.identity);assert.equal(r.complete.finishedTick,r.final.tick);assert.equal(r.complete.records.length,1);assert.equal(r.complete.records[0][2],16);
  assert(r.witness.every((x:any)=>x.profile.id==="yr"&&x.profile.engine===4&&x.profile.activeEngine===4&&x.preInit.bank===initialBank&&x.preInit.raw===rawBank&&x.postInit.bank===initialBank));
  if(vehicle||mixed)assert(r.witness.every((x:any)=>x.priority.iq===0&&JSON.stringify(x.priority.harvesters)===JSON.stringify(["MINERPROOF"])&&JSON.stringify(x.priority.refineries)===JSON.stringify(["SLAVEPOST"])));
  const cases=[["load",r.initialId],["direct-load",r.initialId],["background",null],["viewer",r.terminalId],["direct-viewer",r.terminalId]];
  for(const targetOld of [!creatorOld,creatorOld]){
   for(const [kind,entryId] of cases){
    let id=entryId,marker:any;
    if(kind==="background"){const b:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createPaidBackground()));console.log("BACKGROUND",JSON.stringify({creatorOld,targetOld,result:b}));assert.deepEqual(b.row,r.init);assert.equal(b.record.finishedTick,0);id=b.id;marker=b.marker;}
    const x:any=await page(targetOld,p=>p.evaluate(({kind,id,marker})=>(window as any).openPaidMission({kind,id,marker}),{kind,id,marker}));
    console.log("OPEN",JSON.stringify({creatorOld,targetOld,result:x}));assert.deepEqual(x.media,[]);assert.deepEqual(x.playback,[]);
    if(targetOld!==creatorOld){assert(!x.admitted);assert.deepEqual(x.witness,[]);assert.equal(x.rows.length,0);assert.notEqual(x.identity,r.identity);}
    else {assert(x.admitted&&x.finished);assert.deepEqual(x.errors,[]);assert.deepEqual(x.notices,[]);assert.equal(x.identity,r.identity);assert.deepEqual(x.restored,r.init);assertRows(x.rows,r.rows);assert.deepEqual(x.final,r.final);}
   }
  }
  // A deliberately forged payload is not the actual rejected save. Prove
  // every selector/direct/background path refuses before any GameLoader.
  if(!creatorOld){
   for(const kind of ["load","direct-load","background","viewer","direct-viewer"]){
    const id=kind==="background"?r.forged.autoId:r.forged.id,marker=kind==="background"?r.forged.marker:undefined;
    const x:any=await page(false,p=>p.evaluate(({kind,id,marker})=>(window as any).openPaidMission({kind,id,marker}),{kind,id,marker}));
    console.log("FORGED",JSON.stringify(x));assert(!x.admitted);assert.deepEqual(x.witness,[]);assert.equal(x.rows.length,0);assert.deepEqual(x.media,[]);assert.deepEqual(x.playback,[]);
   }
   const z:any=await page(false,p=>p.evaluate(()=>(window as any).createPaidMission("settled")));
   console.log("SETTLED",JSON.stringify(z));
   assert(z.settled);assert.equal(z.settled.row.tick,settleTick);assert.deepEqual(z.settled.row.banks,[10,expectedBank]);assert.equal(z.settled.row.ended,false);assert.equal(z.settled.row.team.pendingPaidAiDemand,undefined);assert.equal(z.final.ended,true);
   assert.deepEqual(z.errors,[]);assert.deepEqual(z.media,[]);assert.deepEqual(z.playback,[]);
   for(const kind of ["load","direct-load"]){
    const x:any=await page(false,p=>p.evaluate(({kind,id})=>(window as any).openPaidMission({kind,id,scenario:"settled"}),{kind,id:z.settled.id}));
    console.log("SETTLED_OPEN",JSON.stringify(x));assert(x.admitted&&x.finished);assert.deepEqual(x.restored,z.settled.row);assertRows(x.rows,z.rows.slice(settleTick));assert.deepEqual(x.final,z.final);assert.deepEqual(x.media,[]);assert.deepEqual(x.playback,[]);
   }
  }
  await ctx.close();
 }
 assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);assert.deepEqual(consoleErrors,[]);
 console.log("PASS exact ordinary paid AI demand, real mounted campaign factory/arrival/Score, cold settled/active-refused/forged/cross identity gates",browser.version());
}finally{await browser.close();}
