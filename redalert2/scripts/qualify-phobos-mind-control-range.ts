import { chromium } from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-mind-control-range.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{
        const url=new URL(r.request().url());
        if(url.origin!==origin){errors.push("external");return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});
    });
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);
    await page.waitForFunction(()=>typeof(window as any).mountControlRange==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountControlRange(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readControlRange());
    const events=()=>page.evaluate(()=>(window as any).controlRangeEvents());
    const press=(name:string)=>page.getByRole("button",{name,exact:true}).click();
    const trace=(n:number)=>page.evaluate(x=>(window as any).controlRangeTrace(x),n);
    const rows:any[]=[];
    for(const [cfg,stay] of [
        [{limit:"3"},false],[{stock:true,limit:"3"},true],[{limit:"0"},true],[{limit:"-1"},true],
        [{limit:"oops"},true],[{victimLimit:"1"},true],[{limit:"3",permanent:true},true],
    ] as const){
        await mount(cfg);await press("Capture first victim");const before=await read();
        assert.equal(before.controlled[0],true);assert.equal(before.distances[0],768);
        await press("Move captured vehicle beyond range");const frames=await trace(90),end=frames[89];
        assert.ok(end.distances[0]>768);assert.equal(end.controlled[0],stay);
        assert.equal(end.linked[0],stay&&!("permanent" in cfg));assert.equal(end.roster.includes(end.ids[0]),stay&&!("permanent"in cfg));
        const e=await events();assert.equal(e.released.length,stay?0:1);if(!stay)assert.ok(e.released[0].distance>768);
        rows.push({cfg,before:before.controlled,after:end.controlled,distances:end.distances,events:e});
    }
    await mount({limit:"3"});await press("Capture first victim");await press("Capture second victim");
    await press("Move controller away");const multi=(await trace(100))[99];
    assert.deepEqual(multi.tiles[0],[20,25]);assert.deepEqual(multi.controlled,[false,true,false]);assert.deepEqual(multi.roster,[multi.ids[1]]);
    await mount({limit:"3.5"});await press("Capture first victim");await press("Move victim inside fractional range");
    const fractional=(await trace(80))[79];assert.deepEqual(fractional.tiles[1],[22,23]);assert.ok(fractional.distances[0]>768&&fractional.distances[0]<896);
    assert.equal(fractional.linked[0],true);await press("Move victim outside fractional range");assert.equal((await trace(80))[79].linked[0],false);
    await mount({limit:"2"});await press("Capture distant victim");const caught=await read();assert.equal(caught.linked[2],true);
    await press("Stop controller");const outside=await read();assert.equal(outside.controlled[2],false);
    const outsideEvents=await events();assert.equal(outsideEvents.captured.length,1);assert.equal(outsideEvents.released.length,1);
    assert.ok(outsideEvents.released[0].tick>outsideEvents.captured[0].tick);
    await mount({limit:"3",single:true});await press("Capture first victim");await press("Move captured vehicle beyond range");
    assert.deepEqual((await trace(75))[74].roster,[]);await press("Capture second victim");
    const reused=await read();assert.deepEqual(reused.roster,[reused.ids[1]]);
    await mount({limit:"3.5",foot:true});await press("Capture first victim");assert.equal((await read()).linked[0],true);
    await press("Move captured vehicle beyond range");assert.equal((await trace(100))[99].linked[0],false);
    const coldCases:any[]=[];
    for(const who of ["victim","controller"]){
        await mount({limit:who==="victim"?"4.5":"3"});await press("Capture first victim");await press("Capture second victim");const before=await read(),moving=who==="victim"?1:0;
        await press(who==="victim"?"Move captured vehicle deep beyond range":"Move controller away");
        let start=before;
        for(let i=0;i<20&&JSON.stringify(start.positions[moving])===JSON.stringify(before.positions[moving]);i++)start=(await trace(1))[0];
        assert.notDeepEqual(start.positions[moving],before.positions[moving]);assert.deepEqual(start.controlled,[true,true,false]);
        await press("Save battle");const rows=await trace(95);assert.deepEqual(rows[94].controlled,[false,true,false]);
        await press("Load fresh battle");assert.deepEqual(await read(),start);assert.deepEqual(await trace(95),rows);
        coldCases.push({who,start,end:rows[94]});
    }
    await mount({limit:"3",single:true});await press("Capture first victim");await press("Move captured vehicle beyond range");
    const released=(await trace(80))[79];assert.deepEqual(released.roster,[]);await press("Save battle");await press("Capture second victim");
    const after=(await trace(10))[9];assert.deepEqual(after.roster,[after.ids[1]]);
    await press("Load fresh battle");assert.deepEqual(await read(),released);await press("Capture second victim");assert.deepEqual((await trace(10))[9],after);
    await page.evaluate(()=>(window as any).closeControlRange());assert.deepEqual(errors,[]);
    console.log("PASS: 15 authored offline Chromium campaigns: actual controller/victim movement, strict equal threshold, fractional range, real beyond-limit acquisition then release, per-victim and single-slot control, permanent and stock, infantry, strict moving/post-release checkpoint continuation. No external requests or page errors.",browser.version(),JSON.stringify({rows,multi,fractional,caught,outside,outsideEvents,coldCases,released,after}));
}finally{await browser.close();}
