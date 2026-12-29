/** #169 B66 actual delayed projectile attribution and ordinary occupant credit. */
import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-garrison-experience.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const origin="http://127.0.0.1:4436",ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
  return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
 await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runGarrisonExperience==="function");
 const run=(opts:any={})=>page.evaluate(o=>(window as any).runGarrisonExperience(o),opts);
 const xp=(r:any)=>r.people.map((p:any)=>p.xp),zero={level:0,xp:0},veteran={level:1,xp:19};
 const check=(r:any)=>{
    const ids=r.initial.people.map((p:any)=>p.id);
    assert.deepEqual(r.occupied.roster,ids);assert.equal(r.fired.shots[0].selected,ids[0]);assert.equal(r.fired.projectiles.length,1);
    assert.deepEqual(r.switched.projectiles,r.fired.projectiles);assert.equal(r.switched.source,ids[1]);assert(!r.switched.targets[0].dead);
    assert.equal(r.first.deaths[0].current,ids[1]);assert(r.first.deaths[0].tick>r.switched.tick);
    assert.deepEqual(xp(r.first),[veteran,zero]);assert.deepEqual(xp(r.final),[veteran,veteran]);
    assert.deepEqual(r.final.shots.map((s:any)=>s.selected),ids);
    assert.deepEqual(r.final.deaths.map((d:any)=>[d.source,d.player]),[[r.initial.host,0],[r.initial.host,0]]);
    assert.deepEqual(r.final.promotions.map((p:any)=>p.id),ids);assert.equal(r.final.kills,2);assert.equal(r.final.losses,2);
 };
 const baseline=await run();check(baseline);console.log("PASS switched shooter",JSON.stringify({shot:baseline.fired.shots,impact:baseline.first.deaths,xp:xp(baseline.first),final:baseline.final}));
 const same=await run({sameWeapon:true,neutral:false});check(same);assert.deepEqual(same.final.shots.map((s:any)=>s.weapon),["UrbanShot","UrbanShot"]);
 const stationary=await run({switchShooter:false});assert.deepEqual(xp(stationary.final),[{level:2,xp:38},zero]);
 const stock=await run({edition:"none"});assert.deepEqual(xp(stock.final),[zero,zero]);assert.equal(stock.final.deaths.length,2);
 const untrained=await run({trainable:false});assert.deepEqual(xp(untrained.first),[null,zero]);assert.deepEqual(xp(untrained.final),[null,veteran]);
 const dead=await run({deadShooter:true});assert(dead.switched.people[0].dead&&!dead.switched.targets[0].dead);
 assert.deepEqual(xp(dead.first),[zero,zero]);assert.deepEqual(xp(dead.final),[zero,veteran]);assert.equal(dead.final.kills,2);
 const staticHost=await run({staticHost:true,switchShooter:false});assert.deepEqual(xp(staticHost.final),[zero,zero]);assert.equal(staticHost.final.deaths.length,2);
 const probe=await run({activeProbe:true});check(probe);assert.deepEqual(probe.probe,{occupant:probe.initial.people[0].id,owner:0,hashChanged:true,rejected:["marker","missing-marker"]});
 const r=await page.evaluate(()=>(window as any).rebindGarrisonExperience());
 assert(r.displaced&&r.restored&&r.snapshotExact);assert.deepEqual(r.source,r.rebound);assert(r.left.length>60);assert.deepEqual(r.left,r.right);check(r.source);
 assert.deepEqual(errors,[]);console.log("PASS",browser.version(),"nine authored B66 cases, settled continuation",r.left.length,"hashes, no external requests or sockets");
}finally{await browser.close();}
