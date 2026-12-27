import assert from "node:assert/strict";
import {chromium} from "playwright";
const origin="http://127.0.0.1:4000";
const result=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-bounty-owner.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!result.success)throw Error(result.logs.map(l=>l.message).join("\n"));
const code=await result.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await ctx.route("**/*",route=>{
        const url=new URL(route.request().url());
        if(url.origin===origin&&url.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:code});
        if(url.origin===origin&&url.pathname==="/bounty")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored bounty owner</title><script type="module" src="/bundle.js"></script>'});
        errors.push(url.toString());return route.abort();
    });
    await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/bounty");await page.waitForFunction(()=>typeof(window as any).runAresBountyOwner==="function");
    const data=await page.evaluate(()=>(window as any).runAresBountyOwner());
    const expected:Record<string,[number,number,string|null,number]>={
        ordinary:[175,30,"Lead",75],"new-owner":[100,105,"Broker",75],
        "new-owner-enabler":[100,105,"Broker",75],"old-owner-enabler":[100,30,null,75],
        "new-owner-friendly":[100,30,null,75],"new-owner-negative":[100,0,"Broker",-50],
        "no-bounty":[100,30,null,75],"victim-country":[100,30,null,75],
        "affordable-negative":[100,10,"Broker",-20],"broker-ally":[100,30,null,75],
        "broker-break":[100,105,"Broker",75],"lead-ally":[100,105,"Broker",75],
        "victim-pay":[175,30,"Lead",75],"victim-nopay":[100,30,null,75],"victim-same":[100,30,null,75],
        "rank-rookie-zero":[100,30,null,0],"rank-veteran":[100,155,"Broker",125],"rank-elite":[100,280,"Broker",250],
        "display-off":[100,105,null,75],"source-destroyed":[175,30,"Lead",75],"source-destroyed-friendly":[175,30,"Lead",75],
    };
    assert.equal(data.length,Object.keys(expected).length);
    assert.equal(new Set(data.map((x:any)=>x.mode)).size,data.length);
    const match=(actual:any,subset:any)=>assert.deepEqual(Object.fromEntries(Object.keys(subset).map(k=>[k,actual[k]])),subset);
    for(const r of data){
        const [lead,broker,recipient,amount]=expected[r.mode];
        const transfer=!["ordinary","victim-pay","victim-nopay"].includes(r.mode);
        const targetTransfer=["victim-pay","victim-nopay","victim-same"].includes(r.mode);
        const deadSource=r.mode.startsWith("source-destroyed");
        const sourceOwner=transfer?(["new-owner-friendly","source-destroyed-friendly"].includes(r.mode)?"Guard":"Broker"):"Lead";
        match(r.before,{tick:0,source:"Lead",sourceDead:false,sourceInWorld:true,victimOwner:"Guard",victimHP:100,shots:0,brokerguard:r.mode==="broker-break",leadguard:false});
        for(const state of [r.before,r.flight,r.afterTransfer,r.beforeImpact]){
            assert.deepEqual([state.lead,state.broker,state.guard],[100,30,0]);assert.deepEqual(state.kills,[0,0,0]);assert.equal(state.victimDead,false);
        }
        match(r.flight,{tick:1,source:"Lead",shots:1,victimHP:100});
        match(r.afterTransfer,{tick:transfer?2:1,source:sourceOwner,sourceDead:deadSource,sourceInWorld:!deadSource,shots:1,victimHP:100});
        match(r.beforeImpact,{tick:16,source:sourceOwner,victimOwner:targetTransfer?"Broker":"Guard",sourceDead:deadSource,sourceInWorld:!deadSource,shots:1,victimHP:100,brokerguard:r.mode==="broker-ally",leadguard:r.mode==="lead-ally"});
        const has=(arr:any[],row:any)=>arr.some(x=>JSON.stringify(x)===JSON.stringify(row));
        if(transfer)assert.ok(has(r.changes,{tick:1,id:r.sourceId,from:"Lead",to:sourceOwner}));
        if(targetTransfer)assert.ok(has(r.changes,{tick:15,id:r.victimId,from:"Guard",to:"Broker"}));
        if(r.mode==="broker-ally")assert.ok(has(r.changes,{tick:15,alliance:["Broker","Guard"],changeType:1}));
        if(r.mode==="broker-break")assert.ok(has(r.changes,{tick:15,alliance:["Guard","Broker"],changeType:2}));
        if(r.mode==="lead-ally")assert.ok(has(r.changes,{tick:15,alliance:["Lead","Guard"],changeType:1}));
        if(r.rank!==undefined)assert.deepEqual([r.before.victimRank,r.beforeImpact.victimRank],[r.rank,r.rank]);
        if(r.mode==="new-owner-enabler"||r.mode==="old-owner-enabler")assert.deepEqual(r.enablerOwners,[r.mode==="old-owner-enabler",r.mode==="new-owner-enabler"]);
        match(r.end,{lead,broker,guard:0,victimHP:0,victimDead:true,shots:0});
        assert.deepEqual(r.end.kills,[1,0,0]);assert.deepEqual(r.end.scores,[r.mode==="lead-ally"?0:50,0,0]);
        assert.deepEqual(r.destroyed.filter((e:any)=>e.id===r.victimId),[{tick:17,id:r.victimId,source:r.sourceId,creditPlayer:"Lead"}]);
        if(deadSource)assert.ok(has(r.destroyed,{tick:1,id:r.sourceId,source:null,creditPlayer:null}));
        assert.equal(r.amount,amount);
        assert.deepEqual(r.events,recipient?[{tick:17,player:recipient,source:r.sourceId,target:r.victimId,amount}]:[]);
        console.log("PASS actual bounty owner",r.mode,{end:[lead,broker,0],recipient,amount,originalCreditPlayer:"Lead",changes:r.changes});
    }
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"21 actual authored bounty worlds with current-owner/enabler/alliance/victim controls, signed/clamped tiers and stale fallback; ordinary kill attribution retained; no unexpected requests or page errors");
}finally{await browser.close();}
