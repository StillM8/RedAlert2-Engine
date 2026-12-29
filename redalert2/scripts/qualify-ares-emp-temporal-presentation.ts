import {chromium} from "playwright";
import assert from "node:assert/strict";
import {assertEmpTemporalPresentation,empTemporalCases} from "@/test/helpers/AresEmpTemporalPresentationAssertions";
import type {runEmpTemporalPresentation} from "@/test/helpers/AresEmpTemporalPresentation";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-emp-temporal-presentation.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[],failures:string[]=[];
    const origin="http://127.0.0.1:4470";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runEmpTemporalPresentation==="function");
    let count=0;
    for(const mode of empTemporalCases){
        try{
            const [r,detached]:ReturnType<typeof runEmpTemporalPresentation>[]=await page.evaluate(m=>{
                const run=(window as any).runEmpTemporalPresentation;
                return [run(m,true),run(m,false)];
            },mode);
            assert.equal(r.isBrowser,true);
            console.log(JSON.stringify({mode,first:r.first,release:r.release,reacquire:r.reacquire,shots:r.shots,emp:r.empEvents,deaths:r.deaths,
                animations:r.animations,frames:r.rows.filter(s=>s.visible.length).length,hashSamples:r.rows.length}));
            assertEmpTemporalPresentation(mode,r,detached);count+=r.rows.length;
        }catch(e){failures.push(mode);console.error("FAIL",mode,e);}
    }
    assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
    console.log(empTemporalCases.length+" offline EMP/temporal animation cases, "+count+" exact attached/detached simulation samples, no page errors, external resources or sockets");
}finally{await browser.close();}
