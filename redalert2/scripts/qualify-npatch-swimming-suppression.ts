import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {SwimCase} from "@/test/helpers/NpatchSwimmingSuppression";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {SequenceType} from "@/game/art/SequenceType";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-swimming-suppression.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const body=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    const origin="http://127.0.0.1:4473";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runSwimmingSuppression==="function");
    const cases:SwimCase[]=[{},{fromShore:true},{stock:true},{land:true},{stock:true,land:true},
        {fearless:true},{preventScatter:true},{stock:true,preventScatter:true},{move:true},{move:true,stock:true},{move:true,preventScatter:true}];
    let move:any,control:any;
    for(const cfg of cases){
        const r=await page.evaluate(c=>(window as any).runSwimmingSuppression(c),cfg);
        assert.equal(r.before.zone,cfg.land?ZoneType.Ground:ZoneType.Water);
        assert.equal(r.before.stance,StanceType.None);
        assert.equal(r.hit.hp,280);assert.equal(r.shots.length,1);assert.equal(r.impacts.length,1);
        const prone=!!(cfg.stock||cfg.land)&&!cfg.fearless&&!cfg.preventScatter;
        assert.equal(r.hit.stance,prone?StanceType.Prone:StanceType.None);
        assert.equal(r.hit.suppressed,prone);assert.equal(r.transition,prone?SequenceType.Down:null);
        if(!cfg.land)assert.equal(r.hit.stillSequence,SequenceType.Tread);
        if(cfg.move){
            assert.equal(r.after[0].position[0]-r.hit.position[0],cfg.stock?10:20);
            if(cfg.preventScatter)control=r;
            else if(!cfg.stock)move=r;
        }
        console.log(JSON.stringify({cfg,hit:r.hit,transition:r.transition,end:r.after.at(-1)}));
    }
    assert.deepEqual(move.after.map((s:any)=>s.position),control.after.map((s:any)=>s.position));
    const repeat=await page.evaluate(()=>(window as any).runSwimmingSuppression({move:true}));
    assert.deepEqual(repeat,move);
    assert.deepEqual(errors,[]);
    console.log(cases.length+" offline #169 B69 actual damage and movement cases; 35 identical repeated tick hashes; no page errors, resources, sockets");
}finally{await browser.close();}
