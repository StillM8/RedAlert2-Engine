import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {MindClearedCase} from "@/test/helpers/NpatchMindClearedVoice";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-mind-cleared-voice.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    const origin="http://127.0.0.1:4476";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runMindClearedVoice==="function");
    const cases:MindClearedCase[]=[{}, {release:"controller-kill"}, {thirdHostile:true}, {stock:true},{missing:true},
        {release:"none"},{permanent:true,release:"controller-kill"},{release:"subject-kill"},
        {keyMode:"blank"},{keyMode:"none"},{keyMode:"bracket-none"},{keyMode:"padded"}];
    let hashes:number[]|undefined;
    for(const cfg of cases){
        const r=await page.evaluate(c=>(window as any).runMindClearedVoice(c),cfg);
        assert.deepEqual(r.captured.owners,["Blue","Amber"]);assert.deepEqual(r.beforeNotices,[]);assert.equal(r.ally,!cfg.thirdHostile);
        const disabledKey=!!cfg.keyMode&&cfg.keyMode!=="padded";
        const qualified=!(cfg.stock||cfg.missing||cfg.permanent||cfg.release==="none"||cfg.release==="subject-kill"||disabledKey);
        if(qualified){
            assert.equal(r.after.owners[0],"Amber");assert.equal(r.after.linked[0],false);assert.equal(r.after.dead[0],false);
            assert.equal(r.after.controllerDead,cfg.release==="controller-kill");
            const released=r.ownership.find((o:any)=>o.subject===r.subjectIds[0]&&o.house==="Amber");
            assert(released);assert.deepEqual(r.notices,[{tick:released.tick,house:"Blue",id:"ReleaseNotice"},{tick:released.tick,house:"Amber",id:"ReleaseNotice"}]);
            assert.deepEqual(r.releaseEvents,[{tick:released.tick,controller:"Blue",subject:"Amber",restored:true,linkCleared:true}]);
        }else{
            assert.deepEqual(r.notices,[]);assert.equal(r.releaseEvents.length,cfg.missing||disabledKey?1:0);
            if(disabledKey)assert.deepEqual(r.attemptedStrings,[]);
            if(cfg.stock||cfg.missing)assert.equal(r.after.owners[0],"Amber");
            if(cfg.permanent)assert.equal(r.after.owners[0],"Blue");
            if(cfg.release==="subject-kill")assert(r.after.dead[0]);
        }
        if(Object.keys(cfg).length===0)hashes=r.hashes;
        if(cfg.missing)assert.deepEqual(r.hashes,hashes);
        console.log(JSON.stringify({cfg,after:r.after,ownership:r.ownership,notices:r.notices,releaseEvents:r.releaseEvents}));
    }
    assert.deepEqual(errors,[]);
    console.log(cases.length+" offline #169 B70 actual mind release and audience cases; 20 matching presentation-only hashes; no resources/audio, page errors or sockets");
}finally{await browser.close();}
