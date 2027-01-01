import assert from "node:assert/strict";
import {chromium} from "playwright";
const entry="/scripts/fixtures/yr-stock-campaign-ai-credits.browser.ts";
const oldRoot=process.env.RA2_OLD_SOURCE_ROOT;if(!oldRoot)throw Error("Need exact frozen pre-fix source root with identical authored fixture copied");
const build=async(root:string)=>{const r=await Bun.build({entrypoints:[root+entry],target:"browser",define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"',"__RA2_TAURI_BUILD__":"false"}});if(!r.success)throw Error(r.logs.map(l=>l.message).join("\n"));return r.outputs.find(o=>o.path.endsWith(".js"))!.text();};
const [old,newCode]=await Promise.all([build(oldRoot),build(import.meta.dir+"/..")]);
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4435",external:string[]=[],pageErrors:string[]=[],consoleErrors:string[]=[];
try{
 for(const creatorOld of [true,false]){
  const ctx=await browser.newContext({serviceWorkers:"block"});
  await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||!["/","/old.js","/new.js"].includes(u.pathname)){external.push(u.origin+u.pathname);return r.abort();}
   if(u.pathname==="/old.js"||u.pathname==="/new.js")return r.fulfill({contentType:"text/javascript",body:u.pathname==="/old.js"?old:newCode});
   return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="'+(u.searchParams.has("old")?"/old.js":"/new.js")+'"></script>'});});
  await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
  await ctx.addInitScript(()=>{const w=window as any;w.authoredPlaybackCalls=[];HTMLMediaElement.prototype.play=function(){w.authoredPlaybackCalls.push("HTMLMediaElement.play");return Promise.reject(Error("Media disabled"));};if(w.AudioBufferSourceNode)w.AudioBufferSourceNode.prototype.start=function(){w.authoredPlaybackCalls.push("AudioBufferSourceNode.start");throw Error("Audio disabled");};});
  const page=async<T>(useOld:boolean,fn:(p:any)=>Promise<T>)=>{const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));p.on("dialog",d=>{pageErrors.push("dialog "+d.type());void d.dismiss();});p.on("console",m=>{if(m.type()==="error"){consoleErrors.push(m.text());console.log("browser console error",m.text());}});try{await p.goto(origin+(useOld?"/?old=1":"/"));await p.waitForFunction(()=>typeof(window as any).createCreditMission==="function");return await fn(p);}finally{await p.close();}};
  const r:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createCreditMission()));
  console.log("CREATOR",JSON.stringify({creatorOld,result:r}));
  assert.deepEqual(r.init.banks,[10,creatorOld?2:200]);assert.deepEqual(r.init.raw,[10,2]);assert.deepEqual(r.checkpoint.production,[false,true]);
  assert.deepEqual(r.checkpoint.banks,[10,creatorOld?2:200]);assert.equal(r.checkpoint.flags[1],!creatorOld);
  assert.deepEqual(r.events,[{tick:75,target:"VAULT",owner:"Guard",banks:[creatorOld?11:110,creatorOld?1:100]}]);
  assert.deepEqual(r.final.banks,[creatorOld?11:110,creatorOld?1:100]);assert.equal(r.final.ended,!creatorOld);assert.equal(r.final.victory,creatorOld?null:true);
  assert.deepEqual(r.errors,[]);assert.deepEqual(r.notices,["Game saved"]);assert.deepEqual(r.media,[]);assert.deepEqual(r.playback,[]);
  assert.equal(r.score,creatorOld?null:"gui:gameresultvictory");
  assert.equal(r.saved.identity,r.identity);assert.equal(r.complete.identity,r.identity);
  assert.equal(r.saved.finishedTick,8);assert.equal(r.complete.finishedTick,r.final.tick);
  assert(r.witness.every((x:any)=>x.profile.id==="yr"&&x.profile.engine===4&&x.profile.activeEngine===4&&x.preInit.bank===(creatorOld?2:200)&&x.preInit.raw===2&&x.postInit.bank===x.preInit.bank));
  const cases=[["load",r.saveId],["direct-load",r.saveId],["background",null],["viewer",r.terminalId],["direct-viewer",r.terminalId]];
  for(const targetOld of [!creatorOld,creatorOld]){
   for(const [kind,entryId] of cases){
    let id=entryId,marker:any;
    if(kind==="background"){
      const b:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createCreditBackground()));
      console.log("BACKGROUND CREATOR",JSON.stringify({creatorOld,targetOld,result:b}));
      assert.deepEqual(b.checkpoint,r.checkpoint);assert.equal(b.automatic.identity,r.identity);assert.equal(b.automatic.finishedTick,8);
      assert.deepEqual(b.errors,[]);assert.deepEqual(b.notices,[]);assert.deepEqual(b.media,[]);assert.deepEqual(b.playback,[]);
      id=b.id;marker=b.marker;
    }
    const x:any=await page(targetOld,p=>p.evaluate(({kind,id,marker})=>(window as any).openCreditMission({kind,id,marker}),{kind,id,marker}));
    console.log("OPEN",JSON.stringify({creatorOld,targetOld,result:x}));
    assert.deepEqual(x.media,[]);assert.deepEqual(x.playback,[]);
    if(targetOld!==creatorOld){assert(!x.admitted);assert.deepEqual(x.witness,[]);assert.equal(x.rows.length,0);assert.notEqual(x.identity,r.identity);}
    else {assert(x.admitted&&x.finished);assert.deepEqual(x.errors,[]);assert.deepEqual(x.notices,[]);assert.equal(x.identity,r.identity);assert.deepEqual(x.restored,kind.includes("viewer")?r.init:r.checkpoint);assert.deepEqual(x.rows,kind.includes("viewer")?r.rows:r.rows.slice(8));assert.deepEqual(x.final,r.final);}
   }
  }
  await ctx.close();
 }
 assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);assert.deepEqual(consoleErrors,[]);
 console.log("PASS selected mounted campaign AI credit units, real spy/objective, actual old/new replay+strict save/background identity gates",browser.version());
}finally{await browser.close();}
