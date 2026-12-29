// Compiled Chromium co-op gate. Both perspectives supplied as local file
// input; independent explicit-owner map; no network service / native executable.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { authoredSpawn,authoredGeneratedMap } from '../src/test/helpers/CnCNetFixedSpawnScenario';

const bundle=await Bun.build({entrypoints:[join(import.meta.dir,'../src/test/helpers/CnCNetFixedSpawnScenario.ts')],
    target:'browser',format:'esm'});
if(!bundle.success) throw new Error(bundle.logs.map(x=>x.message).join('; '));
const js=await bundle.outputs[0].text();
const app=Bun.serve({hostname:'127.0.0.1',port:0,fetch(req) {
    if(new URL(req.url).pathname==='/match.js')return new Response(js,{headers:{'Content-Type':'text/javascript'}});
    return new Response('<!doctype html><title>Offline fixed spawn match</title>'+
        '<label>Launch<input id=launch type=file></label><label>Generated map<input id=map type=file></label>'+
        '<button id=play>Play fixed starts</button><button id=oracle>Play authored control</button><output></output>'+
        '<script type=module>import {playFixedSpawnPlan,playIndependentSpawnOracle} from "/match.js";'+
        'const out=document.querySelector("output");document.querySelector("#play").onclick=async()=>{'+
        'out.textContent=JSON.stringify(playFixedSpawnPlan(await document.querySelector("#launch").files[0].text(),'+
        'await document.querySelector("#map").files[0].text()))};document.querySelector("#oracle").onclick=()=>'+
        'out.textContent=JSON.stringify(playIndependentSpawnOracle());</script>',{headers:{'Content-Type':'text/html'}});
}});
try {
    const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
    try {
        const context=await browser.newContext({serviceWorkers:'block'});
        const errors:string[]=[];
        await context.route('**/*',route=>new URL(route.request().url()).origin===app.url.origin?route.continue():(errors.push('nonlocal request'),route.abort()));
        const page=await context.newPage();
        page.on('pageerror',e=>errors.push(e.message));
        await page.goto(app.url.href);
        const output=page.locator('output');
        await page.getByRole('button',{name:'Play authored control'}).click();
        const oracle=JSON.parse((await output.textContent())!);
        assert.deepEqual(oracle,{
            starters:[['Blue',5,29,23],['Amber',0,19,19],['@@AI1@@',2,26,26]],
            placements:['@@AI1@@:MECHANIC:26,24','@@AI1@@:VAN:23,22','Amber:DEPOT:27,22','Blue:MECHANIC:20,22'],
            neutralBefore:true,triggerOwner:'Amber',start:[20,22],end:[21,21],tick:90,
        });
        for(const guest of [false,true]){
            await page.getByLabel('Launch').setInputFiles({name:'spawn.ini',mimeType:'text/plain',buffer:Buffer.from(authoredSpawn(guest))});
            await page.getByLabel('Generated map').setInputFiles({name:'spawnmap.ini',mimeType:'text/plain',buffer:Buffer.from(authoredGeneratedMap())});
            await output.evaluate(el=>el.textContent='');
            await page.getByRole('button',{name:'Play fixed starts'}).click();
            await page.waitForFunction(()=>!!document.querySelector('output')?.textContent);
            assert.deepEqual(JSON.parse((await output.textContent())!),oracle);
        }
        assert.deepEqual(errors,[]);
        console.log('PASS Chromium',browser.version(),'both fixed-start perspectives match independently authored co-op control',JSON.stringify(oracle));
    } finally {await browser.close();}
} finally {app.stop(true);}
