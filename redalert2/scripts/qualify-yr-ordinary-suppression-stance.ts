import assert from "node:assert/strict";
import {chromium} from "playwright";
const entry="/scripts/fixtures/yr-ordinary-suppression-stance.browser.ts",oldRoot=process.env.RA2_OLD_SOURCE_ROOT;
if(!oldRoot)throw Error("Require exact independently fetched prior source and identical fixture");
const build=async(root:string)=>{const r=await Bun.build({entrypoints:[root+entry],target:"browser",define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"',"__RA2_TAURI_BUILD__":"false"}});if(!r.success)throw Error(r.logs.map(l=>l.message).join("\n"));return r.outputs.find(o=>o.path.endsWith('.js'))!.text();};
const old=await build(oldRoot),next=await build(import.meta.dir+"/.."),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4451",external:string[]=[],pageErrors:string[]=[],consoleErrors:string[]=[];
const exact=(a:any,b:any)=>assert.equal(JSON.stringify(a),JSON.stringify(b),"Exact derived stance checkpoint wire differs"),clean=(r:any)=>{exact(r.media,[]);exact(r.playback,[]);};
const cases=process.env.RA2_STANCE_CASES?.split(",")??["crawl","default","idle","noncrawl","numeric","alias","deployed"];
const counts={creators:0,exact:0,exactRows:0,oldActiveRed:0,held:0,forged:0,cross:0,background:0,bgExact:0,bgRows:0};
const key="ordinarySuppressionStance";
try{for(const probe of cases)for(const creatorOld of [true,false]){
 const ctx=await browser.newContext({serviceWorkers:"block"});
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||!["/","/old.js","/new.js"].includes(u.pathname)){external.push(u.origin+u.pathname);return r.abort();}if(u.pathname==="/old.js"||u.pathname==="/new.js")return r.fulfill({contentType:"text/javascript",body:u.pathname==="/old.js"?old:next});return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="'+(u.searchParams.has("old")?"/old.js":"/new.js")+'"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
 await ctx.addInitScript(()=>{const w=window as any;w.authoredPlaybackCalls=[];HTMLMediaElement.prototype.play=function(){w.authoredPlaybackCalls.push("HTMLMediaElement.play");return Promise.reject(Error("Media disabled"));};if(w.AudioBufferSourceNode)w.AudioBufferSourceNode.prototype.start=function(){w.authoredPlaybackCalls.push("AudioBufferSourceNode.start");throw Error("Audio disabled");};});
 const page=async<T>(useOld:boolean,fn:(p:any)=>Promise<T>)=>{const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));p.on("dialog",d=>{pageErrors.push(d.type());void d.dismiss();});p.on("console",m=>{if(m.type()==="error")consoleErrors.push(m.text());});try{await p.goto(origin+"/?"+new URLSearchParams({case:probe,...(useOld?{old:"1"}:{new:"1"})}));await p.waitForFunction(()=>typeof(window as any).createStanceCheckpoint==="function");return await fn(p);}finally{await p.close();}};
 const r:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createStanceCheckpoint()));console.log("CREATOR",JSON.stringify({probe,creatorOld,r}));clean(r);exact(r.errors,[]);counts.creators++;
 assert(r.witness.every((x:any)=>x.profile.id==="yr"&&x.profile.engine===4&&x.profile.activeEngine===4&&x.solo&&!x.campaign));
 assert(r.events.births.some((b:any)=>b.paid&&b.price===200&&b.id===r.prepared.bought.targetId));assert.equal(r.prepared.bought.wallet[0],800);
 const admitted=["crawl","default","idle"].includes(probe),ambiguous=["numeric","alias"].includes(probe),deployed=probe==="deployed";
 for(const s of r.active){if(!creatorOld&&admitted){assert.equal(s.wire.base,0);assert.equal(s.wire.effective,2);exact(s.wire.record.core[key],{version:1,actor:s.row.targetId,ownerIndex:0,underlying:0,effective:2,suppression:s.row.suppression});}else assert.equal(s.wire.record.core[key],undefined);}
 assert.equal(r.settled.wire.record.core[key],undefined);
 const open=(useOld:boolean,kind:string,id:string,marker?:any)=>page(useOld,p=>p.evaluate((v:any)=>(window as any).openStanceCheckpoint(v),{kind,id,marker}));
 const cross=async(kind:string,id:string,marker?:any)=>{const q:any=await open(!creatorOld,kind,id,marker);console.log("CROSS",JSON.stringify({probe,creatorOld,kind,q}));clean(q);assert(!q.admitted);assert.equal(q.witness.length,0);assert.notEqual(q.identity,r.identity);counts.cross++;};
 const checkExact=(q:any,source:any,rows:any[],wire?:any)=>{clean(q);assert(q.admitted&&q.finished);exact(q.errors,[]);assert.equal(q.identity,r.identity);exact(q.restored,source);exact(q.rows,rows);exact(q.final,r.final);if(wire)exact(q.wires[0],wire);counts.exact++;counts.exactRows+=q.rows.length;};
 const activeToCheck=!creatorOld&&admitted?r.active:r.active.slice(0,1);
 for(const [index,s] of activeToCheck.entries())for(const kind of index===0?["load","direct-load"]:["direct-load"]){
  const q:any=await open(creatorOld,kind,s.id);clean(q);const oldRed=creatorOld&&(admitted||ambiguous),held=deployed||(!creatorOld&&ambiguous);
  console.log(oldRed?"OLD_ACTIVE_RED":held?"HELD":"SAME",JSON.stringify({probe,creatorOld,frontier:s.row.tick,kind,q}));
  if(oldRed){assert(q.admitted&&q.finished);exact(q.errors,[]);assert.equal(q.restored.underlying,2);const {underlying:_,...actual}=q.restored,{underlying:__,...original}=s.row;exact(actual,original);assert.equal(q.wires[0].base,2);assert.equal(s.wire.base,0);assert(q.final.prone&&!r.final.prone);const reference=r.rows.slice(s.row.tick);const i=reference.findIndex((a:any,k:number)=>a.prone!==q.rows[k].prone);assert(i>=0&&!reference[i].prone&&q.rows[i].prone&&reference[i].tick===124&&!q.rows[i].suppressed);counts.oldActiveRed++;}
  else if(held){assert(q.admitted&&!q.finished);assert(q.errors.some((e:any)=>JSON.stringify(e).includes(deployed?"Cannot restore unit order task unclassified-task":"ordinary suppressed infantry stance checkpoint")));exact(q.final,s.row);exact(q.wires.at(-1),s.wire);counts.held++;}
  else checkExact(q,s.row,r.rows.slice(s.row.tick),s.wire);
  await cross(kind,s.id);
 }
 for(const kind of ["load","direct-load"]){const q:any=await open(creatorOld,kind,r.settled.id);console.log("SAME",JSON.stringify({probe,creatorOld,kind,q}));checkExact(q,r.settled.row,r.rows.slice(r.settled.row.tick),r.settled.wire);await cross(kind,r.settled.id);}
 for(const kind of ["viewer","direct-viewer"]){const q:any=await open(creatorOld,kind,r.tape);console.log("SAME",JSON.stringify({probe,creatorOld,kind,q}));checkExact(q,r.init,r.rows);for(const s of [...r.active,r.settled])exact(q.wires.find((w:any)=>w?.tick===s.wire.tick),s.wire);await cross(kind,r.tape);}
 if(!creatorOld&&["crawl","idle"].includes(probe))for(const targetOld of [true,false]){
  const b:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createStanceBackground()));console.log("BACKGROUND",JSON.stringify({probe,targetOld,b}));clean(b);exact(b.errors,[]);counts.background++;
  if(targetOld){await cross("background",b.id,b.marker);continue;}
  const q:any=await open(creatorOld,"background",b.id,b.marker);console.log("BG_EXACT",JSON.stringify({probe,q}));clean(q);assert(q.admitted&&q.finished);exact(q.errors,[]);exact(q.restored,b.row);exact(q.wires[0],b.wire);exact(q.rows,b.continued);exact(q.final,b.final);counts.bgExact++;counts.bgRows+=q.rows.length;
 }
 if(!creatorOld)for(const f of r.forged)for(const kind of ["direct-load","direct-viewer"]){const q:any=await open(creatorOld,kind,f.id);console.log("FORGED",JSON.stringify({probe,f,kind,q}));clean(q);assert(q.admitted&&!q.finished);assert(q.errors.some((e:any)=>JSON.stringify(e).includes("ordinary suppressed infantry stance checkpoint")||JSON.stringify(e).includes("Invalid extension state")));exact(q.final,r.active[0].row);exact(q.wires.at(-1),r.active[0].wire);counts.forged++;}
 await ctx.close();
}assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);assert.deepEqual(consoleErrors,[]);console.log("PASS actual derived infantry stance checkpoint and explicit held/forged/old RED boundaries",browser.version(),JSON.stringify(counts));}finally{await browser.close();}
