import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-prepromoted-cameo.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    const origin="http://127.0.0.1:4478";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runPrepromotedCameo==="function");
    for(const stock of [false,true])for(const spyBonus of [false,true]){
        const r=await page.evaluate(([s,b])=>(window as any).runPrepromotedCameo(s,b),[stock,spyBonus]);
        assert.equal(r.browser,true);assert.equal(r.paid,450);assert.equal(r.produced.length,6);
        assert.deepEqual(r.produced.map((u:any)=>u.value),[75,75,75,75,75,75]);
        assert.deepEqual(r.ranks,[1,spyBonus?1:0,0,1,0,0]);
        assert.deepEqual(r.produced.map((u:any)=>u.rank),r.ranks);
        const initial=stock?[true,false,true,true,false,true]:[true,false,false,true,false,false];
        const expected=initial.map((alt,i)=>spyBonus&&i===1?true:alt);
        const check=(items:any[],alt:boolean[])=>{
            assert.deepEqual(items.map(i=>i.alternate),alt);
            assert.deepEqual(items.map(i=>i.pixel),alt.map((v,i)=>2*i+1+Number(v)));
            assert(items.every(i=>i.visible&&i.builtMesh));
        };
        check(r.initial,initial);
        if(spyBonus)check(r.infiltrated,expected);
        for(const update of r.updates)check(update,expected);
        console.log(JSON.stringify({stock,spyBonus,ranks:r.ranks,paid:r.paid,initial:r.initial,final:r.final}));
    }
    assert.deepEqual(errors,[]);
    console.log("4 offline #169/stock cameo scenarios, 24 actual paid deliveries and generated SHP mesh selections; no page errors, resources or sockets");
}finally{await browser.close();}
