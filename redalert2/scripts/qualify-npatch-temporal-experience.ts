import {chromium} from "playwright";
import assert from "node:assert/strict";
import {assertTemporalExperience,temporalExperienceCases} from "@/test/helpers/NpatchTemporalExperienceAssertions";
import type {runTemporalExperience} from "@/test/helpers/NpatchTemporalExperience";

const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-temporal-experience.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    const origin="http://127.0.0.1:4468";
    page.on("pageerror",e=>errors.push(e.message));
    page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);
    await page.waitForFunction(()=>typeof(window as any).runTemporalExperience==="function");
    let hashes=0;
    for(const cfg of temporalExperienceCases){
        const [first,repeated]:ReturnType<typeof runTemporalExperience>[]=await page.evaluate(c=>{
            const run=(window as any).runTemporalExperience;
            return [run(c),run(c)];
        },cfg);
        assertTemporalExperience(cfg,first);
        assert.deepEqual(repeated,first);
        hashes+=first.hashes.length;
        console.log(JSON.stringify({cfg,hold:first.hold.tick,release:first.release?.tick,reacquire:first.reacquire?.tick,
            deaths:first.deaths,fires:first.fires,promotions:first.promotions,tickHashes:first.hashes.length}));
    }
    assert.deepEqual(errors,[]);
    console.log(temporalExperienceCases.length+" offline #169 B07 authored temporal cases and "+hashes+" repeat-match tick hashes; no page errors, external resources or sockets");
}finally{await browser.close();}
