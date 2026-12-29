import {chromium} from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-disguise-speed.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
function maxStep(rows:any[],subject="spy",seen?:boolean){
    const steps=rows.slice(1).map((s,i)=>({d:Math.hypot(s[subject].pos[0]-rows[i][subject].pos[0],s[subject].pos[2]-rows[i][subject].pos[2]),seen:s[subject].detected}));
    return Math.max(...steps.filter(s=>seen===undefined||s.seen===seen).map(s=>s.d));
}
const close=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-7,actual+" != "+expected);
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountDisguiseSpeed==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountDisguiseSpeed(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readDisguiseSpeed());
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const trace=(n:number)=>page.evaluate(x=>(window as any).disguiseSpeedTrace(x),n);
    const moved=(pos:number[])=>page.evaluate(p=>(window as any).disguiseSpeedMoved(p),pos);
    const clear=()=>page.evaluate(()=>(window as any).disguiseSpeedUntilClear());
    const rows:any[]=[];
    for(const [cfg,speed] of [
        [{tag:"yes",defaultLook:"FAST"},30],[{tag:"yes",defaultLook:"SLOW"},7],
        [{tag:"yes",stock:true,defaultLook:"FAST"},15],[{tag:"no",defaultLook:"FAST"},15],
        [{defaultLook:"SLOW"},15],[{tag:"invalid",defaultLook:"FAST"},15],
    ] as const){
        await mount(cfg);const before=await read();await press("Move spy");const motion=await trace(35),after=motion[34];
        close(maxStep(motion),speed);assert.equal(after.spy.trueSpeed,before.spy.trueSpeed);
        assert.equal(after.spy.appearance,cfg.defaultLook);assert.equal(after.spy.owner,"Lead");
        rows.push({cfg,before,after,maxStep:maxStep(motion)});
    }
    await mount({tag:"yes",defaultLook:"FAST",detector:true});const first=await read();assert.equal(first.spy.detected,false);
    await press("Move spy");const checked=await trace(70),detectIndex=checked.findIndex((s:any)=>s.spy.detected);
    assert.ok(detectIndex>0);assert.equal(checked[detectIndex].spy.active,true);assert.equal(checked[detectIndex].spy.appearance,"FAST");
    close(maxStep(checked,"spy",false),30);close(maxStep(checked,"spy",true),30);
    await mount({tag:"yes",defaultLook:"FAST"});await press("Copy slow enemy");const copied=await read();assert.equal(copied.spy.appearanceOwner,"Guard");
    await press("Move spy");const slow=await trace(30);close(maxStep(slow),7);await press("Remove disguise");const removed=await clear();
    assert.equal(removed.spy.hp,500);assert.equal(removed.spy.appearance,null);assert.ok(removed.spy.taskTypes.includes("move"));
    const normal=await trace(35);close(maxStep(normal),15);
    await mount({tag:"yes"});const terrain=await read();assert.equal(terrain.mirage.appearance,"PROP");assert.equal(terrain.mirage.baseSpeed,terrain.mirage.trueSpeed);
    await press("Move terrain mirage");const mirage=(await trace(80))[79];assert.equal(mirage.mirage.baseSpeed,terrain.mirage.trueSpeed);assert.notDeepEqual(mirage.mirage.pos,terrain.mirage.pos);
    await mount({tag:"yes",defaultLook:"SLOW"});await press("Copy fast enemy");await press("Move spy");const fast=await trace(35);
    assert.equal(fast[34].spy.appearanceOwner,"Guard");close(maxStep(fast),30);
    await mount({tag:"yes",defaultLook:"STILL"});const zero=await read();assert.equal(zero.spy.baseSpeed,0);
    await press("Move spy");assert.deepEqual((await trace(35))[34].spy.pos,zero.spy.pos);await press("Remove disguise");const zeroClear=await clear();
    close(zeroClear.spy.baseSpeed,zero.spy.trueSpeed);await press("Move spy");const zeroResume=await trace(35);close(maxStep(zeroResume),15);
    await mount({tag:"yes",defaultLook:"SLOW",speedMultiplier:0.5});const modifier=await read();assert.equal(modifier.spy.aresSpeed,0.5);
    await press("Move spy");const reduced=await trace(35);close(maxStep(reduced),3);
    await press("Remove disguise");const modifierClear=await clear();assert.equal(modifierClear.spy.aresSpeed,0.5);const trueReduced=await trace(35);close(maxStep(trueReduced),7);
    await mount({tag:"yes",defaultLook:"FAST",detector:true});const start=await read();await press("Move spy");const checkpoint=await moved(start.spy.pos);
    assert.equal(checkpoint.spy.active,true);assert.equal(checkpoint.spy.detected,false);await press("Save battle");
    const seen=await trace(35);assert.ok(seen.some((s:any)=>s.spy.detected));assert.ok(seen.every((s:any)=>s.spy.active));
    await press("Remove disguise");const afterSeen=await trace(60);assert.ok(afterSeen.some((s:any)=>!s.spy.active));assert.equal(afterSeen[59].spy.baseSpeed,afterSeen[59].spy.trueSpeed);
    await press("Load fresh battle");assert.deepEqual(await read(),checkpoint);assert.deepEqual(await trace(35),seen);await press("Remove disguise");assert.deepEqual(await trace(60),afterSeen);
    await mount({tag:"yes",defaultLook:"FAST"});await press("Copy slow enemy");await press("Move spy");const copiedCheckpoint=(await trace(20))[19];
    assert.equal(copiedCheckpoint.spy.appearanceOwner,"Guard");assert.ok(copiedCheckpoint.spy.taskTypes.includes("move"));await press("Save battle");
    const slowRows=await trace(40);await press("Remove disguise");const clearRows=await trace(55),clearCheckpoint=clearRows[54];
    assert.equal(clearCheckpoint.spy.active,false);assert.equal(clearCheckpoint.spy.baseSpeed,clearCheckpoint.spy.trueSpeed);
    await press("Load fresh battle");assert.deepEqual(await read(),copiedCheckpoint);assert.deepEqual(await trace(40),slowRows);
    await press("Remove disguise");assert.deepEqual(await trace(55),clearRows);await press("Save battle");
    await press("Copy fast enemy order");const recopied=await trace(35);assert.equal(recopied[34].spy.appearance,"FAST");
    await press("Move recovered spy");const resumed=await trace(50);
    await press("Load fresh battle");assert.deepEqual(await read(),clearCheckpoint);await press("Copy fast enemy order");assert.deepEqual(await trace(35),recopied);
    await press("Move recovered spy");assert.deepEqual(await trace(50),resumed);
    await page.evaluate(()=>(window as any).closeDisguiseSpeed());assert.deepEqual(errors,[]);
    console.log("PASS: 14 authored offline Chromium campaigns: actual disguise-speed measured motion, real detection without logical removal, slow/fast copy, clear/zero speed, stock/false, terrain fallback, Ares modifier and two strict movement checkpoints with successive restore. No external requests or page errors.",browser.version(),JSON.stringify({rows,detection:{first,detectIndex,tick:checked[detectIndex].tick,before:maxStep(checked,"spy",false),after:maxStep(checked,"spy",true)},copied,removed,slowStep:maxStep(slow),normalStep:maxStep(normal),terrain,mirage,fastStep:maxStep(fast),zero,zeroClear,modifier,modifierClear,reduced:maxStep(reduced),trueReduced:maxStep(trueReduced),checkpoint,afterDetection:afterSeen[59],copiedCheckpoint,clearCheckpoint,resumed:resumed[49]}));
}finally{await browser.close();}
