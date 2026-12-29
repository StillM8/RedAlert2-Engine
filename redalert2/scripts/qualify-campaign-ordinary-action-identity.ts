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
    const live=await mount(),before=(await step(live,3)).at(-1);
    assert.deepEqual([before.localDisplay,before.localHouse,before.localSlot,before.enemyDisplay,before.enemyHouse],["Guard","Lead",0,"Guard","Guard"]);
    await live.getByRole("button",{name:"Move courier"}).click();
    if(await live.evaluate(()=>(window as any).failure))throw Error(await live.evaluate(()=>(window as any).failure));
    const mid=(await step(live,3)).at(-1);
    assert.equal(mid.tick,6);assert.equal(mid.task,"MoveTask");assert.notDeepEqual(mid.tile,[18,22]);
    const idBytes=new Uint8Array(4);new DataView(idBytes.buffer).setUint32(0,mid.id,true);
    const expected=[[3,0,8,[...idBytes]],[3,0,9,[OrderType.Move,2,18,0,22,0]]];
    assert.deepEqual(mid.records,expected);assert.deepEqual(mid.flags,[false,false,false]);
    assert.deepEqual(mid.selectedEvents,[]);assert.equal(mid.owner,0);
    await live.getByRole("button",{name:"Save mission"}).click();
    await live.waitForFunction(()=>!!(window as any).saved||(window as any).failure);
    const meta=await live.evaluate(()=>(window as any).saved);
    assert(meta.keep&&meta.world&&meta.extension&&meta.bytes>0);assert.equal(meta.tick,6);
    assert.equal(meta.manifestCount,1);assert.equal(meta.queued,null);assert.deepEqual(meta.toasts,["Game saved"]);
    assert.deepEqual(meta.records,expected);
    const cold=await mount();await cold.getByRole("button",{name:"Load mission"}).click();
    await cold.waitForFunction(()=>!!(window as any).loaded||(window as any).failure);
    assert.deepEqual(await cold.evaluate(()=>(window as any).loaded),mid);
    const rows=await step(live,30);assert.deepEqual(await step(cold,30),rows);
    assert.deepEqual(rows.at(-1).tile,[18,22]);
    for(const p of [live,cold])await p.getByRole("button",{name:"Return courier"}).click();
    const returned=await step(live,30);assert.deepEqual(await step(cold,30),returned);
    const final=returned.at(-1);assert.deepEqual(final.tile,[19,22]);
    assert.deepEqual(final.records,[...expected,[36,0,8,[...idBytes]],[36,0,9,[OrderType.Move,2,19,0,22,0]]]);
    assert.deepEqual(final.selectedEvents,[]);assert.deepEqual(final.flags,[false,false,false]);
    assert.equal(final.owner,0);assert.deepEqual(final.roster,before.roster);
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
    console.log("PASS duplicate-Guard solo ordinary ActionsApi raw SelectUnits/OrderUnits, active tick-6 GameScreen OPFS save and 60 matching continued turns",browser.version());
    console.log(JSON.stringify({mid,meta,final,matchedTicks:60,externalRequests:blocked.length,pageErrors:errors.length},null,2));
    for(const p of [live,cold]){await p.evaluate(()=>(window as any).closeOrdinaryActionIdentity());await p.close();}
}finally{await browser.close();}
