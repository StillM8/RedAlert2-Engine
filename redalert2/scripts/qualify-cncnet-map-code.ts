// Compiled asset-free offline browser gate. Real map loader, world, and orders;
// no rewrite to any installation or official-service connection.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { baseMap, expectedObjects } from '../src/test/helpers/CnCNetMapCodeScenario';
const bundle=await Bun.build({entrypoints:[join(import.meta.dir,'../src/test/helpers/CnCNetMapCodeScenario.ts')],
    target:'browser', format:'esm'});
if (!bundle.success) throw new Error(bundle.logs.map(x=>x.message).join('; '));
const js=await bundle.outputs[0].text();
const app=Bun.serve({hostname:'127.0.0.1',port:0,fetch(req){
    if (new URL(req.url).pathname==='/map.js') return new Response(js,{headers:{'Content-Type':'text/javascript'}});
    return new Response('<!doctype html><meta charset=utf-8><title>Offline map-code match</title>'+
        '<button>Start authored match</button><input type=file aria-label="Generated map"><output></output><output id=file></output><script type=module>'+
        'import {playProjectedMap,playGeneratedMap} from "/map.js";document.querySelector("input").onchange=async e=>'+
        'document.querySelector("#file").textContent=JSON.stringify(playGeneratedMap(new Uint8Array(await e.target.files[0].arrayBuffer())));'+
        'document.querySelector("button").onclick=()=>'+
        'document.querySelector("output").textContent=JSON.stringify(playProjectedMap());</script>',
        {headers:{'Content-Type':'text/html'}});
}});
try {
    const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
    try {
        const context=await browser.newContext({serviceWorkers:'block'});
        const errors:string[]=[];
        await context.route('**/*',route=>new URL(route.request().url()).origin===app.url.origin?route.continue():
            (errors.push('nonlocal request'),route.abort()));
        const page=await context.newPage();
        page.on('pageerror',e=>errors.push(e.message));
        await page.goto(app.url.href);
        await page.getByRole('button',{name:'Start authored match'}).click();
        const out=await page.locator('output').first().textContent();
        assert.deepEqual(errors,[]);
        const result=JSON.parse(out!);
        assert.deepEqual(result,{start:[20,22],end:[21,21],tick:90,replaced:4,removed:2,
            aircraft:0,terrains:0,preplaced:['Amber:DEPOT','Amber:MECHANIC','Blue:MECHANIC','Blue:VAN']});
        // Independent complete file, not produced by the projection.
        await page.getByLabel('Generated map').setInputFiles({name:'spawnmap.ini',mimeType:'text/plain',
            buffer:Buffer.from(baseMap().split('[Aircraft]')[0]+expectedObjects)});
        await page.waitForFunction(()=>!!document.querySelector('#file')?.textContent);
        const direct=JSON.parse((await page.locator('#file').textContent())!);
        const {replaced,removed,...expected}=result;
        assert.deepEqual(direct,expected); assert.deepEqual(errors,[]);
        console.log('PASS Chromium',browser.version(),'projected and independently authored file-input matches',JSON.stringify(result));
    } finally {await browser.close();}
} finally {app.stop(true);}
