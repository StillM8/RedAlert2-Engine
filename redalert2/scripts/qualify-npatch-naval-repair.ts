import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {NavalRepairOptions,runNavalRepair} from "@/test/helpers/NpatchNavalRepair";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-naval-repair.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4465";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runNavalRepair==="function");
    const cases:NavalRepairOptions[]=[{},{explicit:true},{sub:true,explicit:true},{edition:"none"},{edition:"none",explicit:true},
        {edition:"none",sub:true,explicit:true},{organic:false},{organic:false,explicit:true},{land:true},{repair:false,explicit:true}];
    for(const cfg of cases){
        const r:ReturnType<typeof runNavalRepair>=await page.evaluate(c=>(window as any).runNavalRepair(c),cfg);
        const reject=cfg.edition!=="none"&&cfg.organic!==false&&!cfg.land&&cfg.repair!==false;
        assert.equal(r.before.hp,50);assert.equal(r.before.credits,1000);assert.equal(r.before.submerged,cfg.sub?true:null);
        assert.deepEqual(r.legal,{valid:!reject,allowed:!reject});
        if(reject){assert.equal(r.after.hp,50);assert.equal(r.after.credits,1000);assert.equal(r.after.dock,null);
            assert.equal(r.after.reserved,null);assert.deepEqual(r.after.tile,r.before.tile);assert.deepEqual(r.after.position,r.before.position);
            assert.deepEqual(r.phases,[]);assert.deepEqual(r.after.tasks,[]);assert.deepEqual(r.events,[]);
        }else if(cfg.repair===false){assert.equal(r.after.hp,50);assert.equal(r.after.credits,1000);assert.equal(r.after.dock,r.yard);
            assert.equal(r.after.occupied,true);assert.deepEqual(r.events,[]);
        }else{
            const arrival=r.phases.find(s=>s.dock===r.yard);assert(arrival&&arrival.occupied);
            assert.deepEqual(arrival.tile,arrival.berth);assert(r.phases.some(s=>s.reserved===r.yard&&!s.docked));
            assert.deepEqual(r.phases.filter((s,i)=>s.hp!==(i?r.phases[i-1].hp:r.before.hp)).map(s=>[s.hp,s.credits]),[[60,996],[70,992],[80,988],[90,984],[100,980]]);
            assert.equal(r.after.hp,100);assert.equal(r.after.credits,980);assert.equal(r.after.available,1);
            assert.deepEqual(r.events.map(e=>e.kind),["start","finish"]);
        }
        console.log("PASS",JSON.stringify({cfg,before:r.before,legal:r.legal,phases:r.phases.map(s=>[s.tick,s.hp,s.credits,s.dock,s.reserved]),after:r.after,events:r.events}));
    }
    const move=await page.evaluate(()=>(window as any).runNavalRepairThenMove());
    assert.deepEqual(move.refused.tile,move.before.tile);assert.deepEqual(move.refused.tasks,[]);assert.deepEqual(move.arrived.tile,[21,24]);
    assert.equal(move.arrived.hp,50);assert.equal(move.arrived.credits,1000);assert.equal(move.arrived.dock,null);
    assert.deepEqual(errors,[]);console.log("11 authored offline Chromium organic naval repair cases passed",browser.version(),"no external requests, sockets or page errors");
}finally{await browser.close();}
