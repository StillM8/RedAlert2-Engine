import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {OrganicCostOptions} from "../src/test/helpers/NpatchOrganicFactoryCost";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-organic-factory-cost.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runOrganicFactoryCost==="function");
    const cases:[OrganicCostOptions,number,number][]=[
        [{plants:1},120,120],[{plants:2},60,72],[{plants:0},240,200],
        [{plants:1,sellPlant:true},120,120],[{plants:1,multiplier:0.5},180,120],
    ];
    for(const edition of ["extended-169","none"] as const){
        for(const [o,steel,infantry] of cases){
            const r=await page.evaluate(o=>(window as any).runOrganicFactoryCost(o),{...o,edition});
            const organ=edition==="extended-169"?240:steel,prices=[organ,steel],refunds=prices.map(v=>v/2);
            assert.deepEqual(r.initialQuote,prices);assert.deepEqual(r.initialTooltip,["ORGAN\n$"+organ,"STEEL\n$"+steel]);assert.equal(r.initialInfantry,infantry);
            assert.deepEqual(r.prices,[{name:"ORGAN",cost:organ},{name:"STEEL",cost:steel}]);assert.deepEqual(r.committedPrices,r.prices);assert.deepEqual(r.restoredPrices,r.prices);
            assert.deepEqual(r.laterQuote,o.sellPlant?[240,240]:prices);assert.deepEqual(r.laterTooltip,o.sellPlant?["ORGAN\n$240","STEEL\n$240"]:r.initialTooltip);
            assert.equal(r.laterInfantry,o.sellPlant?200:infantry);assert.equal(r.plantRefund,o.sellPlant?50:0);assert.equal(r.paid,organ+steel);
            assert.deepEqual(r.purchaseValues,prices);assert.deepEqual(r.refundable,refunds);assert.deepEqual(r.produced.map((p:any)=>p.value),prices);
            assert.equal(new Set(r.produced.map((p:any)=>p.id)).size,2);assert.deepEqual(r.sales.map((s:any)=>s.refund),refunds);
            assert.deepEqual(r.sales.map((s:any)=>s.id),r.produced.map((p:any)=>p.id));assert(r.sales.every((s:any)=>s.slotFree&&s.at.join()===s.dockPosition.join()));
            assert(r.queueEmpty&&r.depotRemains);
            console.log(JSON.stringify({edition,o,...r}));
        }
    }
    assert.deepEqual(errors,[]);console.log("10 offline Chromium actual organic purchase/refund matches passed; no page errors, sockets or external requests");
} finally{await browser.close();}
