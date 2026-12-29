import { chromium } from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-mind-release.browser.ts"],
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
    await page.waitForFunction(()=>typeof(window as any).mountMindRelease==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountMindRelease(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readMindRelease());
    const events=()=>page.evaluate(()=>(window as any).mindReleaseEvents());
    const press=(name:string)=>page.getByRole("button",{name,exact:true}).click();
    const rows:any[]=[];
    const capture=async(config:Record<string,unknown>)=>{
        await mount(config);await press("Capture three units");
        const state=await read();assert.deepEqual(state.controlled,[true,true,true]);
        assert.deepEqual(state.hp,[500,500,500]);return state;
    };
    for(const [config,expected] of [
        [{},[false,true,true]],[{splash:true},[false,false,true]],[{area:true},[false,false,true]],
        [{permanent:true,area:true},[true,true,true]],[{stock:true,area:true},[true,true,true]],
        [{disabled:true,area:true},[true,true,true]],[{noOwner:true,area:true},[true,true,true]],
        [{area:true,bodyVerses:0},[true,true,true]],[{area:true,bodyVerses:0,requireVerses:false},[false,false,true]],
        [{area:true,shield:true,bodyVerses:100,shieldVerses:0},[true,true,true]],
        [{area:true,shield:true,bodyVerses:0,shieldVerses:100},[false,false,true]],
        [{area:true,shield:true,bodyVerses:100,shieldVerses:0,penetrate:true},[false,false,true]],
        [{area:true,shield:true,bodyVerses:0,shieldVerses:100,penetrate:true},[true,true,true]],
        [{area:true,shield:true,bodyVerses:0,shieldVerses:0,requireVerses:false},[false,false,true]]
    ] as const){
        const start=await capture(config);await press("Release captured units");await press("Advance 60 turns");
        const end=await read();assert.deepEqual(end.controlled,expected);assert.deepEqual(end.hp,start.hp);
        assert.deepEqual(end.shield,start.shield);assert.deepEqual(end.roster,"permanent" in config?[]:end.ids.filter((_:number,i:number)=>expected[i]));
        const e=await events();assert.equal(e.releases,expected.filter(v=>!v).length);assert.ok(e.impacts>0);
        rows.push({config,after:end.controlled,linked:end.linked,roster:end.roster,events:e});
    }
    for(const [sourceChange,noEnemies,expected] of [
        ["capture",false,[false,true,true]],["capture",true,[true,true,true]],["destroy",false,[true,true,true]]
    ] as const){
        await capture({sourceChange,noEnemies,noOwner:true,delay:true});await press("Release captured units");await press("Advance a turn");
        assert.equal((await read()).shots,1);await press("Select release unit");await press("Advance a turn");assert.equal((await read()).shots,1);
        await press("Advance 60 turns");assert.deepEqual((await read()).controlled,expected);
    }
    await capture({delay:true});await press("Release captured units");await press("Advance a turn");
    const flight=await read();assert.equal(flight.shots,1);await press("Save battle");await press("Advance 60 turns");
    const released=await read();assert.deepEqual(released.controlled,[false,true,true]);
    await press("Load fresh battle");assert.deepEqual(await read(),flight);await press("Advance 60 turns");assert.deepEqual(await read(),released);
    await press("Save battle");await press("Capture the released unit again");
    await page.evaluate(()=>(window as any).advanceMindRelease(35));const recaptured=await read();
    assert.deepEqual(recaptured.controlled,[true,true,true]);assert.deepEqual(recaptured.roster,[released.ids[1],released.ids[2],released.ids[0]]);
    await press("Load fresh battle");assert.deepEqual(await read(),released);await press("Capture the released unit again");
    await page.evaluate(()=>(window as any).advanceMindRelease(35));assert.deepEqual(await read(),recaptured);
    await page.evaluate(()=>(window as any).closeMindRelease());assert.deepEqual(errors,[]);
    console.log("PASS: 18 authored Chromium campaigns, actual capture/release/recapture, zero damage direct/splash/area, armor and shield gates, permanent and profile controls, captured or removed firer, strict mid- and post-release fresh saves, no external requests or page errors.",browser.version(),JSON.stringify({rows,flight,released,recaptured}));
}finally{await browser.close();}
