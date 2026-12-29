import assert from "node:assert/strict";
import {chromium} from "playwright";
import {beamCases} from "../src/test/helpers/NpatchBeamMetadataCases";
import {compareBeamGameplay,verifyBeamMetadata} from "../src/test/helpers/NpatchBeamMetadataAssertions";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-beam-metadata.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const source=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:source});
        if(u.origin===origin&&u.pathname==="/beams")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored selected visual emitter</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return route.abort();
    });
    await context.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/beams");await page.waitForFunction(()=>typeof(window as any).runBeamMetadata==="function");
    const results=await page.evaluate(()=>(window as any).runBeamMetadata());
    assert.deepEqual(Object.keys(results),beamCases.map(c=>c.name));
    const failures:string[]=[];
    for(const c of beamCases){
        const {actual,silent}=results[c.name],p=actual.presentation[0];
        console.log("FRAME",c.name,JSON.stringify({origin:actual.emissions[0].origin,visual:p.visual,pixels:p.pixels,
            metadata:actual.fires[0],hit:actual.hits[0],hp:actual.hp}));
        try{
            compareBeamGameplay(actual,silent,assert.deepEqual);verifyBeamMetadata(c,actual,assert.deepEqual);
            if(c.stock){
                const base=results[c.name.replace("-stock","")].actual;
                compareBeamGameplay(actual,base,assert.deepEqual);
                assert.deepEqual(actual.presentation.map((x:any)=>x.visual),base.presentation.map((x:any)=>x.visual));
            }
            const channel=c.style==="laser"?0:c.style==="radbeam"?1:2;
            assert(p.pixels.count>0&&p.pixels.nearStart>0&&p.pixels.nearMid>0,"Missing projected selected origin/midpoint pixels");
            assert(p.pixels.rgb[channel]>40&&p.pixels.rgb.every((v:number,i:number)=>i===channel||v<p.pixels.rgb[channel]/2),
                "Incorrect selected visual style color");
            console.log("PASS",c.name);
        }catch(e){failures.push(c.name);console.error("FAIL",c.name,e);}
    }
    assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
    console.log("PASS fifteen actual selected beam metadata/visual cases",browser.version());
}finally{await browser.close();}
