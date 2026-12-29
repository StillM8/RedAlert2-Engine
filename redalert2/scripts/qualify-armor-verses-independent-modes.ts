/** Actual Ares independent zero-verse modes and deferred retaliation weapon gates. */
import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/armor-verses-modes.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const origin="http://127.0.0.1:4416",ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
  return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
 await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runArmorVersesModes==="function");
 const run=(cfg:any)=>page.evaluate(c=>(window as any).runArmorVersesModes(c),cfg);
 const flags={force:"ForceFire",retaliate:"Retaliate",passive:"PassiveAcquire"} as const;
 const modes=["force","retaliate","passive","ordinary"];
 const firing=(r:any)=>r.shots.filter((s:any)=>s.id===r.ids.probe).map((s:any)=>s.name);
 let count=0,matched=0;
 const record=(label:string,r:any)=>{count++;const {trace,...summary}=r;console.log("PASS",label,JSON.stringify(summary));};
 for(const enabled of ["force","retaliate","passive"] as const)for(const mode of modes){
    const r=await run({mode,percent:0,custom:"yes",flagLines:"Versus.magic."+flags[enabled]+"=yes",targetFriendly:enabled==="passive"&&(mode==="force"||mode==="ordinary")});
    assert.deepEqual(r.observed,{multiplier:0,behavior:{forceFire:enabled==="force",retaliate:enabled==="retaliate",passiveAcquire:enabled==="passive"}});
    const allowed=mode===enabled||(enabled==="force"&&mode==="ordinary");
    assert.deepEqual(firing(r),allowed?["Measure"]:[]);
    assert.equal(r.after.target,500);assert.equal(r.after.probe,mode==="retaliate"?480:500);record(enabled+" only",r);
 }
 for(const secondaryPercent of [100,0])for(const mode of ["retaliate","ordinary","force"]){
    const r=await run({mode,percent:100,custom:"yes",flagLines:"Versus.magic.Retaliate=no",secondaryPercent,secondaryFlagLines:"Versus.magic.Retaliate=yes"});
    assert.deepEqual(r.observed,{multiplier:1,behavior:{forceFire:true,retaliate:false,passiveAcquire:true}});
    assert.deepEqual(r.secondaryObserved,{multiplier:secondaryPercent/100,behavior:{forceFire:secondaryPercent>0,retaliate:true,passiveAcquire:secondaryPercent>2}});
    assert.deepEqual(firing(r),[mode==="retaliate"?"Reply":"Measure"]);
    assert.equal(r.after.target,500-(mode==="retaliate"?30*secondaryPercent/100:100));
    assert.equal(r.after.probe,mode==="retaliate"?480:500);record("secondary permission",r);
 }
 for(const edition of ["none","extended-169"]){
    const r=await run({edition,mode:"retaliate",percent:1,secondaryPercent:100});
    assert.deepEqual(r.observed,{multiplier:0.01,behavior:{forceFire:true,retaliate:false,passiveAcquire:false}});
    assert.deepEqual(r.secondaryObserved,{multiplier:1,behavior:{forceFire:true,retaliate:true,passiveAcquire:true}});
    assert.deepEqual(r.shots.map((s:any)=>s.name),["Signal","Reply"]);assert.equal(r.after.target,470);assert.equal(r.after.probe,480);record("ordinary array secondary",r);
 }
 for(const mode of ["passive","retaliate"] as const){
    const cfg={edition:"none",phobosEdition:"0.4.0.2",mode,percent:0,custom:"yes",flagLines:"Versus.magic."+flags[mode]+"=yes"};
    const a=await run(cfg),b=await run({...cfg,flagsFirst:true});
    assert.equal(a.trace.length,a.after.tick);assert.deepEqual(a.trace,b.trace);assert.equal(a.hash,b.hash);
    for(const r of [a,b]){assert.deepEqual(firing(r),["Measure"]);assert.equal(r.after.target,500);record("independent Phobos profile",r);}
    matched+=a.trace.length;
 }
 for(const mode of modes){
    const r=await run({mode,percent:0,custom:"no"});assert.deepEqual(r.observed,{multiplier:0,behavior:{forceFire:false,retaliate:false,passiveAcquire:false}});
    assert.deepEqual(firing(r),[]);assert.equal(r.after.target,500);assert.equal(r.after.probe,mode==="retaliate"?480:500);record("all disabled",r);
 }
 for(const allow of ["yes","no"]){
    const r=await run({mode:"force",percent:100,custom:allow,targetFriendly:true,flagLines:"Versus.magic.ForceFire="+allow});
    assert.deepEqual(r.observed,{multiplier:1,behavior:{forceFire:allow==="yes",retaliate:true,passiveAcquire:true}});
    assert.deepEqual(firing(r),allow==="yes"?["Measure"]:[]);assert.equal(r.after.target,allow==="yes"?400:500);record("friendly force",r);
 }
 for(const mode of ["force","ordinary"]){
    const r=await run({mode,percent:0,custom:"yes",flagLines:"Versus.magic.PassiveAcquire=yes",observeTaskPath:true});
    assert.equal(r.explicitCommandValid,false);assert.deepEqual(r.firstCommandTasks.map((t:any)=>t.type),["MoveTask"]);
    assert.deepEqual(firing(r),["Measure"]);assert.equal(r.shotPaths.length,1);assert(r.shotPaths[0].tick>11);
    assert.equal(r.shots[0].tick,r.shotPaths[0].tick);assert.equal(r.shotPaths[0].path[0].type,"MoveTask");
    const child=r.shotPaths[0].path[0].children.find((t:any)=>t.type==="AttackTask");
    assert.equal(child.options.passive,true);assert.equal(child.options.force??false,false);assert.equal(child.options.holdGround,true);
    assert.equal(r.after.target,500);record("later passive obstacle shot",r);
 }
 for(const secondaryRetaliate of ["yes","no"]){
    const r=await run({mode:"retaliate",percent:100,custom:"yes",flagLines:"Versus.magic.Retaliate=yes",secondaryPercent:100,secondaryFlagLines:"Versus.magic.Retaliate="+secondaryRetaliate});
    assert.deepEqual(r.shots.map((s:any)=>s.name),["Signal","Measure"]);assert.equal(r.after.target,400);record("eligible primary retained",r);
 }
 assert.deepEqual(errors,[]);console.log("PASS",browser.version(),count,"actual battle cases",matched,"matched tick hashes, no external requests or sockets");
}finally{await browser.close();}
