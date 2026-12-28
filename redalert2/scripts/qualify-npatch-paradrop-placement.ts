import {chromium} from "playwright";
import assert from "node:assert/strict";
import {assertParadropPlacement,paradropPlacementCases} from "@/test/helpers/NpatchParadropPlacementAssertions";
import type {runParadropPlacement} from "@/test/helpers/NpatchParadropPlacement";

const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-paradrop-placement.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    const origin="http://127.0.0.1:4472";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runParadropPlacement==="function");
    let hashes=0;
    for(const cfg of paradropPlacementCases){
        const [r,repeated]:ReturnType<typeof runParadropPlacement>[]=await page.evaluate(c=>{
            const run=(window as any).runParadropPlacement;
            return [run(c),run(c)];
        },cfg);
        assertParadropPlacement(cfg,r);
        assert.deepEqual(repeated,r);hashes+=r.rows.length;
        console.log(JSON.stringify({cfg,spawns:r.spawns.map(s=>({tick:s.tick,cell:s.unit.cell,offset:s.unit.offset,alt:s.unit.alt})),
            landing:r.landing?.tick,death:r.deaths,removed:r.deathCleanup?.refs,reuse:r.reuse.map(s=>({name:s.name,tick:s.tick,cell:s.unit.cell})),hashSamples:r.rows.length}));
    }
    assert.deepEqual(errors,[]);
    console.log(paradropPlacementCases.length+" offline #169 B93 authored paradrop scenarios, "+hashes+" exact repeat-match authoritative state and hash samples, no page errors, external resources or sockets");
}finally{await browser.close();}
