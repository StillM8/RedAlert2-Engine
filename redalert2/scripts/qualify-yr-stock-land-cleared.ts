import assert from "node:assert/strict";
import {chromium} from "playwright";
const entry="/scripts/fixtures/yr-stock-land-cleared.browser.ts";
const oldRoot=process.env.RA2_OLD_SOURCE_ROOT;if(!oldRoot)throw Error("Need exact previous source and identical authored fixture");
const build=async(root:string)=>{const r=await Bun.build({entrypoints:[root+entry],target:"browser",define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"', "__RA2_TAURI_BUILD__":"false"}});if(!r.success)throw Error(r.logs.map(l=>l.message).join("\n"));return r.outputs.find(o=>o.path.endsWith(".js"))!.text();};
const old=await build(oldRoot),next=await build(import.meta.dir+"/..");
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4440",external:string[]=[],pageErrors:string[]=[],consoleErrors:string[]=[];
const exact=(a:any,b:any)=>assert.equal(JSON.stringify(a),JSON.stringify(b),"Exact canonical replay rows differ");
const clean=(r:any)=>{assert.deepEqual(r.media,[]);assert.deepEqual(r.playback,[]);};
const cases=process.env.RA2_LAND_CASES?.split(",")??["transport-survivor","delayed-transport","initial-zero","initial-warship","ground-death","infantry-death","ground-delayed","infantry-delayed","ground-recreated","infantry-recreated","late-special","loaded-foot","loaded-vehicle","transfer-ferry"];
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
  const page=async<T>(useOld:boolean,fn:(p:any)=>Promise<T>)=>{const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));p.on("dialog",d=>{pageErrors.push("dialog "+d.type());void d.dismiss();});p.on("console",m=>{if(m.type()==="error"){consoleErrors.push(m.text());console.log("browser console error",m.text());}});try{await p.goto(origin+"/?"+new URLSearchParams({case:probe,...(useOld?{old:"1"}:{new:"1"})}));await p.waitForFunction(()=>typeof(window as any).createLandClearedMission==="function");return await fn(p);}finally{await p.close();}};
  const r:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createLandClearedMission()));counts.creators++;console.log("CREATOR",JSON.stringify({probe,creatorOld,r}));clean(r);assert.deepEqual(r.errors,[]);
  assert(r.witness.every((x:any)=>x.profile.id==="yr"&&x.profile.engine===4&&x.profile.activeEngine===4&&x.solo));
  assert(r.witness.every((x:any)=>x.waterTiles===60));
  const expected:Record<string,[number,number]>={
   "transport-survivor":[183,600],"delayed-transport":[600,600],"initial-zero":[600,1],"initial-warship":[600,1],
   "ground-death":[75,75],"infantry-death":[39,39],"ground-delayed":[600,362],"infantry-delayed":[600,362],
   "ground-recreated":[362,600],"infantry-recreated":[362,600],"late-special":[362,600],"loaded-foot":[600,600],
   "loaded-vehicle":[600,600],"transfer-ferry":[600,167]
  };
  const expectedTick=expected[probe][creatorOld?0:1],won=expectedTick!==600;
  assert.equal(r.final.ended,won);assert.equal(r.final.flag,won);assert.equal(r.score,won?"gui:gameresultvictory":null);
  assert.equal(r.final.tick,expectedTick);
  assert(r.final.guard.some((a:any)=>a.name==="DEPOT"&&a.world&&a.owned&&a.hp===200));
  if(probe.startsWith("initial"))assert.deepEqual(r.events,[]);
  else if(probe.startsWith("ground")||probe.startsWith("infantry")){
   const infantry=probe.startsWith("infantry"),name=infantry?"MECHANIC":"VAN";
   const target=r.init.guard.find((o:any)=>o.name===name);
   const death=r.events.find((e:any)=>e.kind==="ObjectDestroy");exact([death.tick,death.id,death.hp],[infantry?38:74,target.id,0]);
   assert(r.final.guard.some((o:any)=>o.name==="TUG"&&o.owned&&o.world&&o.hp===200&&o.passengers===0));
   if(probe.endsWith("recreated")){
    const rep=r.events.find((e:any)=>e.kind==="ObjectSpawn"&&e.tick===240);
    exact([rep.name,rep.owner,rep.hp],[name,"Guard",infantry?50:160]);
    assert(r.final.guard.some((o:any)=>o.id===rep.id&&o.owned&&o.world));
   }
  }else{
   const loaded=probe==="loaded-foot"||probe==="loaded-vehicle",birth=r.events.find((e:any)=>e.kind==="FactoryProduceUnit");
   exact([birth.tick,birth.name,birth.owner,birth.paid,birth.price,birth.hp],loaded?[75,"FERRY","Commander",true,150,300]:[74,"CUTTER","Commander",true,100,600]);
   const a=r.final.lead.find((o:any)=>o.id===birth.id);assert(a.world&&a.owned);
   if(loaded){
    exact([a.tile,a.hp,a.capacity,a.zone,a.idle],[[30,23],300,2,2,true]);
    const rider=r.final.lead.find((o:any)=>o.name===(probe==="loaded-foot"?"MECHANIC":"VAN"));
    assert(rider.owned&&!rider.world&&rider.limbo&&rider.inTransport);exact(a.cargo,[rider.id]);
    const enter=r.events.find((e:any)=>e.kind==="EnterObject");exact([enter.tick,enter.id,enter.source],[probe==="loaded-foot"?347:362,a.id,rider.id]);
   }else if(probe==="transfer-ferry"){
    const e=r.events.find((e:any)=>e.kind==="ObjectOwnerChange");exact([e.tick,e.name,e.previous,e.owner,e.hp],[165,"FERRY","Guard","Commander",300]);assert.equal(a.hp,600);
    assert(r.final.guard.some((o:any)=>o.name==="PATROL"&&o.hp===120&&o.world));
   }else{
    const target=r.init.guard.find((o:any)=>o.name==="PATROL"&&o.tile[0]===29);
    assert.equal(a.hp,560);
    const death=r.events.find((e:any)=>e.kind==="ObjectDestroy");exact([death.tick,death.id,death.hp],[182,target.id,0]);
    exact(r.events.filter((e:any)=>e.kind==="InflictDamage").map((e:any)=>[e.tick,e.id,e.source,e.amount,e.hp]),[
     [146,target.id,a.id,40,80],[156,a.id,target.id,20,580],[164,target.id,a.id,40,40],[181,a.id,target.id,20,560],[182,target.id,a.id,40,0]]);
    if(probe==="late-special"){
     const replacement=r.events.find((e:any)=>e.kind==="ObjectSpawn"&&e.tick===240);exact([replacement.name,replacement.owner,replacement.hp],["FERRY","Guard",300]);
     assert(r.final.guard.some((o:any)=>o.id===replacement.id&&o.owned&&o.world));
    }
   }
  }
  const open=(useOld:boolean,kind:string,id:string,marker?:any)=>page(useOld,p=>p.evaluate((v:any)=>(window as any).openLandClearedMission(v),{kind,id,marker}));
  for(const kind of ["load","direct-load","viewer","direct-viewer"]){
   const id=kind.includes("viewer")?r.terminalId:r.saved?.id??r.initialId;
   const q:any=await open(creatorOld,kind,id);console.log("SAME",JSON.stringify({probe,creatorOld,q}));clean(q);assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);assert.equal(q.identity,r.identity);
   if(kind.includes("viewer")){exact(q.restored,r.init);exact(q.rows,r.rows);}
   else{const t=r.saved?.row.tick??0;exact(q.restored,r.saved?.row??r.init);exact(q.rows,r.rows.slice(t));}
   exact(q.final,r.final);counts.same++;counts.rows+=q.rows.length;
   const x:any=await open(!creatorOld,kind,id);console.log("CROSS",JSON.stringify({probe,creatorOld,x}));clean(x);assert(!x.admitted);assert.equal(x.witness.length,0);assert.notEqual(x.identity,r.identity);assert(x.errors.length>0);counts.cross++;
  }
  for(const targetOld of [!creatorOld,creatorOld]){
   const b:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createLandClearedBackground()));console.log("BACKGROUND",JSON.stringify({probe,creatorOld,targetOld,b}));clean(b);exact(b.row,r.saved?.row??r.init);counts.background++;
   const q:any=await open(targetOld,"background",b.id,b.marker);console.log(targetOld===creatorOld?"SAME":"CROSS",JSON.stringify({probe,creatorOld,q}));clean(q);
   if(targetOld===creatorOld){assert(q.admitted&&q.finished);assert.deepEqual(q.errors,[]);exact(q.restored,r.saved?.row??r.init);exact(q.rows,r.rows.slice(b.row.tick));exact(q.final,r.final);counts.same++;counts.rows+=q.rows.length;}
   else{assert(!q.admitted);assert.equal(q.witness.length,0);counts.cross++;}
  }
  if(!creatorOld)for(const f of r.forged){for(const kind of ["direct-load","direct-viewer"]){const x:any=await open(creatorOld,kind,f.id);console.log("FORGED",JSON.stringify({probe,creatorOld,f,x}));clean(x);assert(!x.finished);assert(x.errors.some((e:any)=>/Invalid condition progress|standing Land Cleared/.test(JSON.stringify(e))));exact(x.final,r.saved.row);counts.forged++;}}
  await ctx.close();
 }
 }
 assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);assert.deepEqual(consoleErrors,[]);
 console.log("PASS actual mounted stock YR Event56 standing ordinary land ownership, real Score, cold OPFS and forged gates",browser.version(),JSON.stringify(counts));
}finally{await browser.close();}
