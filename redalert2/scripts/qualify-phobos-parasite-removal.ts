import { chromium } from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-parasite-removal.browser.ts"],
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
    await page.waitForFunction(()=>typeof(window as any).mountParasiteRemoval==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountParasiteRemoval(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readParasiteRemoval());
    const events=()=>page.evaluate(()=>(window as any).parasiteEvents());
    const press=(name:string)=>page.getByRole("button",{name,exact:true}).click();
    const trace=(n:number)=>page.evaluate(x=>(window as any).parasiteTrace(x),n);
    const infest=async(cfg:Record<string,unknown>)=>{
        await mount(cfg);await press("Attach drone to vehicle");const state=await read();
        assert.equal(state.infested,true);assert.equal(state.moveDisabled,true);assert.equal(state.paralyzed,true);
        assert.equal(state.droneSpawned,false);assert.equal(state.hostHP,492);return state;
    };
    const rows:any[]=[];
    for(const [cfg,retain] of [
        [{remove:"yes",damage:10},false],[{remove:"yes",damage:0},false],
        [{remove:"no",damage:-20},true],[{damage:-20},false],[{damage:10},true],
        [{damage:10,remove:"no"},true],[{stock:true,damage:10,remove:"yes"},true],
        [{stock:true,damage:-20,remove:"no"},false],[{area:true,damage:10,remove:"yes"},false],
        [{area:true,damage:-20,verses:0},false],[{area:true,damage:20,verses:-100},true],
        [{area:true,damage:-20,remove:"no"},true],[{area:true,damage:-20,verses:-100},false],
        [{area:true,damage:10,remove:"yes",noOwner:true},true],
        [{area:true,damage:-20,remove:"invalid"},false],[{area:true,damage:20,remove:"invalid"},true]
    ] as const){
        await infest(cfg);await press("Order vehicle treatment");await press("Continue to treatment impact");
        const end=await read(),e=await events();
        assert.equal(e.impacts,1);assert.equal(end.infested,retain);assert.equal(end.moveDisabled,retain);
        assert.equal(end.droned,!retain);assert.equal(end.droneOwned,retain);assert.equal(e.killed,retain?0:1);
        rows.push({cfg,hp:end.hostHP,infested:end.infested,paralyzed:end.paralyzed,droneOwned:end.droneOwned,events:e});
    }
    for(const remove of ["yes","no"]){
        await infest({remove,damage:10});await press("Order vehicle treatment");await press("Continue to treatment impact");
        await press("Move treated vehicle");const frames=await trace(150);
        assert.deepEqual(frames[149].hostTile,remove==="yes"?[24,24]:[22,22]);
    }
    await infest({remove:"no",damage:-20});await press("Order vehicle treatment");await press("Continue to treatment impact");
    const healed=await read();assert.equal(healed.hostHP,500);assert.equal(healed.infested,true);assert.ok((await trace(135))[134].hostHP<500);
    const checkpoints:any[]=[];
    for(const remove of ["yes","no"]){
        await infest({remove,damage:-20,delay:true});await press("Order vehicle treatment");await press("Continue to treatment projectile");
        const flight=await read();assert.equal(flight.infested,true);assert.equal(flight.shots,1);await press("Save battle");
        const frames=await trace(145);assert.equal(frames[144].infested,remove==="no");assert.equal(frames[144].droned,remove==="yes");
        await press("Cold-load battle");assert.deepEqual(await read(),flight);assert.deepEqual(await trace(145),frames);
        checkpoints.push({remove,flight,end:frames[144]});
    }
    await infest({remove:"yes",damage:0});await press("Order vehicle treatment");await press("Continue to treatment impact");const cured=await read();
    assert.equal(cured.infested,false);assert.equal(cured.moveDisabled,false);assert.equal(cured.droned,true);
    await press("Save battle");await press("Move treated vehicle");const moved=await trace(65);assert.deepEqual(moved[64].hostTile,[24,24]);
    await press("Cold-load battle");assert.deepEqual(await read(),cured);await press("Move treated vehicle");assert.deepEqual(await trace(65),moved);
    const organicRows=[];
    for(const cfg of [{stock:true},{stock:true,npatch:true},{}]){
        await mount({...cfg,organic:true,rocker:true});await press("Attach drone to vehicle");
        const attached=await read();assert.equal(attached.tick,3);assert.equal(attached.parasiteState.damageTickCooldown,34);
        assert.equal(attached.hostHP,500);assert.equal(attached.droneSpawned,false);assert.equal(attached.moveDisabled,true);
        await trace(34);const expiry=await read();assert.equal(expiry.tick,37);assert.equal(expiry.parasiteState.damageTickCooldown,0);
        await press("Save battle");const future=await trace(76);
        assert.deepEqual(future.filter((s:any,i:number)=>s.hostHP!==(i===0?500:future[i-1].hostHP)).map((s:any)=>[s.tick,s.hostHP]),[[38,492],[75,484],[112,476]]);
        await press("Cold-load battle");assert.deepEqual(await read(),expiry);assert.deepEqual(await trace(76),future);
        organicRows.push({cfg,expiry:expiry.tick,final:future[75].tick,hp:future[75].hostHP});
    }
    await page.evaluate(()=>(window as any).closeParasiteRemoval());assert.deepEqual(errors,[]);
    console.log("PASS: 25 authored offline Chromium skirmishes; actual infestation/removal, raw damage sign and Verses, retained repair and future damage, freed movement, stock/profile/owner controls and strict 145+145+65 continuation records plus three organic expiry checkpoints with 76 matching ticks each. No external requests or page errors.",browser.version(),JSON.stringify({organicRows,rows,healed,checkpoints,cured,moved:moved[64]}));
}finally{await browser.close();}
