import assert from "node:assert/strict";
import {chromium} from "playwright";
const origin="http://127.0.0.1:4000";
const result=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-harvester-reservation.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!result.success)throw Error(result.logs.map(l=>l.message).join("\n"));
const code=await result.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await ctx.route("**/*",route=>{
        const url=new URL(route.request().url());
        if(url.origin===origin&&url.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:code});
        if(url.origin===origin&&url.pathname==="/reserve")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored ore reservation</title><script type="module" src="/bundle.js"></script>'});
        errors.push(url.toString());return route.abort();
    });
    await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/reserve");await page.waitForFunction(()=>typeof(window as any).runHarvesterReservations==="function");
    const data=await page.evaluate(()=>(window as any).runHarvesterReservations());
    assert.equal(data.single.length,8);assert.equal(data.two.length,3);
    const expected:Record<string,[number,number,number|null]>={
        "ground-default":[234,356,null],"ground-high":[58,232,null],"chrono-default":[58,97,59],
        "chrono-high":[58,97,59],"chrono-low":[59,97,59],"ground-inverse-default":[58,232,null],
        "chrono-inverse-default":[146,186,146],"chrono-inverse-high":[58,153,115],
        "chrono-default-two":[58,97,59],"chrono-high-two":[58,97,59],"chrono-low-two":[204,244,204],
    };
    for(const r of [...data.single,...data.two]){
        const key=r.mode+(r.two?"-two":"");
        assert.deepEqual([r.reserved.tick,r.paid.tick,r.jump?.after.tick??null],expected[key]);
        assert.equal(r.maxCargo,2);assert.equal(r.loaded.stored,2);assert.equal(r.unload.stored,2);
        assert.equal(r.paid.credits-r.start.credits,50);assert.equal(r.unload.credits,1000);assert.equal(r.paid.stored,0);
        assert.equal(r.paid.reserved||r.paid.farReserved||r.paid.docked||r.paid.farDocked,false);
        assert.ok(r.unload.docked&&r.unload.occupancy||r.unload.farDocked&&r.unload.farOccupancy);
        if(r.two){
            assert.equal(r.loaded.serviceDocked,true);
            if(r.mode!=="chrono-low"){
                assert.equal(r.reserved.farReserved,true);assert.equal(r.reserved.serviceDocked,true);assert.equal(r.paid.serviceDocked,true);
                assert.equal(r.unload.farDocked&&r.unload.farOccupancy,true);
                assert.deepEqual(r.paid.position,[42,31]);assert.ok(r.distance>12);
            }else{
                assert.equal(r.reserved.reserved,true);assert.equal(r.reserved.farReserved,false);
                assert.equal(r.paid.serviceDocked,false);assert.deepEqual(r.paid.position,[28,29]);
            }
        }
        console.log("PASS authored reservation",key,{reserve:r.reserved.tick,cell:r.reserved.position,jump:r.jump?.after.tick??null,paid:r.paid.tick,paidCell:r.paid.position});
    }
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"11 authored ore deliveries, reservation/default/override/real occupied dock and separate teleport bound; no unexpected requests or errors");
}finally{await browser.close();}
