import assert from "node:assert/strict";
import {chromium} from "playwright";
import {laserStyleCases} from "../src/test/helpers/NpatchLaserStyleCases";
import {verifyLaserStyleCase} from "../src/test/helpers/NpatchLaserStyleAssertions";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-laser-style.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/colors")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored visual color dispatch</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/colors");await page.waitForFunction(()=>typeof(window as any).runLaserStyles==="function");
    const results=await page.evaluate(()=>(window as any).runLaserStyles());
    assert.deepEqual(Object.keys(results),[...laserStyleCases]);
    const failures:string[]=[];
    for(const mode of laserStyleCases){
        const {actual,silent}=results[mode];
        const p=actual.presentation[0],pixels=p.pixels;
        console.log("FRAME",mode,JSON.stringify(p));
        try{
        verifyLaserStyleCase(mode,actual,assert.deepEqual);
        assert.deepEqual(actual.emissions,silent.emissions);assert.deepEqual(actual.trace,silent.trace);
        if(mode==="plain")assert.deepEqual(pixels,{rgb:[0,0,0],count:0,near:0});
        else{
            const channel=mode==="green"?1:["blue","radbeam","bolt"].includes(mode)?2:0;
            assert(pixels.count>0&&pixels.rgb[channel]>40,"Expected visible authored dominant color");
            assert(pixels.rgb.every((v:number,i:number)=>i===channel||v<pixels.rgb[channel]/2),"Wrong dominant color");
            if(mode!=="bolt")assert(pixels.near>0,"Missing projected center pixels");
        }
        console.log("PASS",mode,actual.trace.at(-1));
        }catch(e){failures.push(mode);console.error("FAIL",mode,e);}
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(failures,[],"Failed authored visual style cases");
    console.log("PASS eleven actual game visual style cases",browser.version());
}finally{await browser.close();}
