import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {SpecialCleanupRoute} from "@/test/helpers/NpatchSpecialTargetCleanup";
import {PointerType} from "@/engine/type/PointerType";
import {OrderType} from "@/game/order/OrderType";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-special-target-cleanup.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    const origin="http://127.0.0.1:4477";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runSpecialTargetCleanup==="function");
    let n=0;
    for(const stock of [false,true]){
        const ordinary=await page.evaluate(s=>(window as any).runSpecialTargetCleanup(s,"ordinary"),stock);n++;
        assert.deepEqual(ordinary.commands,[OrderType.Move]);assert.deepEqual(ordinary.after.selection,[ordinary.van]);assert.equal(ordinary.after.preview,0);
        for(const [route,launch] of [["repair",false],["sell",false],["group",false],["repair",true],["empty-group",false]] as [SpecialCleanupRoute,boolean][]){
            const r=await page.evaluate(([s,k,l])=>(window as any).runSpecialTargetCleanup(s,k,l),[stock,route,launch]);n++;
            const {before,switched,afterClick,afterLaunch,afterTeardown}=r;
            assert.equal(before.mode,"SpecialActionMode");assert.equal(before.preview,1);assert.equal(before.children,1);
            assert.deepEqual(before.disposal,[[0,0]]);
            if(route==="empty-group"){
                assert.equal(switched.mode,"SpecialActionMode");assert.equal(switched.preview,1);assert.deepEqual(switched.disposal,[[0,0]]);
                assert.equal(switched.hash,before.hash);assert.deepEqual(switched.selection,[]);
            }else{
                assert.equal(switched.mode,route==="repair"?"RepairMode":route==="sell"?"SellMode":null);
                assert.equal(switched.preview,0);assert.equal(switched.children,0);assert.deepEqual(switched.disposal,[[1,1]]);
                assert.notEqual(switched.pointer,PointerType.Chrono);assert(r.noQueuedAction);assert(switched.armed);
                assert.equal(switched.tick,before.tick);assert.deepEqual(switched.position,before.position);assert.equal(switched.hp,before.hp);
                assert.equal(switched.hash,route==="group"?ordinary.selectedBeforeMove.hash:before.hash);
                assert.equal(afterClick.preview,0);
                if(route==="repair")assert.deepEqual(r.repairs,[r.works]);
                if(route==="sell")assert.deepEqual(r.sells,[r.works]);
                if(route==="group"){assert.deepEqual(switched.selection,[r.van]);assert.equal(r.groupLineCalls,1);assert.deepEqual(r.commands,[OrderType.Move]);}
            }
            assert.equal(r.activations.length,launch?1:0);
            if(launch){assert.deepEqual(afterLaunch.position,[26,23]);assert.deepEqual(afterLaunch.disposal,[[1,1]]);}
            assert.equal(afterTeardown.preview,0);assert.equal(afterTeardown.children,0);assert.deepEqual(afterTeardown.disposal,[[1,1]]);
            console.log(JSON.stringify({stock,route,launch,before,switched,afterLaunch,afterTeardown}));
        }
    }
    assert.deepEqual(errors,[]);
    console.log(n+" offline #169 and stock target-cleanup cases; actual HUD/key/UI/FX, no page errors, resources, or sockets");
}finally{await browser.close();}
