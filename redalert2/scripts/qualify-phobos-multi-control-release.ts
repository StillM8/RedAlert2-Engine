import {chromium} from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-multi-control-release.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const changes=(rows:any[])=>rows.map(e=>[e.index,e.owned]);
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountMultiRelease==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountMultiRelease(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readMultiRelease());
    const events=()=>page.evaluate(()=>(window as any).multiReleaseEvents());
    const allowed=(i:number)=>page.evaluate(n=>(window as any).multiReleaseCanAttack(n),i);
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const trace=(n:number)=>page.evaluate(x=>(window as any).multiReleaseTrace(x),n);
    const shot=(n:number)=>page.evaluate(x=>(window as any).multiWaitShot(x),n);
    const incoming=(n:number)=>page.evaluate(x=>(window as any).multiWaitIncoming(x),n);
    const rows:any[]=[];
    for(const [cfg,release] of [
        [{release:"yes"},true],[{release:"no"},false],[{},false],[{release:"invalid"},false],[{release:"no",npatch:true},false],
    ] as const){
        await mount(cfg);await press("Fill finite roster");const full=await read(),e=await events();
        assert.deepEqual(full.roster,[2,0,3]);assert.equal(full.capacity,3);assert.equal(await allowed(1),release);
        await press("Capture second index");const after=(await trace(45))[44],final=await events();
        assert.deepEqual(after.roster,release?[0,3,1]:[2,0,3]);assert.deepEqual(after.controlled,release?[true,true,false,true,false]:full.controlled);
        assert.deepEqual(after.linked,after.controlled);assert.deepEqual(after.hp,full.hp);
        assert.equal(final.shots.length-e.shots.length,release?1:0);
        assert.deepEqual(changes(final.changes.slice(e.changes.length)),release?[[2,false],[1,true]]:[]);
        rows.push({cfg,full,after,events:final});
    }
    for(const npatch of [false,true]){
        await mount({stock:true,release:"no",npatch});await press("Fill finite roster");const e=await events();assert.equal(await allowed(1),true);
        await press("Capture second index and wait");const after=await read(),final=await events();
        assert.deepEqual(after.roster,[0,3,1]);assert.deepEqual(changes(final.changes.slice(e.changes.length)),[[1,true],[2,false]]);
        rows.push({npatch,after,events:final});
    }
    await mount({release:"yes",immune:true});await press("Fill finite roster");const eligibleBefore=await read(),eligibleEvents=await events();
    assert.equal(await allowed(4),false);await press("Try fifth index");await trace(25);assert.equal(await allowed(0),false);
    await press("Try already controlled index");await trace(25);const eligibleAfter=await read();
    assert.deepEqual(eligibleBefore.roster,eligibleAfter.roster);assert.deepEqual(await events(),eligibleEvents);
    const singleRows:any[]=[];
    for(const release of ["yes","no"]){
        await mount({release,single:true});await press("Capture initial oldest");assert.equal((await read()).capacity,1);
        await press("Capture initial second");const s=await read();assert.deepEqual(s.roster,[0]);assert.deepEqual(s.controlled,[true,false,false,false,false]);singleRows.push({release,s});
    }
    await mount({release:"yes",infinite:true});await press("Fill finite roster");await press("Capture second index and wait");await press("Capture fifth index and wait");
    const infinite=await read(),ie=await events();assert.equal(infinite.capacity,null);assert.deepEqual(infinite.roster,[2,0,3,1,4]);assert.ok(ie.changes.every((e:any)=>e.owned));
    await mount({release:"no",permanent:true});await press("Capture all permanent");const perm=await read();assert.deepEqual(perm.permanent,[true,true,true,true,true]);assert.deepEqual(perm.roster,[]);
    await mount({release:"no"});await press("Fill finite roster");assert.equal(await allowed(1),false);await press("Cleanse index zero");
    const freed=await read();assert.deepEqual(freed.roster,[2,3]);assert.equal(await allowed(1),true);await press("Capture second index and wait");
    const reused=await read();assert.deepEqual(reused.roster,[2,3,1]);assert.deepEqual(reused.hp,[500,500,500,500,500]);
    await mount({release:"yes"});await press("Fill finite roster");const checkpoint=await read();await press("Save battle");
    await press("Capture second index");const first=await trace(40),secondCheckpoint=first[39];assert.deepEqual(secondCheckpoint.roster,[0,3,1]);
    await press("Load fresh battle");assert.deepEqual(await read(),checkpoint);const e1=(await events()).changes.length;
    await press("Capture second index");assert.deepEqual(await trace(40),first);assert.deepEqual(changes((await events()).changes.slice(e1)),[[2,false],[1,true]]);
    await press("Save battle");await press("Recapture earliest released index");const second=await trace(40);assert.deepEqual(second[39].roster,[3,1,2]);
    await press("Load fresh battle");assert.deepEqual(await read(),secondCheckpoint);const e2=(await events()).changes.length;
    await press("Recapture earliest released index");assert.deepEqual(await trace(40),second);assert.deepEqual(changes((await events()).changes.slice(e2)),[[0,false],[2,true]]);
    const overlap:any[]=[];
    for(const release of ["yes","no"]){
        await mount({release,delay:true});await press("Capture first two");const before=await read(),e=await events();
        assert.deepEqual(before.roster,[2,0]);await press("Capture third index");const ONE=await shot(e.shots.length+1);
        assert.ok(ONE.incoming.some((p:any)=>p.target===3));
        await press("Try fifth index");const both=await incoming(2);assert.deepEqual(both.roster,[2,0]);assert.deepEqual(both.incoming.map((p:any)=>p.target),[3,4]);
        assert.equal((await events()).shots.length,e.shots.length+2);await press("Save battle");const rows=await trace(100),after=rows[99],ev=await events(),yes=release==="yes";
        assert.deepEqual(after.incoming,[]);assert.deepEqual(after.roster,yes?[0,3,4]:[2,0,3]);assert.deepEqual(after.controlled,yes?[true,false,false,true,true]:[true,false,true,true,false]);
        assert.deepEqual(changes(ev.changes.slice(e.changes.length)),yes?[[3,true],[2,false],[4,true]]:[[3,true]]);
        await press("Load fresh battle");assert.deepEqual(await read(),both);assert.deepEqual(await trace(100),rows);
        overlap.push({release,both,after,changes:ev.changes.slice(e.changes.length)});
    }
    await mount({release:"yes",delay:true});await press("Fill finite roster");const duplicateBefore=await events();
    await press("Capture second index");await shot(duplicateBefore.shots.length+1);await press("Capture second index");
    const duplicate=await incoming(2);assert.deepEqual(duplicate.incoming.map((p:any)=>p.target),[1,1]);assert.deepEqual(duplicate.roster,[2,0,3]);
    const dupEnd=(await trace(100))[99];assert.deepEqual(dupEnd.roster,[0,3,1]);assert.deepEqual(dupEnd.incoming,[]);
    assert.deepEqual(changes((await events()).changes.slice(duplicateBefore.changes.length)),[[2,false],[1,true]]);
    await page.evaluate(()=>(window as any).closeMultiRelease());assert.deepEqual(errors,[]);
    console.log("PASS: 17 authored offline Chromium campaigns: actual finite multi-controller full-roster eligibility and FIFO release-before-acquisition, stock/NPatch-only/single/infinite/permanent controls, immune/already-held rejection, genuine freed-slot reuse, non-ID successive strict restores and simultaneous mid-flight capture checkpoints, duplicate projectile no extra eviction. No external requests or page errors.",browser.version(),JSON.stringify({rows,eligibleBefore,eligibleAfter,singleRows,infinite,perm,freed,reused,checkpoint,secondCheckpoint,recaptured:second[39],overlap,duplicate,dupEnd}));
}finally{await browser.close();}
