import { chromium } from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-default-disguise.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountDefaultDisguise==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountDefaultDisguise(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readDefaultDisguise());
    const events=()=>page.evaluate(()=>(window as any).defaultDisguiseEvents());
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const trace=(n:number)=>page.evaluate(x=>(window as any).defaultDisguiseTrace(x),n);
    const rows:any[]=[],paid:any[]=[];
    for(const [cfg,own,enemy,other] of [
        [{tag:"TYPEFACE",side:true},"TYPEFACE","TYPEFACE","FACE"],
        [{tag:"TYPEFACE"},"TYPEFACE","TYPEFACE","FACE"],
        [{tag:"typeface",side:true},"TYPEFACE","TYPEFACE","FACE"],
        [{side:true},"SIDEFACE","SIDENOD","FACE"],
        [{tag:"",side:true},"SIDEFACE","SIDENOD","FACE"],
        [{tag:"MISSING",side:true},"SIDEFACE","SIDENOD","FACE"],
        [{tag:"VAN",side:true},"SIDEFACE","SIDENOD","FACE"],
        [{},"FACE","FACE","FACE"],
        [{tag:"TYPEFACE",stock:true,side:true},"SIDEFACE","SIDENOD","SIDEFACE"],
    ] as const){
        await mount(cfg);const s=await read();
        assert.deepEqual([s.owned[0].type,s.owned[0].owner,s.owned[0].hp,s.owned[0].disguise,s.owned[0].disguiseOwner,s.owned[0].active],["SPY","Lead",500,own,"Lead",true]);
        assert.deepEqual([s.enemy.type,s.enemy.owner,s.enemy.hp,s.enemy.disguise,s.enemy.disguiseOwner,s.enemy.active],["SPY","Guard",500,enemy,"Guard",true]);
        assert.equal(s.other.disguise,other);assert.equal(s.mirage.disguise,"PROP");rows.push({cfg,s});
    }
    for(const [cfg,face] of [[{tag:"TYPEFACE",side:true},"TYPEFACE"],[{tag:"TYPEFACE",side:true,stock:true},"SIDEFACE"],
        [{tag:"MISSING",side:true},"SIDEFACE"],[{},"FACE"]] as const){
        await mount(cfg);const before=await read();await press("Train spy");await press("Wait for delivery");const after=await read();
        const out=after.owned[1];assert.equal(before.credits-after.credits,160);assert.equal(after.queue,null);
        assert.deepEqual([out.type,out.owner,out.hp,out.disguise,out.disguiseOwner,out.active],["SPY","Lead",500,face,"Lead",true]);
        assert.deepEqual((await events()).produced,[out.id]);paid.push({cfg,after});
    }
    await mount({tag:"TYPEFACE",side:true});await press("Move spy");const moved=await read();
    assert.deepEqual(moved.owned[0].cell,[24,20]);assert.equal(moved.owned[0].disguise,"TYPEFACE");
    await press("Copy enemy appearance");const copied=await read();assert.deepEqual([copied.owned[0].type,copied.owned[0].owner,copied.owned[0].disguise,copied.owned[0].disguiseOwner],["SPY","Lead","MODEL","Guard"]);
    await press("Move copied spy into cover");await press("Remove spy disguise");const cleared=(await trace(45))[44];
    assert.equal(cleared.owned[0].active,false);assert.equal(cleared.owned[0].hp,500);assert.equal(cleared.enemy.disguise,"TYPEFACE");
    await press("Train spy");await press("Wait for delivery");const postClear=await read();assert.deepEqual(postClear.owned.map((o:any)=>o.disguise),[null,"TYPEFACE"]);
    await mount({tag:"TYPEFACE",side:true});await press("Train spy");await press("Wait for partial payment");const queue=await read();
    assert.ok(queue.queue.spent>0&&queue.queue.spent<160);assert.equal(queue.owned.length,1);
    await press("Save battle");const qRows=await trace(180),delivered=qRows[179];assert.equal(delivered.owned.length,2);assert.equal(delivered.credits,840);
    assert.equal(delivered.owned[1].disguise,"TYPEFACE");assert.equal(delivered.queue,null);
    await press("Load fresh battle");assert.deepEqual(await read(),queue);assert.deepEqual(await trace(180),qRows);
    await mount({tag:"TYPEFACE",side:true});await press("Train spy");await press("Wait for delivery");
    await press("Copy enemy appearance");await press("Move spy to checkpoint cover");const checkpoint=await read();
    assert.deepEqual(checkpoint.owned.map((o:any)=>o.disguise),["MODEL","TYPEFACE"]);await press("Save battle");
    await press("Remove spy disguise");const first=await trace(45),revealed=first[44];assert.deepEqual(revealed.owned.map((o:any)=>o.disguise),[null,"TYPEFACE"]);
    await press("Load fresh battle");assert.deepEqual(await read(),checkpoint);await press("Remove spy disguise");assert.deepEqual(await trace(45),first);
    await press("Save battle");await press("Move revealed spy");const second=await trace(65);
    assert.equal(second[64].owned[0].active,false);assert.deepEqual(second[64].owned[0].cell,[24,23]);assert.equal(second[64].owned[1].disguise,"TYPEFACE");
    await press("Load fresh battle");assert.deepEqual(await read(),revealed);await press("Move revealed spy");assert.deepEqual(await trace(65),second);
    await page.evaluate(()=>(window as any).closeDefaultDisguise());assert.deepEqual(errors,[]);
    console.log("PASS: 16 authored offline Chromium campaigns: per-type vs side and General for both actual houses; invalid/category and stock controls; real paid infantry, actual movement/copied enemy owner and zero-damage clear, strict paid queue and copied/revealed continuations. No external requests or page errors.",browser.version(),JSON.stringify({rows,paid,moved,copied,cleared,postClear,queue,delivered,checkpoint,revealed,last:second[64]}));
}finally{await browser.close();}
