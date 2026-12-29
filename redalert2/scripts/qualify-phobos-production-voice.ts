import assert from "node:assert/strict";
import { chromium } from "playwright";
import { productionVoiceCases } from "../src/test/helpers/PhobosProductionVoice";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-production-voice.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/creation-voice")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored Phobos Paid Creation Voice</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/creation-voice");await page.waitForFunction(()=>typeof(window as any).runProductionVoices==="function");
    const results=await page.evaluate(()=>(window as any).runProductionVoices());
    assert.deepEqual(Object.keys(results),[...productionVoiceCases]);
    for(const mode of productionVoiceCases){
        const r=results[mode];
        assert.equal(r.reentered,mode==="unlimbo");
        assert.deepEqual(r.initial,{scoutCount:1,events:0,sounds:0});
        assert.deepEqual(r.credits,[800,900]);
        assert.deepEqual(r.counts,[mode==="clone"?3:2,1,1]);
        assert.deepEqual(r.events.map((e:any)=>[e.owner,e.name,e.price,e.spawned]),[
            ["Blue","SCOUT",100,true],...(mode==="clone"?[["Blue","SCOUT",100,true]]:[]),
            ["Amber","SCOUT",100,true],["Blue","PLAIN",100,true]]);
        assert.deepEqual(r.events.map((e:any)=>e.paid),mode==="clone"?[true,false,true,true]:[true,true,true]);
        const global=mode==="global"||mode==="vehicle-global",custom=mode!=="stock"&&mode!=="no-voice";
        const wanted=custom?r.events.filter((e:any,i:number)=>e.name==="SCOUT"&&(mode!=="clone"||i!==1))
            .flatMap((e:any)=>(global?["Blue","Amber"]:[e.owner]).map(listener=>({
                listener,channel:"Effect",id:"AuthoredCreationCue",tick:e.tick}))):[];
        assert.deepEqual(r.sounds,wanted);
    }
    assert.deepEqual(errors,[]);
    console.log("PASS ten authored Phobos paid infantry/vehicle creation voices and clone/transport exclusions",JSON.stringify(results));
}finally{await browser.close();}
