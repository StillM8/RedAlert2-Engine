import assert from "node:assert/strict";
import { chromium } from "playwright";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-refinery-art.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/refinery")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored refinery</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/refinery");await page.waitForFunction(()=>typeof(window as any).runRefineryArt==="function");
    const results=await page.evaluate(()=>(window as any).runRefineryArt());
    const expected:Record<string,{cell:any;tile:number[];facing:number}>={stock:{cell:null,tile:[28,29],facing:270},art:{cell:{x:3,y:0},tile:[28,28],facing:315},combined:{cell:{x:3,y:0},tile:[28,28],facing:315},conflict:{cell:{x:3,y:0},tile:[28,28],facing:0},"facing-only":{cell:null,tile:[28,29],facing:90},legacy:{cell:{x:3,y:2},tile:[28,30],facing:180},invalid:{cell:{x:3,y:1},tile:[28,29],facing:270},"off-map":{cell:{x:999,y:999},tile:[28,29],facing:180}};
    for(const [mode,r] of Object.entries(results) as [string,any][]){
        assert.equal(r.start.stored,0);assert.deepEqual(r.raw,[31,25]);assert.equal(r.maxCargo,2);assert.deepEqual(r.loaded.position,[31,25]);assert.equal(r.loaded.credits,1000);assert.equal(r.orderSent,true);
        if(mode==="blocked"){
            assert.deepEqual(r.authoredCell,{x:0,y:0});assert.equal(r.unload,null);assert.equal(r.paid,null);assert.equal(r.final.stored,2);assert.equal(r.final.credits,1000);assert.equal(r.final.docked,false);assert.equal(r.final.reserved,false);
        }else{
            const want=expected[mode];assert.deepEqual(r.authoredCell,want.cell);assert.deepEqual(r.dockTile,[28,29]);assert.deepEqual(r.authoredTarget,want.cell?want.tile:null);
            assert.equal(r.facing,want.facing);assert.deepEqual(r.unload.position,want.tile);assert.equal(r.unload.facing,want.facing);
            assert.equal(r.frames,31);assert.equal(r.allDocked,true);assert.equal(r.sameTile,true);assert.equal(r.sameFacing,true);
            assert.equal(r.paid.credits-r.start.credits,50);assert.equal(r.paid.stored,0);assert.equal(r.paid.docked,false);assert.equal(r.paid.reserved,false);
            if(mode==="stock")assert.equal(r.paid.tick,232);
            if(mode==="combined")assert.deepEqual(r.service,{position:[28,29],dock:[28,29],docked:true,occupied:true,harvester:false});
        }
    }
    assert.equal(Object.keys(results).length,9);assert.deepEqual(errors,[]);
    console.log("PASS nine authored actual ore gather and unload matches, preserved service berth",JSON.stringify(results));
}finally{await browser.close();}
