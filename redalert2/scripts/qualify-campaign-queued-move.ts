// Authored, asset-free ordinary ActionsApi command + active move save using
// shipping GameScreen.saveGame, browser OPFS and strict solo reconstruction.
import {chromium,type Page} from "playwright";
import assert from "node:assert/strict";
import {OrderType} from "../src/game/order/OrderType";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-ordinary-action-identity.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[];
    const origin="http://127.0.0.1:4429";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.origin);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Campaign ordinary action identity</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    async function mount(){
        const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
        p.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
        await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).mountOrdinaryActionIdentity==="function");
        await p.evaluate(()=>(window as any).mountOrdinaryActionIdentity());return p;
    }
    const step=(p:Page,n:number)=>p.evaluate(n=>(window as any).stepOrdinaryActionIdentity(n),n);
    const read=(p:Page)=>p.evaluate(()=>(window as any).readOrdinaryActionIdentity());
    const live=await mount();
    await live.getByRole("button",{name:"Select courier"}).click();await step(live,3);
    const before=await read(live);
    await live.getByRole("button",{name:"Move courier"}).click();
    const idBytes=new Uint8Array(4);new DataView(idBytes.buffer).setUint32(0,before.id,true);
    const prior=[[0,0,16,[...idBytes]]];
    assert.deepEqual(before.records,prior);
    const pending={version:2,tick:3,playerId:0,unitIds:[before.id],rx:18,ry:22};
    async function save(p:Page){
        await p.getByRole("button",{name:"Save mission"}).click();
        await p.waitForFunction(()=>!!(window as any).saved||(window as any).failure);
        return p.evaluate(()=>(window as any).saved);
    }
    const meta=await save(live);
    assert(meta.keep&&meta.world&&meta.extension&&meta.bytes>0);assert.equal(meta.manifestCount,1);
    assert.deepEqual(meta.records,prior);assert.equal(meta.tick,3);
    assert.deepEqual(meta.queued,pending);assert.deepEqual(meta.toasts,["Game saved"]);
    const cold=await mount();await cold.getByRole("button",{name:"Load mission"}).click();
    await cold.waitForFunction(()=>!!(window as any).loaded||(window as any).failure);
    assert.deepEqual(await read(cold),before);
    const rows=await step(live,35);assert.deepEqual(await step(cold,35),rows);
    const expected=[...prior,[3,0,8,[...idBytes]],[3,0,9,[OrderType.Move,2,18,0,22,0]]];
    assert.deepEqual(rows[0].records,expected);assert(rows.some((row:any)=>row.task==="MoveTask"));
    assert.deepEqual(rows.at(-1).tile,[18,22]);assert.deepEqual(rows.at(-1).records,expected);
    assert.deepEqual(rows.at(-1).selectedEvents,before.selectedEvents);
    const settled=await save(cold);assert.deepEqual(settled.queued,null);assert.deepEqual(settled.records,expected);
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
    console.log("PASS immediate queued single selected infantry move GameScreen OPFS save, fresh strict restore and 35 matching ticks",browser.version());
    console.log(JSON.stringify({meta,settled,final:rows.at(-1),matchedTicks:35,externalRequests:blocked.length,pageErrors:errors.length},null,2));
    for(const p of [live,cold]){await p.evaluate(()=>(window as any).closeOrdinaryActionIdentity());await p.close();}
}finally{await browser.close();}
