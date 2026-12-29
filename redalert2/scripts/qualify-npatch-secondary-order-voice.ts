import { chromium } from "playwright";
import assert from "node:assert/strict";
import type { VoiceCase } from "@/test/helpers/NpatchSecondaryOrderVoice";

const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-secondary-order-voice.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const page=await browser.newPage({serviceWorkers:"block"}),problems:string[]=[];
    const origin="http://127.0.0.1:4467";
    page.on("pageerror",e=>problems.push(e.message));
    page.on("console",m=>{if(m.type()==="error")problems.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        problems.push("unapproved resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{problems.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).exerciseOrderVoice==="function");
    const cases:[VoiceCase,string,string|null][]=[
        [{},"OrderAlternate","SecondE"],[{explicit:true},"OrderElite","SecondE"],
        [{group:true},"OrderAlternate","SecondE"],[{rank:0,explicit:true},"OrderAlternate","Second"],
        [{rank:1,explicit:true},"OrderAlternate","Second"],[{primary:true},"OrderGeneric","FirstE"],
        [{stock:true,explicit:true},"OrderGeneric","SecondE"],[{noSecondaryVoice:true},"OrderGeneric","SecondE"],
        [{noSecondaryVoice:true,explicit:true},"OrderElite","SecondE"],[{move:true},"OrderMove",null],
        [{force:true},"OrderGeneric","SecondE"],
    ];
    let referenceHashes:number[]|undefined;
    for(const [cfg,voice,gun] of cases) {
        const r=await page.evaluate(c=>(window as any).exerciseOrderVoice(c),cfg);
        assert(r.accepted&&r.winningActor);assert.deepEqual(r.orders,[cfg.move?0:cfg.force?3:2]);
        assert.deepEqual(r.ranks,[1,2].slice(0,cfg.rank??2));assert.equal(r.rank,cfg.rank??2);
        assert.deepEqual(r.shots,gun?[gun]:[]);assert.deepEqual(r.sounds,[voice]);
        assert.equal(r.after<r.before,!!gun);
        if(!referenceHashes)referenceHashes=r.hashes;
        else if(cfg.explicit&&!cfg.group&&!cfg.stock&&!cfg.primary&&cfg.rank===undefined)assert.deepEqual(r.hashes,referenceHashes);
    }
    assert.deepEqual(problems,[]);console.log(cases.length+" offline #169 B40 order scenarios; earned-rank switches and 36 continuation hashes agree; symbolic sound sink only, no asset requests/page errors/sockets");
} finally {await browser.close();}
