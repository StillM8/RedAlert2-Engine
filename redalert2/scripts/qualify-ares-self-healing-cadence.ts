import assert from "node:assert/strict";
import {chromium} from "playwright";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-self-healing-cadence.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const code=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await ctx.route("**/*",r=>{
        const u=new URL(r.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:code});
        if(u.origin===origin&&u.pathname==="/selfheal")return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored shared healing cadence</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return r.abort();
    });
    await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/selfheal");await page.waitForFunction(()=>typeof(window as any).runSelfHealingCadence==="function");
    const data=await page.evaluate(()=>(window as any).runSelfHealingCadence());
    assert.equal(data.length,11);
    for(const r of data){
        const warm=r.events.filter((e:any)=>e.index===0).map((e:any)=>[e.tick,e.hp]),
            cold=r.events.filter((e:any)=>e.index===1).map((e:any)=>[e.tick,e.hp]);
        assert.deepEqual(r.initial,[100,200]);assert.deepEqual(cold[0],[15,100]);
        if(r.mode==="disabled"||r.mode==="zero-amount"){
            assert.deepEqual(warm,[]);assert.deepEqual(cold,[[15,100]]);assert.deepEqual(r.final,[100,100]);
        }else if(r.mode==="zero-rate"){
            assert.deepEqual(warm,Array.from({length:20},(_,i)=>[i,105+i*5]));
            assert.deepEqual(cold.slice(1),Array.from({length:20},(_,i)=>[16+i,105+i*5]));assert.deepEqual(r.final,[200,200]);
        }else if(r.mode==="cap"){
            assert.deepEqual(warm,[[0,108],[90,116],[180,121]]);assert.deepEqual(cold,[[15,100],[90,108],[180,116],[270,121]]);
            assert.deepEqual(r.final,[121,121]);
        }else if(r.mode==="rank"){
            assert.deepEqual(r.ranks,[1,2]);assert.deepEqual(warm,[[0,107],[90,114],[180,121]]);
            assert.deepEqual(cold,[[15,100],[90,109],[180,118],[270,127]]);
        }else{
            assert.deepEqual(warm,[[0,105],[90,110],[180,115],[270,120]]);
            if(r.mode==="delay-through-pulse"||r.mode==="delay-after-boundary"){
                assert.deepEqual(cold,[[15,100],[180,105],[270,110]]);assert.deepEqual(r.final,[120,110]);
            }else{
                assert.deepEqual(cold,[[15,100],[90,105],[180,110],[270,115]]);assert.deepEqual(r.final,[120,115]);
            }
        }
        console.log("PASS authored self-healing",r.mode,{first:warm,cold,final:r.final});
    }
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"11 authored shared-frame heal schedules; no unexpected requests or page errors");
}finally{await browser.close();}
