// Compiled local file-input ordinary native Move/Stop rehearsal vs independent
// normal project action API, with actual active movement task observations.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { join } from 'node:path';
import { nativeMoveStopBytes } from './fixtures/yr-events';
import { yrRecording } from './fixtures/yr-recording';
import { stopLaunch,stopMapText,stopBindings,stopMoveBindings } from '../src/test/helpers/CnCNetNativeStopScenario';
const bundle=await Bun.build({entrypoints:[join(import.meta.dir,'../src/test/helpers/CnCNetNativeStopScenario.ts')],
    target:'browser',format:'esm'});
if(!bundle.success)throw new Error(bundle.logs.map(x=>x.message).join('; '));
const js=await bundle.outputs[0].text(),map=Buffer.from(stopMapText()),
    recording=yrRecording(stopLaunch,map,{frames:180,tail:deflateRawSync(nativeMoveStopBytes)});
const app=Bun.serve({hostname:'127.0.0.1',port:0,fetch(req) {
    if(new URL(req.url).pathname==='/fixture.js')return new Response(js,{headers:{'Content-Type':'text/javascript'}});
    return new Response('<!doctype html><title>Offline native ordinary Stop</title>'+
        '<label>Recording<input id=replay type=file></label><label>Generated map<input id=map type=file></label>'+
        '<label>Stop bindings<input id=stop type=file></label><label>Move bindings<input id=move type=file></label>'+
        '<button id=mapped>Rehearse recorded Move and Stop</button><button id=oracle>Run independent control</button><output></output>'+
        '<script type=module>import {playNativeStopRehearsal,playIndependentStopOracle} from "/fixture.js";'+
        'const out=document.querySelector("output");const file=id=>document.querySelector(id).files[0];'+
        'document.querySelector("#mapped").onclick=async()=>out.textContent=JSON.stringify(await playNativeStopRehearsal(file("#replay"),'+
        'new Uint8Array(await file("#map").arrayBuffer()),JSON.parse(await file("#stop").text()),JSON.parse(await file("#move").text())));'+
        'document.querySelector("#oracle").onclick=()=>out.textContent=JSON.stringify(playIndependentStopOracle());</script>',{headers:{'Content-Type':'text/html'}});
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
        await page.getByLabel('Stop bindings').setInputFiles({name:'stop.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(stopBindings))});
        await page.getByLabel('Move bindings').setInputFiles({name:'move.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(stopMoveBindings))});
        await output.evaluate(e=>e.textContent='');
        await page.getByRole('button',{name:'Rehearse recorded Move and Stop'}).click();
        await page.waitForFunction(()=>!!document.querySelector('output')?.textContent);
        const observed=JSON.parse((await output.textContent())!);
        assert.deepEqual(observed.stopPlan.orders.map((o:any)=>[o.capturedFrame,o.scheduledFrame,o.enginePlayer]),[[8,9,0],[17,18,1],[108,109,0]]);
        assert.deepEqual(observed.movePlan.orders.map((o:any)=>[o.capturedFrame,o.scheduledFrame,o.destination.x,o.destination.y]),[[4,6,29,25],[100,105,22,20]]);
        assert.deepEqual(observed.match,control);assert.equal(observed.match.trace.length,181);assert.equal(observed.match.payloads.length,10);
        assert.deepEqual(observed.match.checkpoints,[
            [0,20,22,0,0,24,22,26,24],[6,20,22,0,0,24,22,26,24],
            [9,20,22,1,1,24,22,26,24],[10,20,22,1,1,24,22,26,24],
            [17,20,22,1,1,24,22,26,24],[18,20,22,1,1,24,22,26,24],
            [19,20,22,0,1,24,22,26,24],[40,21,23,0,0,24,22,26,24],
            [100,21,23,0,0,24,22,26,24],[105,21,23,0,0,24,22,26,24],
            [109,21,23,1,1,24,22,26,24],[110,21,22,1,1,24,22,26,24],[180,22,20,0,0,24,22,26,24],
        ]);
        assert.ok(observed.match.trace.slice(9,19).every((r:number[])=>r[3]===1));
        assert.ok(observed.match.trace.slice(40,106).every((r:number[])=>r[1]===21&&r[2]===23&&r[3]===0&&r[4]===0));
        assert.ok(observed.match.trace.every((r:number[])=>r.slice(5).join(',')==='24,22,26,24'));
        assert.deepEqual(errors,[]);
        console.log('PASS Chromium',browser.version(),'181 matching project observations; actual task Stop, hold, resume and owner guard',JSON.stringify(observed.match.checkpoints));
    }finally{await browser.close();}
}finally{app.stop(true);}
