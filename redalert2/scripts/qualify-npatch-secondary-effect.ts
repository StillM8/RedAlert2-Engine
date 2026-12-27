import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {SecondaryEffectOptions} from "../src/test/helpers/NpatchSecondaryDeathEffect";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-secondary-effect.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runSecondaryEffect==="function");
    const cases:SecondaryEffectOptions[]=[];
    for(const edition of ["extended-169","none"] as const){
        for(const slot of ["primary","secondary"] as const){cases.push({edition,slot},{edition,slot,explodes:true});}
        cases.push({edition,normal:true},{edition,enemyKills:true});
    }
    cases.push({named:false},{named:"AbsentFixtureEffect"});
    for(const o of cases){
        const r=await page.evaluate(o=>(window as any).runSecondaryEffect(o),o);
        const self=!o.normal&&!o.enemyKills,area=self&&(!!o.explodes||((o.edition??"extended-169")==="extended-169"&&o.named===undefined));
        assert.deepEqual(r.selection,{name:"TRIGGER",type:o.slot==="primary"?0:1});
        assert(r.before.present);assert.equal(r.before.armedDeath,o.explodes?"AREA_EFFECT":null);
        assert.equal(r.before.witnessHP,100);assert.equal(r.before.targetHP,100);assert.equal(r.after.dead,!o.normal);assert.equal(r.after.present,!!o.normal);
        assert.equal(r.after.witnessHP,area?60:100);assert.equal(r.after.targetHP,area?60:o.normal?95:100);
        if(area){
            assert.deepEqual(r.after.events.map((e:any)=>e.event),["fire","destroy"]);assert.equal(r.after.events[0].name,"AREA_EFFECT");assert.equal(r.after.events[0].tick,r.after.events[1].tick);
            assert.deepEqual(r.after.impacts,[{tick:r.after.events[0].tick,wh:"AREAWH",cell:[23,22]}]);
        }else if(o.normal){
            assert.deepEqual(r.after.events.map((e:any)=>e.event),["fire"]);assert.equal(r.after.impacts.length,1);assert.equal(r.after.impacts[0].wh,"DAMAGE");assert.equal(r.after.events[0].name,"TRIGGER");
        }else{assert.deepEqual(r.after.events.map((e:any)=>e.event),["destroy"]);assert.deepEqual(r.after.impacts,[]);}
        if(!o.normal){assert.equal(r.after.events.at(-1).calledBySelf,self);assert.equal(r.after.events.at(-1).weapon,self?"TRIGGER":"ENEMY_HIT");}
        console.log(JSON.stringify({o,...r}));
    }
    const r=await page.evaluate(()=>(window as any).rebindSecondaryEffect());
    assert.equal(r.pre.tick,48);assert(!r.pre.dead);assert.deepEqual(r.pre.impacts,[]);assert(r.post.dead);assert.equal(r.post.witnessHP,60);assert.equal(r.post.targetHP,60);
    assert.deepEqual(r.post.impacts,[{tick:54,wh:"AREAWH",cell:[23,22]}]);assert(r.equal);assert.equal(r.compared,60);
    console.log(JSON.stringify({rebind:r}));
    assert.deepEqual(errors,[]);console.log("15 offline Chromium authored secondary-effect scenarios passed, including 60 strict continuation hashes; no page errors, sockets or external requests");
}finally{await browser.close();}
