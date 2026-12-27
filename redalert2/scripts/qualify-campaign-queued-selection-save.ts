// Actual shipping save, ReplayManager and browser OPFS at the boundary
// before a recorded solo campaign selection reaches its next turn.
import {chromium,type Page} from "playwright";
import assert from "node:assert/strict";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-pending-owner-save.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[];
    const origin="http://127.0.0.1:4428";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.origin);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored queued selection test</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    async function mount(){
        const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
        p.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
        await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).mountPendingOwnerSave==="function");
        await p.evaluate(()=>(window as any).mountPendingOwnerSave("queued-selection","Guard",true));return p;
    }
    const step=(p:Page,n:number)=>p.evaluate(n=>(window as any).stepPendingOwner(n),n);
    const read=(p:Page)=>p.evaluate(()=>(window as any).readPendingOwner());
    const live=await mount(),before=(await step(live,3)).at(-1);
    await live.getByRole("button",{name:"Select both couriers"}).click();
    assert.deepEqual(await read(live),before);
    await live.getByRole("button",{name:"Save mission"}).click();
    await live.waitForFunction(()=>!!(window as any).saved||(window as any).failure);
    const meta=await live.evaluate(()=>(window as any).saved);
    assert(meta.keep&&meta.world&&meta.extension&&meta.bytes>0);
    assert.equal(meta.tick,3);assert.deepEqual(meta.records,[]);
    assert.equal(meta.pendingCount,0);
    assert.deepEqual(meta.queued,{version:1,tick:3,playerId:0,unitIds:[before.ids[1],before.ids[2]]});
    const cold=await mount();await cold.getByRole("button",{name:"Load mission"}).click();
    await cold.waitForFunction(()=>!!(window as any).loaded||(window as any).failure);
    assert.deepEqual(await cold.evaluate(()=>(window as any).loaded),before);
    const next=(await step(live,1)).at(-1),coldNext=(await step(cold,1)).at(-1);
    console.log("Live and cold after next turn",JSON.stringify({liveOwners:next.owners,coldOwners:coldNext.owners,liveFlags:next.flags,coldFlags:coldNext.flags,queued:meta.queued}));
    assert.deepEqual(coldNext.owners,next.owners);
    assert.deepEqual(coldNext,next);
    assert.deepEqual(next.owners,["Lead","Guard","Guard"]);
    assert.deepEqual(next.ownershipEvents,[[3,next.ids[1],0,1],[3,next.ids[2],0,1]]);
    // Save again after the restored selections execute: the queued form is
    // gone, and exactly the two canonical action records now form history.
    await cold.getByRole("button",{name:"Save mission"}).click();
    await cold.waitForFunction(()=>((window as any).saved?.tick===4)||(window as any).failure);
    const committed=await cold.evaluate(()=>(window as any).saved);
    assert.equal(committed.queued,null);assert.equal(committed.pendingCount,2);
    assert.equal(committed.manifestCount,2);
    assert.deepEqual(committed.records,[[3,0,16,next.ids[1]],[3,0,16,next.ids[2]]]);
    const again=await mount();await again.getByRole("button",{name:"Load mission"}).click();
    await again.waitForFunction(()=>!!(window as any).loaded||(window as any).failure);
    assert.deepEqual(await again.evaluate(()=>(window as any).loaded),next);
    const rows=await step(live,5);assert.deepEqual(await step(cold,5),rows);
    assert.deepEqual(await step(again,5),rows);
    assert(rows.every((row:any)=>row.followUp&&row.ownershipEvents.length===3));
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
    console.log("PASS queued solo campaign selection survives shipping checkpoint before its next turn",browser.version());
    console.log(JSON.stringify({meta,committed,next,final:rows.at(-1),externalRequests:blocked.length,pageErrors:errors.length},null,2));
    for(const p of [live,cold,again]){await p.evaluate(()=>(window as any).closePendingOwner());await p.close();}
}finally{await browser.close();}
