import {chromium} from "playwright";
import assert from "node:assert/strict";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-tech-aircraft-heal.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const body=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4483";
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runTechAircraftHeal==="function");
    let paired=0;
    for(const mode of ["ordinary","cap","stock","unowned","no-grant","zero-amount","fractional-frames","no-frames","no-amount","multi"]){
        const [r,repeated]=await page.evaluate(m=>[(window as any).runTechAircraftHeal(m,m==="ordinary"),(window as any).runTechAircraftHeal(m)],mode);
        assert.deepEqual(r.trace,repeated.trace);paired+=r.trace.length;
        const initial=mode==="cap"?195:100;
        assert.equal(r.origin.country,"Civilian");assert(r.origin.neutral&&r.origin.passive);assert.equal(r.origin.techLevel,-1);
        assert.equal(r.origin.grant,mode!=="no-grant");assert.equal(r.origin.unitRepair,false);assert.equal(r.origin.garrison,false);
        assert(r.actualAircraft&&r.missileFlag&&r.missileTrait&&r.allIndependent);
        assert.deepEqual(r.type,[1,1,7,1]);assert.deepEqual(r.before.hp,[initial,100,100,100]);assert.equal(r.before.zones[0],1);
        assert.equal(r.before.airY,256);assert.equal(r.pointer,89);
        assert(r.trace.every((t:any)=>t.credits.every((c:number)=>c===1000)&&t.alive.every(Boolean)&&t.hp.slice(1).every((h:number)=>h===100)));
        if(mode==="unowned"){
            assert.deepEqual(r.captured,[]);assert.deepEqual(r.destroyed,[]);assert.deepEqual(r.orders,[]);assert.equal(r.engConsumed,false);
            assert.equal(r.after.owner,"@@NEUTRAL@@");assert.equal(r.after.sourceAlive,true);
        }else{
            assert.deepEqual(r.orders,[{type:7,id:r.ids.shop}]);assert.deepEqual(r.captured,[{tick:50,old:"@@NEUTRAL@@",now:"Blue",id:r.ids.shop}]);
            assert.equal(r.engConsumed,true);assert.equal(r.capture.owner,"Blue");assert.equal(r.capture.tick,51);
            assert.equal(r.capture.zones[0],1);assert.deepEqual(r.capture.hp,[initial,100,100,100]);assert.equal(r.during.grants,mode==="multi"?2:mode==="no-grant"?0:1);
            assert.deepEqual(r.destroyed,[{tick:83,id:r.ids.shop}]);assert.deepEqual(r.shots,[83]);assert.equal(r.loss.sourceAlive,false);assert.equal(r.loss.tick,84);
            assert.deepEqual(r.after.hp,r.loss.hp);
        }
        const positive=mode==="ordinary"||mode==="cap",expected=mode==="cap"?200:positive?128:100;
        const pulses=mode==="cap"?[[56,200]]:positive?[[56,107],[63,114],[70,121],[77,128]]:[];
        assert.deepEqual(r.health.map((e:any)=>[e.tick,e.hp]),pulses);
        assert(r.health.every((e:any)=>e.id===r.ids.air&&e.owner==="Blue"&&e.shopOwner==="Blue"&&e.shopAlive&&e.zone===1));
        assert.deepEqual(r.during.hp,[expected,100,100,100]);assert.deepEqual(r.after.hp,[expected,100,100,100]);
        if(mode==="ordinary")assert.deepEqual(r.checkpoints,[
            {stage:"in-flight active grant",tick:57,accepted:false,restoreStage:"world",error:"Cannot restore world state: object 4 ownership is unresolved",unchanged:true},
            {stage:"settled after provider loss",tick:119,accepted:false,restoreStage:"world",error:"Cannot restore world state: object 4 ownership is unresolved",unchanged:true}]);
        console.log(JSON.stringify({mode,capture:r.captured,destroyed:r.destroyed,health:r.health,before:r.before,during:r.during,after:r.after,checkpoints:r.checkpoints}));
    }
    assert.deepEqual(errors,[]);
    console.log("10 offline Chromium captured-tech aircraft cases, "+paired+" matching complete repeated ticks; 2 existing strict atomic rejections; no external resources sockets or page errors");
}finally{await browser.close();}
