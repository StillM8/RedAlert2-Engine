import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {DemolitionAlertCase} from "@/test/helpers/NpatchDemolitionAlert";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-demolition-alert.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),problems:string[]=[];
    const origin="http://127.0.0.1:4472";
    page.on("pageerror",e=>problems.push(e.message));
    page.on("console",m=>{if(m.type()==="error")problems.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        problems.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{problems.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runDemolitionAlert==="function");
    const cases:DemolitionAlertCase[]=["hostile","duplicate","stock","friendly-force","cancel","protected","gun","dead","suppressed"];
    for(const kind of cases){
        const r=await page.evaluate(k=>(window as any).runDemolitionAlert(k),kind);
        if(kind==="hostile"||kind==="duplicate"){
            assert(r.destroyed);assert.equal(r.armHp,1000);assert.equal(r.armedTick,69);
            assert.deepEqual(r.warnings,[{tick:69,house:"Amber",armed:true,hp:1000,tile:[24,22]}]);
            if(kind==="duplicate")assert(r.secondEntry);
        }else if(kind==="gun"||kind==="dead"||kind==="suppressed"){
            assert.equal(r.warnings.length,1);assert.equal(r.warnings[0].house,"Amber");
            assert.equal(r.warnings[0].armed,false);
            assert.equal(r.warnings[0].hp,kind==="dead"?0:995);
            if(kind==="dead"){assert(r.destroyed);assert.equal(r.armedTick,null);assert.deepEqual(r.entryTicks,[]);}
            if(kind==="suppressed"){assert(r.destroyed);assert.equal(r.armHp,995);assert(r.armedTick-r.warnings[0].tick<15);}
        }else{
            assert.deepEqual(r.warnings,[]);
            assert.equal(r.destroyed,kind==="stock"||kind==="friendly-force");
        }
        assert.deepEqual(r.eva,r.warnings.length?[{house:"Amber",id:"EVA_OurBaseIsUnderAttack"}]:[]);
        if(kind==="hostile"){
            const repeated=await page.evaluate(()=>(window as any).runDemolitionAlert("hostile"));
            assert.deepEqual(repeated,r);
        }
        console.log(JSON.stringify({kind,armedTick:r.armedTick,entries:r.entryTicks,destroyed:r.destroyed,warnings:r.warnings,hashCount:r.hashes.length}));
    }
    assert.deepEqual(problems,[]);console.log(cases.length+" offline #169 B81 cases passed; symbolic warning sink only; no page errors, external requests, audio assets, or sockets");
}finally{await browser.close();}
