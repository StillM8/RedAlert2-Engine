import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {F04Opts} from "../src/test/helpers/NpatchF04AIPaidLandVehicle";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-ai-paid-land-limit.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const url=new URL(r.request().url());
        if(url.origin!==origin){errors.push("external");return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        if(url.pathname!=="/"){errors.push("unexpected path");return r.abort();}
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runF04PaidLandVehicle==="function");
    let worlds=0;
    const run=async(opts:F04Opts)=>{
        const r=await page.evaluate(o=>(window as any).runF04PaidLandVehicle(o),opts);worlds++;
        console.log(JSON.stringify({opts,r}));return r;
    };
    function actualPaid(r:any,n:number,h:number,bank=3000){
        const ai=r.after.births.filter(b=>b.ai),human=r.after.births.filter(b=>!b.ai);
        assert(r.botIsAi&&!r.after.aiDefeated);assert.equal(r.after.aiBuilt,n);assert.equal(r.after.humanBuilt,h);
        assert.equal(ai.length,n);assert.equal(human.length,h);
        assert(r.after.births.every(b=>b.paid===300&&b.value===300&&b.factory!==null));
        assert.equal(new Set(r.after.births.map(b=>b.id)).size,r.after.births.length);
        assert.equal(r.after.botCredits,bank-300*n);assert.equal(r.after.humanCredits,3000-300*h);
        assert.equal(r.after.botq.size,0);assert.equal(r.after.humanq.size,0);
    }
    for(const edition of ["extended-169","none"] as const)for(const limit of [1,-1])for(const limitSwitch of [undefined,false,true] as const){
        const r=await run({edition,disable:true,limitSwitch,limit,factories:2,loss:true,beforeTicks:120,afterTicks:425});
        const capped=edition==="none"||limitSwitch===true,n=capped?(limit===1?2:1):6;
        assert.equal(r.initial.aiFactories,2);assert.equal(r.after.aiFactories,2);assert.equal(r.preLoss.aiBuilt,capped?1:2);
        assert.equal(r.preLoss.aiLiving.length,capped?1:2);assert(r.preLoss.aiLiving.includes(r.lost));assert.equal(r.after.aiKills,1);
        actualPaid(r,n,1);assert.equal(r.after.aiLiving.length,n-1);assert(!r.after.aiLiving.includes(r.lost));
        assert.equal(r.after.aiLifetimeBuilt,limit<0?n:0);assert.equal(r.adds.length,n);assert.deepEqual(r.buildingOrders,[]);
    }
    for(const edition of ["extended-169","none"] as const)for(const limit of [2,-2])for(const limitSwitch of [false,true]){
        const r=await run({edition,disable:true,limitSwitch,limit,factories:2,directAdmission:true});
        const capped=edition==="none"||limitSwitch,n=capped?2:7;
        assert.deepEqual(r.decodedAdmissions.map(a=>[a.kind,a.quantity,a.size]),[[0,3,capped?2:3],[4,9,n]]);
        assert(r.decodedAdmissions.every(a=>a.spent>0&&a.spent<300));actualPaid(r,n,0);
        assert.equal(r.after.aiLiving.length,n);assert.equal(r.after.aiLifetimeBuilt,limit<0?n:0);assert.deepEqual(r.adds,[]);
        assert.equal(r.preLoss.botq.size,n);assert.deepEqual(r.after.births.filter(b=>b.ai).map(b=>b.credits),Array.from({length:n},(_,i)=>3000-(i+1)*300));
    }
    for(const edition of ["extended-169","none"] as const)for(const limitSwitch of [true,false]){
        const r=await run({edition,disable:true,limitSwitch,limit:0,factories:2});actualPaid(r,0,0);
        assert(!r.after.availableHuman.includes("HTNK"));
        if(edition==="extended-169"){assert(!r.after.availableBot.includes("HTNK"));assert.deepEqual(r.adds,[]);}
        else {assert(r.after.availableBot.includes("HTNK"));assert(r.adds.length>0);}
    }
    const opts={edition:"extended-169",limit:99,factories:2,limitSwitch:false} as const;
    const a=await run({...opts,disable:false}),b=await run({...opts,disable:true}),one=await run({...opts,factories:1,disable:true});
    assert.deepEqual(a,b);actualPaid(a,6,3);actualPaid(one,6,3);
    const first=one.after.births.filter(b=>b.ai),second=a.after.births.filter(b=>b.ai);
    assert(first[1].tick-first[0].tick>second[1].tick-second[0].tick);assert.equal(a.adds.length,second.length);assert.equal(one.adds.length,first.length);
    const route=await run({edition:"extended-169",disable:true,limitSwitch:false,limit:1,factories:2,builtAt:true,loss:true,beforeTicks:120,afterTicks:425});
    actualPaid(route,2,1);assert.deepEqual(route.preLoss.aiLiving,[route.lost]);assert.equal(route.after.aiLiving.length,1);
    assert(route.after.births.filter(b=>b.ai).every(b=>b.factoryName==="FIELD_A"));
    const no=await run({edition:"extended-169",disable:true,limitSwitch:false,limit:99,factories:2,noValid:true,powerDemand:true,powerCap:1});
    actualPaid(no,0,0);assert.deepEqual(no.after.aiPower,{power:200,drain:350,plants:1});assert.deepEqual(no.buildingOrders,[]);assert.deepEqual(no.after.availableBot,[]);
    const yes=await run({edition:"extended-169",disable:true,limitSwitch:true,limit:99,factories:2,noValid:true,powerDemand:true,powerCap:3});
    assert.deepEqual(yes.after.aiPower,{power:600,drain:350,plants:3});assert.equal(yes.after.botCredits,2600);assert.equal(yes.buildingOrders.length,2);assert.deepEqual(yes.after.births,[]);
    for(const edition of ["extended-169","none"] as const){
        const r=await run({edition,phobosEdition:"0.4.0.2",disable:true,limitSwitch:false,limit:-1,factories:2,loss:true,beforeTicks:120,afterTicks:425});
        actualPaid(r,1,1);assert.deepEqual(r.preLoss.aiLiving,[r.lost]);assert.deepEqual(r.after.aiLiving,[]);
        assert.equal(r.after.aiLifetimeBuilt,1);assert.equal(r.adds.length,1);
    }
    const morph=await run({edition:"extended-169",disable:true,limitSwitch:false,limit:-1,factories:2,conversion:true,beforeTicks:120,afterTicks:425});
    actualPaid(morph,1,1);assert.equal(morph.preLoss.policyBudget,null);assert.equal(morph.preLoss.aiBuilt,1);assert.equal(morph.preLoss.aiLifetimeBuilt,1);
    assert.equal(morph.morphEvents.length,1);const m=morph.conversionResult;
    assert.equal(m.event.from,morph.preLoss.aiLiving[0]);assert.notEqual(m.event.to,m.event.from);assert.equal(m.event.type,"ALTFORM");
    assert.equal(m.event.owner,morph.aiName);assert.equal(m.event.hp,100);assert.equal(m.event.paidValue,300);
    assert(m.registered&&m.sourceRemoved&&m.newOwner===morph.aiName);assert.equal(morph.after.aiLifetimeBuilt,1);assert.deepEqual(morph.after.aiLiving,[]);assert.equal(morph.adds.length,1);
    assert.equal(worlds,33);
    assert.deepEqual(errors,[]);
    console.log(`${worlds} actual authored Chromium paid AI land vehicle limit worlds passed; no external requests, sockets or errors`);
}finally{await browser.close();}
