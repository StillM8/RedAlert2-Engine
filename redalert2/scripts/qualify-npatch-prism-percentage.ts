import { chromium } from "playwright";
import assert from "node:assert/strict";
import type { PrismCase, PrismInput } from "../src/test/helpers/NpatchPrismPercentage";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-prism-percentage.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(), browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const url=new URL(r.request().url());
        if(url.origin!==origin){errors.push("external");return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        if(url.pathname!=="/"){errors.push("unrecognized path");return r.abort();}
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runPrismPercentage==="function");
    const cases:[PrismCase,number,number][]=[
        ["retained-base",1.5,100],["retained-mod",1.25,90],["late-override",0.75,70],["map-override",2,120],["explicit-zero",0,40],
        ["unset",1,80],["no-provider",1.5,40],["ares-override",1.5,40],["boundary",1.5,100],["out-of-range",1.5,40],
    ];
    for(const edition of ["extended-169","none"] as const)for(const [kind,modifier,damage] of cases){
        const opts:PrismInput={edition,kind};const r=await page.evaluate(o=>(window as any).runPrismPercentage(o),opts);
        assert.equal(r.modifier,modifier);assert.deepEqual([r.height,r.delay,r.duration],[37,31,9]);assert.equal(r.baseDamage,40);
        assert.equal(r.edgeModifier,kind==="no-provider"?null:kind==="ares-override"?0.6:modifier);
        assert.equal(r.initial,1000);assert.equal(r.pre.hp,1000);assert.equal(r.pre.beams,0);assert(r.first.tick>r.pre.tick);
        assert.equal(r.first.hp,1000-(edition==="none"?40:damage));assert.equal(r.settled,r.first.hp);assert.notEqual(r.master,r.target);
        if(kind==="no-provider"||kind==="out-of-range"){
            if(kind==="no-provider")assert.equal(r.provider,null);else assert(r.provider!==null);
            assert.deepEqual(r.beams,[]);
        }else{
            assert(r.provider!==null&&r.provider!==r.master&&r.provider!==r.target);assert.equal(r.beams.length,1);
            const b=r.beams[0];assert(b.tick>=r.pre.tick&&b.tick<r.first.tick);assert.deepEqual([b.source,b.target,b.rof],[r.provider,r.master,31]);
        }
        console.log(JSON.stringify({opts,...r}));
    }
    assert.deepEqual(errors,[]);console.log("20 isolated Chromium authored prism scenarios passed; no page errors, sockets or external requests");
}finally{await browser.close();}
