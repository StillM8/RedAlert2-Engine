import {chromium} from "playwright";
import assert from "node:assert/strict";
import {assertParadropShrapnel,paradropShrapnelCases} from "@/test/helpers/NpatchParadropShrapnelAssertions";
import type {runParadropShrapnel} from "@/test/helpers/NpatchParadropShrapnel";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-paradrop-shrapnel.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[],failures:string[]=[];
    const origin="http://127.0.0.1:4473";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runParadropShrapnel==="function");
    let hashes=0;
    const trace:ReturnType<typeof runParadropShrapnel>[]=[];
    for(const cfg of paradropShrapnelCases){
        const [r,repeated]:ReturnType<typeof runParadropShrapnel>[]=await page.evaluate(c=>{
            const run=(window as any).runParadropShrapnel;return [run(c),run(c)];
        },cfg);
        assert.deepEqual(repeated,r);hashes+=r.rows.length;trace.push(r);
        try{assertParadropShrapnel(cfg,r);}catch(e){failures.push(JSON.stringify(cfg)+": "+String(e));}
        console.log(JSON.stringify({cfg,shot:r.shots,children:r.children.map(c=>({tick:c.tick,target:c.target,cell:c.targetCell})),
            subjectDamage:r.damage.filter(d=>d.target===r.ids.subject),finalHp:r.final.subject?.hp,peerHp:r.final.peer.hp,hashSamples:r.rows.length}));
    }
    if(process.env.RA2_TRACE)await Bun.write(process.env.RA2_TRACE,JSON.stringify(trace));
    assert.deepEqual(errors,[]);
    console.log((paradropShrapnelCases.length-failures.length)+"/"+paradropShrapnelCases.length+" offline B48 authored cases, "+hashes+" exact repeat-match authoritative state/hash samples; no page errors, external resources or sockets");
    assert.deepEqual(failures,[]);
}finally{await browser.close();}
