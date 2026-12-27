import assert from "node:assert/strict";
import {chromium} from "playwright";
const origin="http://127.0.0.1:4000";
const result=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-initial-payload-entry-limits.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!result.success)throw Error(result.logs.map(l=>l.message).join("\n"));
const code=await result.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await ctx.route("**/*",route=>{
        const url=new URL(route.request().url());
        if(url.origin===origin&&url.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:code});
        if(url.origin===origin&&url.pathname==="/payload")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored initial cargo</title><script type="module" src="/bundle.js"></script>'});
        errors.push(url.toString());return route.abort();
    });
    await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/payload");await page.waitForFunction(()=>typeof(window as any).runInitialPayloadEntryLimits==="function");
    const data=await page.evaluate(()=>(window as any).runInitialPayloadEntryLimits());
    const rw=["RIDER","RIDER"],rrr=["RIDER","RIDER","RIDER"],r=["RIDER"];
    const expected:Record<string,[string[],boolean,boolean,boolean|null]>={
        unrestricted:[rw,true,false,true],"allow-only":[rw,false,true,false],
        disallowed:[rw,false,true,false],overcapacity:[rrr,false,false,true],
        oversize:[[],false,true,null],"size-occupied":[r,false,true,true],
        "filtered-overcapacity":[rrr,false,false,false],"filtered-oversize":[[],false,true,null],
        "filtered-size-occupied":[r,false,true,false],"filtered-seat":[rw,false,true,false],
        "mixed-types":[["RIDER","CART","WORKER"],false,false,false],"invalid-types":[rw,false,true,false],
        "no-manual-enter":[rw,false,false,false],none:[[],true,true,null],
    };
    assert.equal(data.length,Object.keys(expected).length);
    assert.equal(new Set(data.map((x:any)=>x.mode)).size,data.length);
    const ids=(items:any[])=>items.map(u=>u.id).sort((a,b)=>a-b);
    for(const x of data){
        const [cargo,rider,worker,reentry]=expected[x.mode];
        assert.equal(x.hostileVisible,true);assert.equal(x.hostileAfter.spawned,true);
        assert.equal(x.hostileAfter.owner,"Amber");assert.equal(x.hostileAfter.boarded,false);
        assert.equal(x.credits,900);assert.deepEqual(x.initial.map((u:any)=>u.name),cargo);
        assert.deepEqual(x.paidAtBirth.map((u:any)=>u.name),cargo);assert.deepEqual(x.paidCargo,x.paidAtBirth);
        assert.deepEqual(ids(x.initialOwned.filter((u:any)=>u.limbo)),ids(x.initial));
        assert.equal(x.initialOwnedIds.length,cargo.filter(n=>n==="RIDER").length+1);
        assert.deepEqual([x.riderBoarded,x.workerBoarded],[rider,worker]);
        assert.deepEqual(x.afterRider.slice(0,x.initial.length),x.initial);
        assert.deepEqual(x.afterWorker.map((u:any)=>u.name),[...cargo,...(rider?["RIDER"]:[]),...(worker?["WORKER"]:[])]);
        const all=[...x.initial,...x.paidAtBirth];
        assert.equal(new Set(ids(all)).size,all.length);
        assert.ok(all.every(u=>u.owner==="Blue"&&u.owned&&u.limbo&&!u.spawned&&!u.inWorld));
        assert.deepEqual(ids(x.paidOwned.filter((u:any)=>u.limbo)),ids([...x.afterWorker,...x.paidCargo]));
        assert.deepEqual(x.afterUnload,[]);
        assert.deepEqual(x.unloaded.map((u:any)=>u.id),x.paidCargo.map((u:any)=>u.id));
        assert.deepEqual(x.unloaded.map((u:any)=>u.name),cargo);
        assert.ok(x.unloaded.every((u:any)=>u.owner==="Blue"&&u.live&&!u.limbo&&u.tile.every(Number.isFinite)));
        assert.deepEqual(ids(x.settledOwned.filter((u:any)=>u.limbo)),ids(x.afterWorker));
        assert.deepEqual(ids(x.settledOwned),ids(x.paidOwned));
        assert.equal(x.reentry?.boarded??null,reentry);
        if(x.reentry)assert.ok(x.reentry.owner==="Blue"&&x.reentry.live);
        console.log("PASS actual authored cargo",x.mode,{placed:cargo,paid:x.paidCargo.map((u:any)=>u.id),credits:x.credits,unloaded:x.unloaded.map((u:any)=>u.tile),reentry,hostileBoarded:x.hostileAfter.boarded});
    }
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"14 authored placed/paid initial-payload worlds, physical capacity, manual/hostile admission and actual unload/re-entry; no unexpected requests or page errors");
}finally{await browser.close();}
