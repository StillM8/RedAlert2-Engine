import assert from "node:assert/strict";
import {chromium} from "playwright";
const entry="/scripts/fixtures/yr-ordinary-ore-purifier.browser.ts",oldRoot=process.env.RA2_OLD_SOURCE_ROOT;
const build=async(root:string)=>{const r=await Bun.build({entrypoints:[root+entry],target:"browser",define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"',"__RA2_TAURI_BUILD__":"false"}});if(!r.success)throw Error(r.logs.map(l=>l.message).join("\n"));return r.outputs.find(o=>o.path.endsWith(".js"))!.text();};
const next=await build(import.meta.dir+"/.."),old=oldRoot?await build(oldRoot):undefined,browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4459",external:string[]=[],pageErrors:string[]=[],consoleErrors:string[]=[];
const exact=(a:any,b:any)=>assert.equal(JSON.stringify(a),JSON.stringify(b),"Exact ore purifier same-record rows differ"),clean=(r:any)=>{exact(r.media,[]);exact(r.playback,[]);};
const cases=process.env.RA2_PURIFIER_CASES?.split(",")??["dynamic","full","none","gem","special","unpowered","inbound","custom","multiple"];
const expected:Record<string,[number[],number[]]>={dynamic:[[100,125],[125,125]],full:[[125,125],[125,125]],none:[[100,100],[100,100]],gem:[[200,200],[200,200]],special:[[100,100],[100,100]],unpowered:[[125,125],[125,125]],inbound:[[100,100],[100,125]],custom:[[100,100],[100,100]],multiple:[[100,100],[100,100]]};
const counts={creators:0,exact:0,exactRows:0,held:0,cross:0,background:0,bgRows:0};
try{for(const probe of cases)for(const creatorOld of old?[true,false]:[false]){
 const ctx=await browser.newContext({serviceWorkers:"block"});
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||!["/","/old.js","/new.js"].includes(u.pathname)){external.push(u.origin+u.pathname);return r.abort();}if(u.pathname==="/old.js"||u.pathname==="/new.js")return r.fulfill({contentType:"text/javascript",body:u.pathname==="/old.js"?old!:next});return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="'+(u.searchParams.has("old")?"/old.js":"/new.js")+'"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
 await ctx.addInitScript(()=>{const w=window as any;w.authoredPlaybackCalls=[];HTMLMediaElement.prototype.play=function(){w.authoredPlaybackCalls.push("HTMLMediaElement.play");return Promise.reject(Error("Media disabled"));};if(w.AudioBufferSourceNode)w.AudioBufferSourceNode.prototype.start=function(){w.authoredPlaybackCalls.push("AudioBufferSourceNode.start");throw Error("Audio disabled");};});
 const page=async<T>(useOld:boolean,fn:(p:any)=>Promise<T>)=>{const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));p.on("dialog",d=>{pageErrors.push(d.type());void d.dismiss();});p.on("console",m=>{if(m.type()==="error")consoleErrors.push(m.text());});try{await p.goto(origin+"/?"+new URLSearchParams({case:probe,...(useOld?{old:"1"}:{new:"1"})}));await p.waitForFunction(()=>typeof(window as any).createPurifier==="function");return await fn(p);}finally{await p.close();}};
 const r:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createPurifier()));console.log("CREATOR",JSON.stringify({probe,creatorOld,r}));clean(r);exact(r.errors,[]);counts.creators++;
 assert(r.witness.every((x:any)=>x.profile.id==="yr"&&x.profile.engine===4&&x.profile.activeEngine===4&&x.solo&&!x.campaign));
 exact(r.events.filter((e:any)=>e.kind==="payout").map((e:any)=>e.amount),expected[probe][creatorOld?0:1]);assert(r.final.births.some((b:any)=>b.paid&&b.value===125));
 if(process.env.RA2_PURIFIER_CREATE_ONLY==="1"){await ctx.close();continue;}
 const open=(useOld:boolean,kind:string,id:string,marker?:any)=>page(useOld,p=>p.evaluate((v:any)=>(window as any).openPurifier(v),{kind,id,marker}));
 const cross=async(kind:string,id:string,marker?:any)=>{const q:any=await open(!creatorOld,kind,id,marker);console.log("CROSS",JSON.stringify({probe,creatorOld,kind,q}));clean(q);assert(!q.admitted);assert.equal(q.witness.length,0);assert.notEqual(q.identity,r.identity);counts.cross++;};
 const checkExact=(q:any,source:any,rows:any[])=>{clean(q);assert(q.admitted&&q.finished);exact(q.errors,[]);assert.equal(q.identity,r.identity);exact(q.restored,source);exact(q.rows,rows);exact(q.final,r.final);counts.exact++;counts.exactRows+=q.rows.length;};
 for(const kind of ["load","direct-load"]){const q:any=await open(creatorOld,kind,r.active.id);console.log("ACTIVE",JSON.stringify({probe,creatorOld,kind,q}));clean(q);if(probe==="none"){checkExact(q,r.active.row,r.rows.filter((x:any)=>x.tick>r.active.row.tick));}else{assert(q.errors.length&&!q.finished);counts.held++;}}
 for(const kind of ["load","direct-load"]){const q:any=await open(creatorOld,kind,r.settled.id);console.log("SETTLED",JSON.stringify({probe,creatorOld,kind,q}));checkExact(q,r.settled.row,r.rows.filter((x:any)=>x.tick>r.settled.row.tick));}
 for(const kind of ["viewer","direct-viewer"]){const q:any=await open(creatorOld,kind,r.tape);console.log("VIEWER",JSON.stringify({probe,creatorOld,kind,q}));checkExact(q,r.init,r.rows);}
 if(old){for(const [kind,id] of [["load",r.settled.id],["direct-load",r.settled.id],["viewer",r.tape],["direct-viewer",r.tape]])await cross(kind,id);}
 const bg:any=await page(creatorOld,p=>p.evaluate(()=>(window as any).createPurifier(true)));console.log("BACKGROUND",JSON.stringify({probe,creatorOld,bg}));clean(bg);exact(bg.errors,[]);counts.background++;
 if(old)await cross("background",bg.settled.id,bg.marker);
 const q:any=await open(creatorOld,"background",bg.settled.id,bg.marker);console.log("BG",JSON.stringify({probe,creatorOld,q}));clean(q);assert(q.admitted&&q.finished);exact(q.errors,[]);exact(q.restored,bg.settled.row);exact(q.rows,bg.rows.filter((x:any)=>x.tick>bg.settled.row.tick));exact(q.final,bg.final);counts.bgRows+=q.rows.length;
 await ctx.close();
 console.log("PROGRESS",JSON.stringify({probe,creatorOld,counts}));
}}finally{await browser.close();}
assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);assert.deepEqual(consoleErrors,[]);console.log("FINAL",JSON.stringify({counts,external,pageErrors,consoleErrors}));
