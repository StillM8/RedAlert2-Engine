import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {UnwarpCase} from "@/test/helpers/NpatchUnwarpGuard";
import {PointerType} from "@/engine/type/PointerType";
import {OrderType} from "@/game/order/OrderType";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-unwarp-guard.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    const origin="http://127.0.0.1:4475";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runUnwarpGuard==="function");
    const cases:UnwarpCase[]=[{},{infantry:true},{allied:true},{selectClick:true},{stock:true},{enemy:true},
        {plainCtrl:true},{plainAlt:true},{minimap:true},{normal:true},{noClick:true}];
    let clicked:any;
    for(const cfg of cases){
        const r=await page.evaluate(c=>(window as any).runUnwarpGuard(c),cfg);
        assert.equal(r.before.active,!cfg.normal);assert.equal(r.before.invulnerable,false);
        assert.deepEqual(r.before.at,[23,22]);assert.deepEqual(r.earlyShots,[]);
        const qualified=!(cfg.stock||cfg.enemy||cfg.plainCtrl||cfg.plainAlt||cfg.minimap||cfg.normal);
        if(qualified){
            assert(r.friendly);assert(r.teleports.length>0);
            assert.equal(r.pointer,PointerType.Guard);assert.equal(r.accepted,!cfg.noClick);
            assert.deepEqual(r.selectedAfter,[r.actorId]);
            assert.deepEqual(r.earlyOrders,[]);assert.deepEqual(r.rawShots,[]);
            assert(r.afterRaw.active);assert.equal(r.afterRaw.hp,r.before.hp);
            assert(!r.expired.active);assert.equal(r.settledPointer,PointerType.Guard);
            assert(r.settledAccepted);assert.deepEqual(r.settledOrders,[OrderType.GuardArea]);
        }else if(cfg.normal){
            assert.equal(r.pointer,PointerType.Guard);assert.deepEqual(r.earlyOrders,[OrderType.GuardArea]);
        }else{
            assert.notEqual(r.pointer,PointerType.Guard);assert.deepEqual(r.earlyOrders,[]);
            assert.deepEqual(r.rawShots,[]);assert.equal(r.afterRaw.hp,r.before.hp);
        }
        if(Object.keys(cfg).length===0)clicked=r;
        if(cfg.noClick){assert.equal(r.afterClick.hash,clicked.afterClick.hash);assert.equal(r.afterRaw.hash,clicked.afterRaw.hash);assert.deepEqual(r.hashes,clicked.hashes);}
        console.log(JSON.stringify({cfg,pointer:r.pointer,accepted:r.accepted,before:r.before,earlyOrders:r.earlyOrders,afterRaw:r.afterRaw,settledPointer:r.settledPointer,settledOrders:r.settledOrders}));
    }
    assert.deepEqual(errors,[]);console.log(cases.length+" offline #169 B28 teleport/order/cursor cases; clicked vs untouched hashes identical; no page errors, resources, or sockets");
}finally{await browser.close();}
