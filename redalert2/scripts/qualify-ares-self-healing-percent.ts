import assert from "node:assert/strict";
import {chromium} from "playwright";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-self-healing-percent.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const code=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await ctx.route("**/*",r=>{
        const u=new URL(r.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:code});
        if(u.origin===origin&&u.pathname==="/percent")return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored healing percent caps</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return r.abort();
    });
    await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/percent");await page.waitForFunction(()=>typeof(window as any).runSelfHealingPercent==="function");
    const data=await page.evaluate(()=>(window as any).runSelfHealingPercent());
    assert.equal(Object.keys(data).length,14);
    for(const [a,b,expected] of [
        ["sharedFraction","sharedPercent",[121,121]],["rankFraction","rankPercent",[121,111]],
        ["missing","malformed",[132,124]],["zeroPercent","zeroFraction",[100,100]],
        ["negativePercent","negativeFraction",[100,100]],["overPercent","overFraction",[200,200]]
    ] as const){
        assert.deepEqual(data[a],data[b]);assert.deepEqual(data[a].final,expected);
    }
    assert.deepEqual(data.sharedPercent.max,{rookie:.6,veteran:.6,elite:.6});
    assert.deepEqual(data.rankPercent.max,{rookie:.5,veteran:.6,elite:.55});
    assert.deepEqual(data.rankPercent.ranks,[1,2]);
    assert.deepEqual(data.rookie.max,{rookie:.6,veteran:.5,elite:.5});assert.deepEqual(data.rookie.final,[121,121]);
    assert.deepEqual(data.invalidRank.max,{rookie:.6,veteran:.6,elite:.55});assert.deepEqual(data.invalidRank.final,[121,111]);
    const trace=(r:any)=>r.events.map((e:any)=>[e.index,e.tick,e.hp]);
    assert.deepEqual(trace(data.sharedPercent),[[0,0,108],[1,15,100],[0,90,116],[1,90,108],[0,180,121],[1,180,116],[1,270,121]]);
    assert.deepEqual(trace(data.rankPercent),[[0,0,107],[1,15,100],[0,90,114],[1,90,109],[0,180,121],[1,180,111]]);
    for(const [name,r] of Object.entries(data) as [string,any][]){
        assert.deepEqual(r.initial,[100,200]);assert.ok(r.events.some((e:any)=>e.index===1&&e.tick===15&&e.hp===100));
        console.log("PASS actual healing Max",name,{max:r.max,final:r.final,events:r.events.length});
    }
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"14 actual authored percentage/fraction cap worlds, preserved global pulse; no unexpected network or page errors");
}finally{await browser.close();}
