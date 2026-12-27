import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {runDockedFighterRepair} from "@/test/helpers/NpatchDockedFighterRepair";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-docked-fighter-repair.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4463";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runDockedFighterRepair==="function");
    const cases=[["extended-169",false,false,"Blue"],["extended-169",false,true,"Blue"],["none",false,false,"Blue"],
        ["extended-169",true,false,"Blue"],["extended-169",false,false,"Azure"],["extended-169",false,true,"Amber"],["extended-169",false,false,"Blue",false]] as const;
    for(const cfg of cases){
        const r:ReturnType<typeof runDockedFighterRepair>=await page.evaluate(args=>(window as any).runDockedFighterRepair(...args),cfg);
        const allowed=cfg[0]==="extended-169"&&!cfg[1]&&cfg[3]!=="Amber"&&cfg[4]!==false;
        assert.equal(r.booked.weapon,"MEND");assert.equal(r.booked.contained,!cfg[1]);
        assert.equal(r.free.before.zone,0);assert.equal(r.free.before.assigned,false);
        assert.equal(r.airborne.before.zone,1);assert.equal(r.airborne.before.reserved,r.alt);
        assert.equal(r.airborne.before.assigned,false);assert(r.airborne.before.altitude>0);
        for(const control of [r.free,r.airborne]){assert.equal(control.legal.valid,false);assert.equal(control.after.hp,100);assert.deepEqual(control.shots,[]);}
        assert.equal(r.healed.before.assigned,true);assert.equal(r.healed.before.zone,0);assert.equal(r.healed.before.dock,r.alt);
        assert.equal(r.healed.legal.repairCursor,allowed);assert.equal(r.healed.legal.valid,allowed);assert.equal(r.healed.after.hp,allowed?200:100);
        assert.deepEqual(r.healed.changes.map(c=>c[1]),allowed?[125,150,175,200]:[]);
        assert.deepEqual(r.healed.impacts.map(c=>c.at),allowed?Array(4).fill(r.healed.before.tile):[]);
        assert.equal(r.healed.after.credits,r.booked.credits);assert.equal(r.full.legal.valid,false);assert.deepEqual(r.full.shots,[]);
        assert.deepEqual([r.healed.after.padHP,r.healed.after.altHP],[500,500]);
        console.log("PASS",JSON.stringify({cfg,free:r.free.before,airborne:r.airborne.before,landed:r.healed.before,after:r.healed.after,changes:r.healed.changes}));
    }
    assert.deepEqual(errors,[]);console.log("7 authored offline Chromium fighter repair cases passed",browser.version(),"no external requests, sockets or page errors");
}finally{await browser.close();}
