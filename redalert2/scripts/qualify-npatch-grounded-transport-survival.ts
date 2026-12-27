import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {runGroundedTransport,GroundedTransportOptions} from "@/test/helpers/NpatchGroundedTransportSurvival";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-grounded-transport-survival.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4466";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runGroundedTransport==="function");
    const cases:GroundedTransportOptions[]=[{},{edition:"none"},{fly:true},{fly:true,edition:"none"},{explode:true},{fly:true,explode:true},
        {chance:0},{chance:100},{fly:true,chance:100},{crashable:false},{deathWeapon:true},{blocked:true}];
    for(const cfg of cases){
        const r:ReturnType<typeof runGroundedTransport>=await page.evaluate(c=>(window as any).runGroundedTransport(c),cfg);
        const ordinaryGroundEscape=(cfg.edition??"extended-169")==="extended-169"&&cfg.chance===undefined&&!cfg.explode&&!cfg.blocked;
        const survive=cfg.chance===100||ordinaryGroundEscape;
        assert.equal(r.boarded.host.zone,0);assert.equal(r.boarded.host.alt,0);assert.equal(r.boarded.hold.length,2);
        assert(r.boarded.riders.every(x=>!x.dead&&!x.spawned&&x.limbo&&!x.inMap));
        assert.equal(r.death.host.dead,true);assert.deepEqual(r.death.hold,[]);assert.deepEqual(r.after.hold,[]);
        if(cfg.fly){assert.equal(r.before.host.zone,1);assert(r.before.host.alt>0);assert(r.crash?.host.crashing);
            assert.equal(r.events.filter(e=>e.kind==="crash").length,1);
            if(cfg.chance!==100)assert.deepEqual(r.crash?.hold,r.boarded.hold);
            assert.equal(r.death.host.zone,0);assert.equal(r.death.host.crashing,true);
        }else{assert.equal(r.before.host.zone,0);assert.equal(r.before.host.alt,0);assert.equal(r.crash,undefined);}
        if(cfg.blocked){assert.equal(r.blockers.length,8);assert(r.escapeTiles.every(rows=>rows.every(x=>!x.passable||x.occupants.length)));}
        if(survive){
            assert.deepEqual(r.after.owned,[true,true]);assert(r.after.riders.every(x=>!x.dead&&x.spawned&&!x.limbo&&x.inMap&&x.canonical));
            const spawns=r.events.filter(e=>e.kind==="spawn");assert.deepEqual(spawns.map(e=>e.id),r.boarded.hold);
            if(ordinaryGroundEscape){
                assert.equal(r.death.host.zone,0);assert.equal(r.death.host.alt,0);
                assert(spawns.every(e=>e.tick===r.death.tick-1&&e.host.zone===0&&e.host.alt===0));
                assert.deepEqual(r.after.riders.map(x=>[x.id,x.owner,x.hp]),r.boarded.riders.map(x=>[x.id,x.owner,x.hp]));
            }
            assert.deepEqual(r.events.filter(e=>e.kind==="leave").map(e=>e.id),[r.boarded.host.id]);
            assert.deepEqual(r.events.filter(e=>e.kind==="death").map(e=>[e.id,e.killer]),[[r.boarded.host.id,r.before.fire]]);
        }else{
            assert.deepEqual(r.after.owned,[false,false]);assert(r.after.riders.every(x=>x.dead&&!x.spawned&&!x.inMap&&!x.canonical));
            assert.deepEqual(r.events.filter(e=>e.kind==="spawn"||e.kind==="leave"),[]);
            assert.deepEqual(r.events.filter(e=>e.kind==="death").map(e=>[e.id,e.killer]),[...r.boarded.hold,r.boarded.host.id].map(id=>[id,r.before.fire]));
        }
        assert.deepEqual(r.after.ledger,{blueKilled:0,blueLost:survive?1:3,amberKilled:survive?1:3,amberLost:0});
        console.log("PASS",JSON.stringify({cfg,boarded:r.boarded.tick,before:r.before.host,crash:r.crash?.host,death:r.death.tick,
            after:r.after.riders,events:r.events.map(e=>[e.kind,e.id,e.tick,e.killer]),ledger:r.after.ledger}));
    }
    assert.deepEqual(errors,[]);console.log("12 authored offline Chromium helicopter passenger cases passed",browser.version(),"no external requests, sockets or page errors");
}finally{await browser.close();}
