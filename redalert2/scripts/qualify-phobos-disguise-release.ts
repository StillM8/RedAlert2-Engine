import { chromium } from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-disguise-release.browser.ts"],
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
    await page.waitForFunction(()=>typeof(window as any).mountDisguiseRelease==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountDisguiseRelease(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readDisguiseRelease());
    const events=()=>page.evaluate(()=>(window as any).disguiseEvents());
    const press=(name:string)=>page.getByRole("button",{name,exact:true}).click();
    const advance=async(n:number)=>{await page.evaluate(x=>(window as any).advanceDisguiseRelease(x),n);return read();};
    const rows:any[]=[];
    for(const [cfg,expected] of [
        [{target:"enemy"},[true,false,true,true]],[{target:"own"},[false,true,true,true]],
        [{target:"mirage"},[true,true,false,true]],[{splash:true},[false,false,false,true]],
        [{area:true},[false,false,false,true]],[{stock:true,area:true},[true,true,true,true]],
        [{disabled:true,area:true},[true,true,true,true]],[{noOwner:true,area:true},[true,false,false,true]],
        [{noEnemies:true,area:true},[false,true,true,true]],[{area:true,bodyVerses:0},[true,true,true,true]],
        [{area:true,bodyVerses:0,requireVerses:false},[false,false,false,true]],
        [{area:true,shield:true,bodyVerses:100,shieldVerses:0},[true,true,true,true]],
        [{area:true,shield:true,bodyVerses:0,shieldVerses:100},[false,false,false,true]],
        [{area:true,shield:true,bodyVerses:100,shieldVerses:0,penetrate:true},[false,false,false,true]],
        [{area:true,shield:true,bodyVerses:0,shieldVerses:100,penetrate:true},[true,true,true,true]],
        [{area:true,shield:true,bodyVerses:0,shieldVerses:0,requireVerses:false},[false,false,false,true]],
    ] as const){
        await mount(cfg);const before=await read();assert.deepEqual(before.names,["FACE","FACE","PROP","FACE"]);
        await press("Order disguise reveal");await press("Advance to the impact");
        const end=await read();assert.deepEqual(end.active,expected);assert.deepEqual(end.hp,before.hp);assert.deepEqual(end.shields,before.shields);
        const e=await events();assert.equal(e.impacts,1);assert.deepEqual(e.reveals.slice().sort((a:number,b:number)=>a-b),end.ids.filter((_:number,i:number)=>!expected[i]).sort((a:number,b:number)=>a-b));
        rows.push({cfg,after:end.names,events:e});
    }
    await mount({target:"own"});await press("Acquire a different disguise");const copied=await read();assert.equal(copied.names[0],"MASK");assert.notEqual(copied.owners[0],"Lead");
    await press("Order disguise reveal");await press("Advance to the impact");assert.equal((await read()).names[0],null);
    await mount({area:true});await press("Order disguise reveal");await press("Advance to the impact");
    const hidden=await read();assert.deepEqual(hidden.active,[false,false,false,true]);assert.ok(hidden.cooldowns[2]>0);
    const recovery=await advance(20);assert.deepEqual(recovery.names,[null,null,"PROP","FACE"]);
    await mount({target:"mirage",delay:true});await press("Order disguise reveal");await press("Advance to fired projectile");const flight=await read();
    assert.equal(flight.shots,1);assert.deepEqual(flight.names,["FACE","FACE","PROP","FACE"]);
    await press("Save battle");const trace=[];for(let i=0;i<70;i++)trace.push(await advance(1));
    assert.ok(trace.some(t=>t.active[2]===false));assert.equal(trace[69].active[2],true);
    await press("Load fresh battle");assert.deepEqual(await read(),flight);for(const frame of trace)assert.deepEqual(await advance(1),frame);
    await mount({area:true});await press("Order disguise reveal");await press("Advance to the impact");const removed=await read();
    await press("Save battle");const post=[];for(let i=0;i<35;i++)post.push(await advance(1));
    assert.deepEqual(post[34].names,[null,null,"PROP","FACE"]);
    await press("Load fresh battle");assert.deepEqual(await read(),removed);for(const frame of post)assert.deepEqual(await advance(1),frame);
    await page.evaluate(()=>(window as any).closeDisguiseRelease());assert.deepEqual(errors,[]);
    console.log("PASS: 20 authored offline Chromium campaigns: direct/splash/area disguise removal, actual copied identity, still-vehicle recovery, armor and shield, explicit profile/house controls, 70+35 strict continuation ticks, zero external requests or page errors.",browser.version(),JSON.stringify({rows,copied,hidden,recovery,flight,removed,final:post[34]}));
}finally{await browser.close();}
