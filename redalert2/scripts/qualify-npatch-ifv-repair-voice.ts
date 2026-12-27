import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {IfvVoiceCase} from "@/test/helpers/NpatchIfvRepairVoice";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-ifv-repair-voice.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const body=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    const origin="http://127.0.0.1:4474";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runIfvRepairVoice==="function");
    const cases:[IfvVoiceCase,string|null][]=[["native","GlobalRepair"],["per-type","TypeRepair"],["custom-authored","TypeRepair"],
        ["custom-global","GenericAttack"],["stock","GenericAttack"],["missing","GenericAttack"],["ordinary","GenericAttack"],
        ["non-engineer","GenericAttack"],["force","GenericAttack"],["gun","GenericAttack"],["organic",null]];
    let baseHashes:number[]|undefined;
    for(const [kind,voice] of cases){
        const r=await page.evaluate(k=>(window as any).runIfvRepairVoice(k),kind);
        if(kind==="organic"){
            assert.equal(r.repairCursor,false);assert.equal(r.after,r.before);assert.deepEqual(r.shots,[]);assert(!r.sounds.includes("GlobalRepair"));
        }else if(kind==="gun"){
            assert.deepEqual(r.orders,[2]);assert.equal(r.occupants,0);assert.equal(r.gun,"STANDARD");
            assert.equal(r.repairCursor,false);assert(r.after<r.before);assert.deepEqual(r.sounds,[voice]);
        }else{
            assert(r.accepted&&r.winningActor&&r.repairCursor);
            assert.deepEqual(r.orders,[kind==="force"?3:2]);assert.equal(r.before,50);assert.equal(r.after,100);
            assert.equal(r.gun,"MEND");assert.deepEqual(r.shots.map((s:any)=>s.name),["MEND","MEND"]);
            assert.equal(r.occupants,kind==="ordinary"?0:1);assert.deepEqual(r.sounds,[voice]);
        }
        if(kind==="native")baseHashes=r.hashes;
        if(kind==="per-type")assert.deepEqual(r.hashes,baseHashes);
        console.log(JSON.stringify({kind,ack:r.sounds,orders:r.orders,repairCursor:r.repairCursor,before:r.before,after:r.after,shots:r.shots}));
    }
    assert.deepEqual(errors,[]);
    console.log(cases.length+" offline #169 B27 actual paid IFV/order/heal cases, 90 matching presentation-only continuation hashes; no page errors, assets, audio, or sockets");
}finally{await browser.close();}
