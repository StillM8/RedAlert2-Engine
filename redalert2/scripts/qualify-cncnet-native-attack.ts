// Compiled local file-input gate for fictional native object Attack. Actual
// project factories and game turns vs independently authored ordinary API.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { join } from 'node:path';
import { nativeAttackBytes } from './fixtures/yr-events';
import { yrRecording } from './fixtures/yr-recording';
import { attackLaunch,attackMapText,attackBindings } from '../src/test/helpers/CnCNetNativeAttackScenario';
const bundle=await Bun.build({entrypoints:[join(import.meta.dir,'../src/test/helpers/CnCNetNativeAttackScenario.ts')],
    target:'browser',format:'esm'});
if(!bundle.success)throw new Error(bundle.logs.map(x=>x.message).join('; '));
const js=await bundle.outputs[0].text(), map=Buffer.from(attackMapText()),
    recording=yrRecording(attackLaunch,map,{frames:180,tail:deflateRawSync(nativeAttackBytes)});
const app=Bun.serve({hostname:'127.0.0.1',port:0,fetch(req) {
    if(new URL(req.url).pathname==='/fixture.js')return new Response(js,{headers:{'Content-Type':'text/javascript'}});
    return new Response('<!doctype html><title>Offline native target Attack</title>'+
        '<label>Recording<input id=replay type=file></label><label>Generated map<input id=map type=file></label>'+
        '<label>Identity bindings<input id=bindings type=file></label>'+
        '<button id=mapped>Rehearse recorded Attack</button><button id=oracle>Run independent control</button><output></output>'+
        '<script type=module>import {playNativeAttackRehearsal,playIndependentAttackOracle} from "/fixture.js";'+
        'const out=document.querySelector("output");const file=id=>document.querySelector(id).files[0];'+
        'document.querySelector("#mapped").onclick=async()=>out.textContent=JSON.stringify(await playNativeAttackRehearsal(file("#replay"),'+
        'new Uint8Array(await file("#map").arrayBuffer()),JSON.parse(await file("#bindings").text())));'+
        'document.querySelector("#oracle").onclick=()=>out.textContent=JSON.stringify(playIndependentAttackOracle());</script>',
        {headers:{'Content-Type':'text/html'}});
}});
try {
    const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
    try {
        const context=await browser.newContext({serviceWorkers:'block'});
        const errors:string[]=[];
        await context.route('**/*',r=>new URL(r.request().url()).origin===app.url.origin?r.continue():(errors.push('nonlocal request'),r.abort()));
        const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
        await page.goto(app.url.href);
        const output=page.locator('output');
        await page.getByRole('button',{name:'Run independent control'}).click();
        const control=JSON.parse((await output.textContent())!);
        await page.getByLabel('Recording').setInputFiles({name:'fixture.yrrp',mimeType:'application/octet-stream',buffer:recording});
        await page.getByLabel('Generated map').setInputFiles({name:'spawnmap.ini',mimeType:'text/plain',buffer:map});
        await page.getByLabel('Identity bindings').setInputFiles({name:'binding.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(attackBindings))});
        await output.evaluate(e=>e.textContent='');
        await page.getByRole('button',{name:'Rehearse recorded Attack'}).click();
        await page.waitForFunction(()=>!!document.querySelector('output')?.textContent);
        const observed=JSON.parse((await output.textContent())!);
        assert.deepEqual(observed.plan.orders.map((o:any)=>[o.capturedFrame,o.scheduledFrame,o.enginePlayer,o.engineTarget]),
            [[4,6,0,1],[44,47,1,1],[100,105,1,2]]);
        assert.deepEqual(observed.match,control);
        assert.equal(observed.match.trace.length,181);
        assert.deepEqual(observed.match.checkpoints,[
            [0,2000,2000,2000,0,20,22,24,19,27,24],[6,2000,2000,2000,0,20,22,24,19,27,24],
            [46,2000,2000,2000,0,20,22,24,19,27,24],[47,2000,2000,2000,0,20,22,24,19,27,24],
            [100,1967,2000,2000,3,20,22,24,19,27,24],[105,1967,2000,2000,3,20,22,24,19,27,24],
            [180,1967,1956,2000,7,20,22,24,19,27,24],
        ]);
        assert.ok(observed.match.trace.slice(0,48).every((r:number[])=>r[1]===2000&&r[2]===2000&&r[4]===0));
        assert.ok(observed.match.trace.every((r:number[])=>r[3]===2000&&r.slice(5).join(',')==='20,22,24,19,27,24'));
        assert.deepEqual(errors,[]);
        console.log('PASS Chromium',browser.version(),'181 matching project observations; incorrect owner rejected; two explicit targets, unrelated identities unchanged',JSON.stringify(observed.match.checkpoints));
    }finally{await browser.close();}
}finally{app.stop(true);}
