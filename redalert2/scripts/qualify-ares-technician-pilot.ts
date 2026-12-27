import assert from "node:assert/strict";
import { chromium } from "playwright";
import { technicianCases } from "../src/test/helpers/AresTechnicianPilot";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-technician-pilot.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/technicians")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored Vehicle Technician</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/technicians");await page.waitForFunction(()=>typeof(window as any).runTechnicianPilots==="function");
    const results=await page.evaluate(()=>(window as any).runTechnicianPilots());
    assert.deepEqual(Object.keys(results),[...technicianCases]);
    for(const mode of technicianCases){
        const owner=mode==="blue"?"Blue":"Amber",side=mode==="blue"?"GDI":"Nod";
        const destructionOwner=mode==="captured"?"Blue":owner;
        const name=mode==="blue"||mode==="captured"?"BLUETECH":mode==="amber"?"AMBERTECH":mode==="override"?"OVERRIDE":"BASIC";
        const max=name==="BLUETECH"?120:name==="AMBERTECH"?80:name==="OVERRIDE"?60:100;
        const {trace,...result}=results[mode];
        assert.ok(trace.length>30);
        assert.deepEqual(result,{initial:{owner,zone:0,side},destructionOwner,
            pilots:mode==="no-survivor"?[]:[{type:name,owner:destructionOwner,health:mode==="stock"?max:max/2,max,owned:true,zone:0}],
            shots:1,deaths:1});
    }
    assert.deepEqual(errors,[]);
    console.log("PASS eleven authored ordinary vehicle pilot technician identity and survivor controls",JSON.stringify(Object.fromEntries(technicianCases.map(mode=>{const {trace,...result}=results[mode];return [mode,result];}))));
}finally{await browser.close();}
