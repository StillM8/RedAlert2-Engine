import {chromium} from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-protection-penetration.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountProtectionPenetration==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountProtectionPenetration(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readProtectionPenetration());
    const events=()=>page.evaluate(()=>(window as any).protectionPenetrationEvents());
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const trace=(n:number)=>page.evaluate(x=>(window as any).protectionPenetrationTrace(x),n);
    const airborne=()=>page.evaluate(()=>(window as any).protectionWaitAirborne());
    const impact=()=>page.evaluate(()=>(window as any).protectionWaitImpact());
    const protect=(kind:string)=>press(kind==="force"?"Activate Force Shield":"Activate Iron Curtain");
    const hit=()=>press("Shoot target and wait impact");
    const matrix:any[]=[];
    for(const [cfg,penetrates] of [
        [{protection:"iron",iron:"yes"},true],
        [{protection:"iron",iron:"no",force:"yes"},false],
        [{protection:"iron"},false],
        [{protection:"force",iron:"yes"},true],
        [{protection:"force",iron:"yes",force:"no"},false],
        [{protection:"force",iron:"no",force:"yes"},true],
        [{protection:"force",iron:"yes",force:"invalid"},true],
        [{protection:"force"},false],
        [{protection:"iron",iron:"yes",stock:true},false],
        [{protection:"force",force:"yes",stock:true,npatch:true},false],
        [{protection:"iron",iron:"yes",npatch:true},true],
        [{protection:"iron",iron:"yes",verses:0},false],
    ] as const){
        await mount(cfg);await protect(cfg.protection);const before=await read(),i=cfg.protection==="force"?1:0;
        assert.equal(before.active[i],true);assert.equal(before.protection[i].source,i?"force-shield":"iron-curtain");
        await hit();const after=await read(),e=await events();
        assert.equal(e.shots.length,1);assert.equal(e.impacts.length,1);assert.equal(after.hp[i],penetrates?460:500);
        assert.equal(after.active[i],true);assert.equal(after.protection[i].source,before.protection[i].source);
        if(penetrates)assert.equal(e.impacts[0].animation,"HITFX");matrix.push({cfg,before,after,events:e});
    }
    await mount({protection:"none",iron:"yes",force:"yes"});await hit();const unprotected=await read();assert.deepEqual(unprotected.hp,[460,500,500]);assert.deepEqual(unprotected.active,[false,false,false]);
    const area:any[]=[];
    for(const [iron,force,hp] of [["yes","no",[460,500,460]],["no","yes",[500,460,460]]] as const){
        await mount({protection:"both",iron,force,area:true});await protect("iron");await protect("force");assert.deepEqual((await read()).active,[true,true,false]);
        await hit();const after=await read();assert.deepEqual(after.hp,hp);assert.deepEqual(after.active,[true,true,false]);area.push({iron,force,after});
    }
    const effectRows:any[]=[];
    for(const [cfg,index,hp,n] of [
        [{iron:"yes",protection:"iron",effects:"blocked"},0,460,0],
        [{iron:"no",protection:"iron",effects:"allowed"},0,500,1],
        [{iron:"yes",force:"no",protection:"force",effects:"allowed"},1,500,1],
    ] as const){
        await mount(cfg);await protect(cfg.protection);await hit();const after=await read();
        assert.equal(after.hp[index],hp);assert.equal(after.effects[index],n);assert.equal(after.active[index],true);effectRows.push({cfg,after});
    }
    await mount({iron:"yes",protection:"iron",mindControl:true});await protect("iron");await press("Mind control target");const mc=(await trace(30))[29];
    assert.ok((await events()).shots.some((s:any)=>s.name==="Control"));assert.equal(mc.owners[0],"Guard");assert.equal(mc.linked[0],false);assert.equal(mc.hp[0],500);
    await mount({protection:"force",force:"yes",verses:0});await protect("force");await hit();const zeroForce=await read();assert.equal((await events()).shots.length,1);assert.equal(zeroForce.hp[1],500);assert.equal(zeroForce.active[1],true);
    await mount({protection:"none",iron:"yes",force:"yes",shield:true});assert.equal((await read()).shield[0],80);await hit();const shield=await read();
    assert.equal(shield.hp[0],500);assert.equal(shield.shield[0],40);
    await mount({protection:"iron",iron:"yes",shield:true});await protect("iron");await hit();const combined=await read();
    assert.equal(combined.hp[0],500);assert.equal(combined.shield[0],80);assert.equal(combined.active[0],true);
    const checkpoints:any[]=[];
    for(const kind of ["iron","force"]){
        const i=kind==="force"?1:0;
        await mount({protection:kind,iron:"yes",force:"yes",delay:true,duration:150});await protect(kind);await press("Shoot target");
        const first=await airborne();assert.equal(first.active[i],true);assert.equal(first.hp[i],500);
        await press("Save battle");const rows=await trace(100);assert.ok(rows.some((s:any)=>s.hp[i]===460));
        assert.ok(rows.filter((s:any)=>s.hp[i]===460).every((s:any)=>s.active[i]===true));
        assert.deepEqual(rows[99].inFlight,[]);assert.equal(rows[99].hp[i],460);
        await press("Load fresh battle");assert.deepEqual(await read(),first);assert.deepEqual(await trace(100),rows);checkpoints.push({kind,first,last:rows[99]});
    }
    await mount({protection:"iron",iron:"no",delay:true,duration:12});await protect("iron");await press("Shoot target");const expiring=await airborne();
    assert.equal(expiring.active[0],true);assert.equal(expiring.hp[0],500);await press("Save battle");const expiry=await trace(60);
    assert.ok(expiry.some((s:any)=>!s.active[0]&&s.hp[0]===500));assert.equal(expiry[59].hp[0],460);assert.equal(expiry[59].active[0],false);
    await press("Load fresh battle");assert.deepEqual(await read(),expiring);assert.deepEqual(await trace(60),expiry);
    const late:any[]=[];
    for(const kind of ["iron","force"]){
        const i=kind==="force"?1:0;await mount({protection:kind,iron:"no",force:"no",delay:true});await press("Shoot target");const before=await airborne();
        assert.equal(before.active[i],false);await protect(kind);const protectedInFlight=await read();assert.equal(protectedInFlight.active[i],true);assert.equal(protectedInFlight.inFlight.length,1);
        const after=await impact();assert.equal(after.active[i],true);assert.equal(after.hp[i],500);late.push({kind,before,protectedInFlight,after});
    }
    const lethal:any[]=[];
    for(const kind of ["iron","force"]){
        const i=kind==="force"?1:0;await mount({protection:kind,iron:"yes",force:"yes",damage:600});await protect(kind);
        assert.equal((await read()).active[i],true);await hit();const after=await read();
        assert.equal(after.hp[i],0);assert.equal(after.destroyed[i],true);assert.equal(after.present[i],false);lethal.push({kind,after});
    }
    await mount({protection:"force",iron:"yes",force:"no",damage:600});await protect("force");await hit();const blockedLethal=await read();
    assert.equal(blockedLethal.hp[1],500);assert.equal(blockedLethal.destroyed[1],false);assert.equal(blockedLethal.present[1],true);
    await page.evaluate(()=>(window as any).closeProtectionPenetration());assert.deepEqual(errors,[]);
    console.log("PASS: 30 authored offline Chromium campaigns: real Iron Curtain/Force Shield player launches, independent flags/fallback, exact body damage and lethal/zero-verses controls, mixed area, stock/profile, named effects and MC separate, conservative named-shield controls, actual late protection/expiry and strict live-protection airborne saves. No external requests or page errors.",browser.version(),JSON.stringify({matrix,unprotected,area,effectRows,mc,zeroForce,shield,combined,checkpoints,expiring,expiry:expiry[59],late,lethal,blockedLethal}));
}finally{await browser.close();}
