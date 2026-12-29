// Compiled offline browser gate: generated YRRP user-file input, independently
// supplied map and bindings, real project factories/terrain/tasks and control.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { join } from 'node:path';
import { nativeMoveBytes } from './fixtures/yr-events';
import { yrRecording } from './fixtures/yr-recording';
import { moveLaunch,moveMapText,moveBindings } from '../src/test/helpers/CnCNetNativeMoveScenario';
const bundle=await Bun.build({entrypoints:[join(import.meta.dir,'../src/test/helpers/CnCNetNativeMoveScenario.ts')],
    target:'browser',format:'esm'});
if(!bundle.success)throw new Error(bundle.logs.map(x=>x.message).join('; '));
const js=await bundle.outputs[0].text();
const map=Buffer.from(moveMapText()), recording=yrRecording(moveLaunch,map,{frames:180,tail:deflateRawSync(nativeMoveBytes)});
const app=Bun.serve({hostname:'127.0.0.1',port:0,fetch(req) {
    if(new URL(req.url).pathname==='/fixture.js')return new Response(js,{headers:{'Content-Type':'text/javascript'}});
    return new Response('<!doctype html><title>Offline native ordinary Move</title>'+
        '<label>Recording<input id=replay type=file></label><label>Generated map<input id=map type=file></label>'+
        '<label>Identity bindings<input id=bindings type=file></label>'+
        '<button id=mapped>Rehearse recorded Move</button><button id=oracle>Run independent control</button><output></output>'+
        '<script type=module>import {playNativeMoveRehearsal,playIndependentMoveOracle} from "/fixture.js";'+
        'const out=document.querySelector("output");const file=id=>document.querySelector(id).files[0];'+
        'document.querySelector("#mapped").onclick=async()=>out.textContent=JSON.stringify(await playNativeMoveRehearsal(file("#replay"),'+
        'new Uint8Array(await file("#map").arrayBuffer()),JSON.parse(await file("#bindings").text())));'+
        'document.querySelector("#oracle").onclick=()=>out.textContent=JSON.stringify(playIndependentMoveOracle());</script>',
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
        await page.getByLabel('Identity bindings').setInputFiles({name:'binding.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(moveBindings))});
        await output.evaluate(e=>e.textContent='');
        await page.getByRole('button',{name:'Rehearse recorded Move'}).click();
        await page.waitForFunction(()=>!!document.querySelector('output')?.textContent);
        const observed=JSON.parse((await output.textContent())!);
        assert.equal(observed.plan.orders.length,3);
        assert.deepEqual(observed.plan.orders.map((o:any)=>[o.capturedFrame,o.scheduledFrame,o.enginePlayer]),[[4,6,1],[44,47,0],[100,105,1]]);
        assert.deepEqual(observed.match,control);
        assert.equal(observed.match.trace.length,181);
        assert.deepEqual(observed.match.checkpoints,[
            [0,20,22,24,22,26,24],[6,20,22,24,22,26,24],[46,21,21,24,22,26,24],
            [47,21,21,24,22,26,24],[100,21,21,24,22,26,24],[105,21,21,24,22,26,24],[180,22,20,24,22,26,24],
        ]);
        assert.ok(observed.match.trace.every((row:number[])=>row.slice(3).join(',')==='24,22,26,24'));
        assert.ok(observed.match.trace.slice(46,106).every((row:number[])=>row[1]===21&&row[2]===21));
        assert.deepEqual(errors,[]);
        console.log('PASS Chromium',browser.version(),'181 identical project observations; wrong-owner order discarded; independent API payloads match',JSON.stringify(observed.match.checkpoints));
    }finally{await browser.close();}
}finally{app.stop(true);}
