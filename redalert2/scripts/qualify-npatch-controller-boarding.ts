/** #169 B61 actual temporary control and ordinary carrier lifecycle. */
import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-controller-boarding.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const origin="http://127.0.0.1:4434",ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
  return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
 await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runControllerBoarding==="function");
 const run=(opts:any={})=>page.evaluate(o=>(window as any).runControllerBoarding(o),opts);
 const check=(r:any)=>{
    const {initial:i,acquired:a,victimAttempt:v,first:f,unloaded:u,reboarded:b,final:z}=r,id=i.controller.id,subject=i.subject.id;
    assert.equal(a.subject.owner,0);assert.equal(a.subject.linked,id);assert.deepEqual(a.roster,[subject]);
    assert.equal(r.controlledCursor,false);assert.deepEqual(v.cargo,[]);assert(v.subject.spawned);
    assert(r.cursor);assert.deepEqual(f.cargo,[id]);assert.equal(f.subject.linked,id);assert.equal(f.subject.owner,0);
    assert(f.controller.limbo&&!f.controller.spawned);assert.deepEqual(f.queue,[]);assert.deepEqual(f.roster,[subject]);
    assert.equal(f.hostWeapon,null);assert.equal(f.armedPassengers,0);assert.deepEqual(f.shots,a.shots);
    assert(u.controller.spawned);assert.equal(u.subject.linked,id);assert(r.reboardCursor);
    assert.deepEqual(b.roster,[subject]);assert.equal(b.subject.linked,id);assert(z.controller.dead);assert.equal(z.subject.owner,1);
    assert.equal(z.subject.linked,null);assert.deepEqual(z.roster,[]);assert.deepEqual(z.cargo,[]);assert.equal(z.subject.hp,60);
    assert.deepEqual(z.events.filter((e:any)=>e.kind==="owner").map((e:any)=>[e.from,e.to]),[[1,0],[0,1]]);
    assert.deepEqual(z.events.filter((e:any)=>e.kind==="enter").map((e:any)=>e.id),[id,id]);
    assert.deepEqual(z.shots.filter((e:any)=>e.id===i.host.id),[]);
 };
 for(const open of [true,false]){const r=await run({open});check(r);console.log("PASS held death",JSON.stringify({open,first:r.first,final:r.final}));}
 const blocked=await run({edition:"none"});assert(!blocked.cursor);assert.deepEqual(blocked.first.cargo,[]);assert.deepEqual(blocked.first.roster,[blocked.initial.subject.id]);
 for(const edition of ["none","extended-169"]){
    const r=await run({edition,acquire:false});assert(r.cursor);assert.deepEqual(r.first.cargo,[r.initial.controller.id]);assert.deepEqual(r.first.roster,[]);
    assert.equal(r.final.subject.owner,1);
 }
 const survivor=await run({survivor:true});check(survivor);
 assert(survivor.carrierKilled.host.dead&&survivor.carrierKilled.controller.spawned);assert.equal(survivor.carrierKilled.subject.owner,0);
 assert.equal(survivor.carrierKilled.subject.linked,survivor.initial.controller.id);
 const victimDeath=await run({victimDeath:true});assert(victimDeath.victimKilled.subject.dead&&victimDeath.victimKilled.controller.limbo);
 assert.deepEqual(victimDeath.victimKilled.roster,[]);assert(victimDeath.final.subject.dead);
 assert.equal(victimDeath.final.events.filter((e:any)=>e.kind==="owner").length,1);
 const r=await page.evaluate(()=>(window as any).rebindControllerBoarding());assert(r.displaced&&r.restored&&r.snapshotExact);
 assert.deepEqual(r.rejected,["wrong-carrier","missing-marker","wrong-controller-owner","unreciprocated-target","missing-reciprocal","unrelated-extension","actual-reparent","duplicate-hold","nonspawned-host","foreign-owner"]);
 assert.deepEqual(r.source,r.rebound);assert(r.left.length>60);assert.deepEqual(r.left,r.right);check(r.source);
 for(const killCraft of [false,true]){
   const n=await page.evaluate(k=>(window as any).rebindNestedController(k),killCraft);
   assert.equal(n.tick,180);assert(killCraft?n.movingTick===null:n.movingTick>n.tick);assert(n.displaced&&n.restored&&n.snapshotExact);assert.equal(n.rejected.length,19);
   assert.deepEqual(n.left,n.right);assert.equal(n.left.length,killCraft?16:186);assert.deepEqual(n.source,n.rebound);
   assert.equal(n.source.final.state.subject.owner,1);assert.equal(n.source.final.state.subject.linked,null);
   console.log("PASS B62 strict nested",JSON.stringify({killCraft,tick:n.tick,movingTick:n.movingTick,matched:n.left.length,rejected:n.rejected,final:n.source.final.state.tick}));
 }
 assert.deepEqual(errors,[]);console.log("PASS",browser.version(),"eight B61 cases, matched hashes",r.left.length,"tamper rejections",r.rejected.join(","),"no external requests or sockets");
}finally{await browser.close();}
