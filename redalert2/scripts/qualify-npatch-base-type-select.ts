import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-base-type-select.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const sorted=(a:number[])=>a.slice().sort((x,y)=>x-y);
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    const origin="http://127.0.0.1:4480";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runBaseTypeSelect==="function");
    for(const stock of [false,true])for(const hudRoute of [false,true]){
        const r=await page.evaluate(([s,h])=>(window as any).runBaseTypeSelect(s,h),[stock,hudRoute]),{ids}=r;
        assert.equal(r.browser,true);assert.equal(r.genuine.mcvBase,true);assert.equal(r.genuine.mcvDeploy,"YARD");
        assert.equal(r.genuine.yardUndeploy,"MOBILE");assert.equal(r.genuine.yardFactory,true);assert.equal(r.genuine.owned,true);
        assert.equal(ids.mcv.length,4);assert.equal(ids.yards.length,3);
        const visibleMcv=ids.mcv.filter((id:number)=>r.genuine.visible.includes(id)),visibleYard=ids.yards.filter((id:number)=>r.genuine.visible.includes(id));
        assert.equal(visibleMcv.length,3);assert.equal(visibleYard.length,2);
        assert.deepEqual(r.orders,[]);assert.equal(r.queued,false);
        for(const s of [r.mcv,r.yard,r.mixed,r.ordinary,r.portable,r.factories,r.authored,r.bothSeeds]){
            assert(s.sameProjection&&s.restoredSelectionHash);assert.equal(s.updates.length,2);
            assert(!s.second.some((id:number)=>ids.foreign.includes(id)||ids.others.includes(id)));
            assert.deepEqual(sorted(s.firstBadges),sorted(s.first));assert.deepEqual(sorted(s.secondBadges),sorted(s.second));
            assert.deepEqual(sorted(s.selectedEvents),sorted(s.second.filter((id:number)=>!s.initial.includes(id))));
        }
        assert.deepEqual(r.mcv.initial,[ids.mcv[0]]);assert.deepEqual(r.yard.initial,[ids.yards[0]]);
        assert.deepEqual(r.mixed.initial,[ids.mcv[0],ids.ordinary[0]]);
        assert.deepEqual(r.bothSeeds.initial,[ids.mcv[0],ids.mcv[2]]);
        assert.deepEqual(r.ordinary.first,ids.ordinary.slice(0,2));assert.deepEqual(r.ordinary.second,ids.ordinary);
        assert.deepEqual(r.portable.second,ids.portable);assert.deepEqual(r.authored.second,ids.authored);
        assert.deepEqual(r.factories.second,stock?ids.factories.slice(0,1):ids.factories);
        const actual=[r.mcv.first,r.mcv.second,r.yard.first,r.yard.second,r.mixed.first,r.mixed.second,r.bothSeeds.second].map(sorted);
        const expected=[stock?visibleMcv:r.mcv.initial,stock?ids.mcv:r.mcv.initial,stock?visibleYard:r.yard.initial,
            stock?ids.yards:r.yard.initial,[...(stock?visibleMcv:r.mcv.initial),...ids.ordinary.slice(0,2)],
            [...(stock?ids.mcv:r.mcv.initial),...ids.ordinary],stock?ids.mcv:r.bothSeeds.initial].map(sorted);
        assert.deepEqual(actual,expected);
        if(!stock)for(const s of [r.mcv,r.yard,r.bothSeeds]){assert.deepEqual(s.uiChanges,[]);assert(s.sameHash);}
        console.log(JSON.stringify(r));
    }
    assert.deepEqual(errors,[]);
    console.log("4 offline Chromium #169/stock × Type Select hotkey/command bar; 32 genuine selection subscenarios and model/event/projection controls; no external resources, sockets or page errors");
}finally{await browser.close();}
