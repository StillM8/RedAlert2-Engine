// Asset-free immediate scripted-death checkpoint using actual shipping save,
// ReplayManager and origin-private filesystem. No Vite or external service.
import {chromium,type Page} from "playwright";
import assert from "node:assert/strict";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-pending-scripted-destroy.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[];
    const origin="http://127.0.0.1:4427";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.origin);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored scripted death test</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    async function mount(){
        const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
        p.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
        await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).mountScriptedDeath==="function");
        await p.evaluate(()=>(window as any).mountScriptedDeath());return p;
    }
    const step=(p:Page,n:number)=>p.evaluate(n=>(window as any).stepScriptedDeath(n),n);
    const read=(p:Page)=>p.evaluate(()=>(window as any).readScriptedDeath());
    const live=await mount(),before=(await step(live,3)).at(-1);
    assert.deepEqual(before.flags,[false,false,false]);assert.equal(before.doom.spawned,true);
    await live.getByRole("button",{name:"Select doomed courier"}).click();
    assert.deepEqual(await read(live),before);
    const mid=(await step(live,1)).at(-1),id=mid.doom.id;
    assert.equal(mid.tick,4);assert.deepEqual(mid.flags,[true,false,false]);assert.equal(mid.losses[0],1);
    assert.deepEqual(mid.doom,{id,type:mid.doom.type,name:"MECHANIC",destroyed:true,disposed:true,spawned:false,present:false});
    assert.equal(mid.timer.ticks,0);assert.equal(mid.pendingCount,2);assert.equal(mid.ownerProof,null);
    assert.deepEqual(mid.events,[[3,3,id],[3,5,id]]);
    assert.deepEqual(mid.proof,{version:1,tick:4,events:[[3,id,mid.doom.type,"MECHANIC",0,null,false],[5,id,mid.doom.type,"MECHANIC",0]]});
    await live.getByRole("button",{name:"Save mission"}).click();
    await live.waitForFunction(()=>!!(window as any).saved||(window as any).failure);
    const meta=await live.evaluate(()=>(window as any).saved);
    assert(meta.keep&&meta.world&&meta.extension&&meta.bytes>0);assert.equal(meta.tick,4);
    assert.equal(meta.pendingCount,2);assert.equal(meta.manifestCount,1);assert.deepEqual(meta.toasts,["Game saved"]);
    assert.deepEqual(meta.records,[[3,0,16,id]]);assert.deepEqual(meta.proof,mid.proof);
    const cold=await mount();await cold.getByRole("button",{name:"Load mission"}).click();
    await cold.waitForFunction(()=>!!(window as any).loaded||(window as any).failure);
    assert.deepEqual(await cold.evaluate(()=>(window as any).loaded),mid);
    const rows=await step(live,6);assert.deepEqual(await step(cold,6),rows);
    assert.deepEqual(rows[0].flags,[true,false,true]);assert.equal(rows[0].timer.ticks,29);
    assert.equal(rows.at(-1).timer.ticks,24);assert(rows.every((row:any)=>row.events.length===2&&row.losses[0]===1&&row.pendingCount===0));
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
    console.log("PASS authored scripted infantry destruction at tick 4 via GameScreen.saveGame, ReplayManager, OPFS and cold linked timer continuation",browser.version());
    console.log(JSON.stringify({mid,meta,firstNext:rows[0],last:rows.at(-1),matchedTicks:rows.length,externalRequests:blocked.length,pageErrors:errors.length},null,2));
    for(const p of [live,cold]){await p.evaluate(()=>(window as any).closeScriptedDeath());await p.close();}
}finally{await browser.close();}
