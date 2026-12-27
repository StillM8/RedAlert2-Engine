import { chromium } from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-burst-rof.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{
        const url=new URL(r.request().url());
        if(url.origin!==origin){errors.push("external");return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});
    });
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);
    await page.waitForFunction(()=>typeof(window as any).mountBurst==="function");
    const read=()=>page.evaluate(()=>(window as any).readBurst());
    const click=(name:string)=>page.getByRole("button",{name,exact:true}).click();
    const trace=async(args:readonly any[])=>{
        const before=await page.evaluate(a=>(window as any).mountBurst(a),args);
        assert.equal(before.shots.length,0);assert.equal(before.hp,10000);
        if(args[1]==="aircraft"){
            await click("Take off");
            assert.equal((await read()).air,true);
        }
        await click("Engage target");
        const after=await read();
        assert.equal(after.shots.length,7);
        assert.equal(after.hp,9993);
        return {
            shots:after.shots, intervals:after.shots.slice(1).map((s:any,i:number)=>s.tick-after.shots[i].tick),
            hp:after.hp,rank:after.rank,
        };
    };
    let vehicle:any;
    for(const kind of ["vehicle","infantry","building"] as const){
        const actual=await trace(["extended-169",kind,true]);
        assert.deepEqual(actual.intervals,Array(6).fill(12));
        assert.deepEqual(actual.shots.map((s:any)=>s.cooldown),Array(7).fill(12));
        assert.deepEqual(actual.shots.slice(0,5).map((s:any)=>s.left),[4,3,2,1,0]);
        if(kind==="vehicle")vehicle=actual;
        console.log("PASS ground authored ROF",JSON.stringify({kind,shots:actual.shots}));
    }
    const explicit=await trace(["none","vehicle",false,5,12,true]);
    assert.deepEqual(explicit,vehicle);
    const outside=await trace(["none","vehicle",true]);
    assert.deepEqual(outside.shots.slice(0,5).map((s:any)=>s.cooldown),[2,5,9,4,12]);
    const off=await trace(["extended-169","vehicle",false]);
    assert.deepEqual(off,outside);
    const single=await trace(["extended-169","vehicle",true,1]);
    assert.deepEqual(single.shots.map((s:any)=>s.left),Array(7).fill(0));
    assert.deepEqual(single.intervals,Array(6).fill(12));
    const flying=await trace(["extended-169","aircraft",true,3,12]);
    assert.ok(flying.shots.every((s:any)=>s.zone===1));
    assert.deepEqual(flying.shots.map((s:any)=>s.left),[2,1,0,2,1,0,2]);
    assert.deepEqual(flying.shots.map((s:any)=>s.cooldown),Array(7).fill(12));
    console.log("PASS airborne configured group",JSON.stringify(flying.shots));
    const longer=await trace(["extended-169","vehicle",true,6,12]);
    assert.deepEqual(longer.shots.slice(0,6).map((s:any)=>s.left),[5,4,3,2,1,0]);
    assert.deepEqual(longer.intervals,Array(6).fill(12));
    const alternate=await trace(["extended-169","vehicle",true,5,12,false,true]);
    assert.ok(alternate.shots.every((s:any)=>s.weapon==="TestAlternate"));
    assert.deepEqual(alternate.shots.map((s:any)=>s.cooldown),Array(7).fill(7));
    assert.deepEqual(alternate.intervals,Array(6).fill(7));
    const ranked=await trace(["extended-169","vehicle",true,5,12,false,false,true]);
    assert.equal(ranked.rank,2);
    assert.deepEqual(ranked.shots.slice(0,5).map((s:any)=>s.cooldown),[12,12,12,12,6]);
    assert.deepEqual(ranked.intervals.slice(0,5),[12,12,12,12,6]);
    console.log("PASS explicit/off/single/extended/selected/ranked controls",JSON.stringify({
        normal:outside.intervals,single:single.intervals,longer:longer.intervals,
        alternate:alternate.intervals,ranked:ranked.intervals,
    }));
    await page.evaluate(()=>(window as any).shutdownBurst());
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"11 authored burst matches; zero external requests or page errors.");
}finally{await browser.close();}
