import assert from "node:assert/strict";
import {chromium} from "playwright";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-fake-building.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const code=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await ctx.route("**/*",r=>{
        const u=new URL(r.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:code});
        if(u.origin===origin&&u.pathname==="/fake")return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored Ares Fake building selection</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return r.abort();
    });
    await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/fake");await page.waitForFunction(()=>typeof(window as any).runFakeBuildingCases==="function");
    const results=await page.evaluate(()=>(window as any).runFakeBuildingCases());
    const rasters:string[]=[];
    assert.deepEqual(Object.keys(results),["ordinary","fake-reveal","fake-hidden"]);
    for(const [mode,r] of Object.entries(results) as [string,any][]){
        assert.equal(r.fullOverlay,true);assert.equal(r.discovered.length,1);assert.equal(r.infiltration.length,1);
        for(const stage of [r.initial,r.afterDiscovery,r.afterSpy]){
            const {owner,ally,observer,enemy,enemyHover,ownerAgain}=stage.labels;
            assert.equal(stage.present&&stage.spawned&&stage.owned&&!stage.disposed&&!stage.destroyed,true);
            assert.equal(stage.hp,300);assert.equal(stage.primary,true);
            assert.equal(owner.name,"Real facility");assert.equal(ally.name,"Real facility");assert.equal(observer.name,"Real facility");
            assert.equal(enemy.name,stage.reveal?"Real facility":"Covered facility");
            assert.equal(owner.label,r.fake?"TXT_FAKE":null);assert.equal(ally.label,r.fake?"TXT_FAKE":null);
            assert.equal(enemy.label,r.fake&&stage.reveal?"TXT_FAKE":null);
            assert.equal(owner.sprite,true);assert.equal(ally.sprite,true);
            assert.equal(observer.sprite,!r.fake);assert.equal(enemy.sprite,r.fake&&stage.reveal);
            assert.equal(enemyHover.sprite,false);
            assert.equal(typeof owner.canvasHash,"string");assert.equal(owner.canvasHash,ally.canvasHash);
            assert.equal(owner.canvasHash,ownerAgain.canvasHash);
            if(r.fake&&stage.reveal)assert.equal(enemy.canvasHash,owner.canvasHash);
            else assert.equal(enemy.canvasHash,null);
            assert.ok(Object.values(stage.labels).every((x:any)=>x.presentationOnly));
        }
        assert.equal(r.initial.reveal,false);assert.equal(r.afterDiscovery.reveal,false);assert.equal(r.afterSpy.reveal,r.reveal);
        assert.equal(r.alliance.hostile.sprite,false);assert.equal(r.alliance.restored.sprite,true);
        rasters.push(r.initial.labels.owner.canvasHash);
        console.log("PASS actual authored Fake",mode,{discovery:r.discovered[0].tick,infiltration:r.infiltration[0],ownerRaster:r.initial.labels.owner.canvasHash,
            enemyBefore:r.afterDiscovery.labels.enemy,enemyAfter:r.afterSpy.labels.enemy});
    }
    assert.notEqual(rasters[0],rasters[1]);assert.equal(rasters[1],rasters[2]);assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"actual selected-building status canvas and authorized tooltip disclosure; no unexpected network or page errors");
}finally{await browser.close();}
