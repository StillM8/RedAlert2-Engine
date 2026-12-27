/** B67 authored vanilla-verses attack modes and Ares independent flags. */
import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/armor-verses-modes.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const origin="http://127.0.0.1:4415",ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
  return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
 await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runArmorVersesModes==="function");
 const run=(cfg:any)=>page.evaluate(c=>(window as any).runArmorVersesModes(c),cfg);
 const modes=["force","retaliate","passive"];
 const firing=(r:any)=>r.shots.filter((s:any)=>s.id===r.ids.probe).length;
 let count=0,matched=0;
 for(const edition of ["none","extended-169"])for(const mode of modes)for(const percent of [0,1,2,3]){
    const r=await run({edition,mode,percent}),allowed=percent>(mode==="force"?0:mode==="retaliate"?1:2);
    assert.equal(r.observed.multiplier,percent/100);
    assert.deepEqual(r.observed.behavior,{forceFire:percent>0,retaliate:percent>1,passiveAcquire:percent>2});
    assert.equal(firing(r),allowed?1:0);assert.equal(r.after.target,r.before.target-(allowed?percent:0));
    assert.equal(r.after.probe,r.before.probe-(mode==="retaliate"?20:0));
    count++;console.log("PASS authored array",JSON.stringify(r));
 }
 const pairs=[
    ...modes.map(mode=>({mode,custom:"yes",percent:0,expected:{forceFire:true,retaliate:true,passiveAcquire:true},fire:true})),
    ...["retaliate","passive"].map(mode=>({mode,custom:"no",percent:100,expected:{forceFire:false,retaliate:false,passiveAcquire:false},fire:false})),
    ...["retaliate","passive"].map(mode=>({mode,custom:"no",percent:100,flagLines:"Versus.magic.PassiveAcquire=no\nVersus.magic.Retaliate=yes",expected:{forceFire:true,retaliate:true,passiveAcquire:false},fire:mode==="retaliate"})),
    {edition:"none",phobosEdition:"0.4.0.2",mode:"retaliate",custom:"yes",percent:1,expected:{forceFire:true,retaliate:true,passiveAcquire:true},fire:true},
 ];
 for(const {expected,fire,...cfg} of pairs){
    const a=await run(cfg),b=await run({...cfg,flagsFirst:true});
    assert.equal(a.trace.length,a.after.tick);assert.deepEqual(a.trace,b.trace);assert.equal(a.hash,b.hash);
    assert.deepEqual(a.shots,b.shots);assert.deepEqual(a.hits,b.hits);assert.deepEqual(a.after,b.after);
    for(const r of [a,b]){
        assert.deepEqual(r.observed,{multiplier:cfg.percent/100,behavior:expected});
        assert.equal(firing(r),fire?1:0);assert.equal(r.after.target,r.before.target-(fire?cfg.percent:0));
    }
    matched+=a.trace.length;count+=2;console.log("PASS independent flags",JSON.stringify({cfg,matched:a.trace.length,observed:a.observed,after:a.after,shots:a.shots,hits:a.hits,hash:a.hash}));
 }
 const a=await run({mode:"retaliate",percent:100,custom:"no",namedOmitted:true,armorDefault:"steel",flagLines:"Versus.magic.Retaliate=no"});
 assert.deepEqual(a.observed,{multiplier:1,behavior:{forceFire:true,retaliate:false,passiveAcquire:true}});
 assert.deepEqual(a.shots.map((s:any)=>s.name),["Signal"]);assert.equal(a.after.target,500);
 const b=await run({mode:"passive",percent:2,custom:"yes",namedOmitted:true,armorDefault:"2%",flagLines:"Versus.magic.PassiveAcquire=yes"});
 assert.deepEqual(b.observed,{multiplier:0.02,behavior:{forceFire:true,retaliate:true,passiveAcquire:true}});
 assert.deepEqual(b.shots.map((s:any)=>s.name),["Measure"]);assert.equal(b.after.target,498);
 count+=2;console.log("PASS inherited and literal defaults",JSON.stringify({a,b}));
 assert.deepEqual(errors,[]);console.log("PASS",browser.version(),count,"actual battle cases",matched,"matched tick hashes, no external requests or sockets");
}finally{await browser.close();}
