// Compiled offline browser gate: final launch INI input, actual engine player
// roster/sight/diplomacy action, ordinary independently authored team control.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { authoredAlliedSpawn } from '../src/test/helpers/CnCNetInitialAllianceScenario';
const bundle=await Bun.build({entrypoints:[join(import.meta.dir,'../src/test/helpers/CnCNetInitialAllianceScenario.ts')],
    target:'browser',format:'esm'});
if(!bundle.success)throw new Error(bundle.logs.map(x=>x.message).join('; '));
const js=await bundle.outputs[0].text();
const app=Bun.serve({hostname:'127.0.0.1',port:0,fetch(req) {
    if(new URL(req.url).pathname==='/fixture.js')return new Response(js,{headers:{'Content-Type':'text/javascript'}});
    return new Response('<!doctype html><title>Offline native initial alliance gate</title>'+
        '<label>Launch manifest<input type=file></label><button id=run>Play launch teams</button>'+
        '<button id=locked>Play authored locked control</button><button id=editable>Play authored editable control</button>'+
        '<output></output><script type=module>import {playNativeAllianceMatch,playOrdinaryAllianceControl} from "/fixture.js";'+
        'const out=document.querySelector("output");document.querySelector("#run").onclick=async()=>'+
        'out.textContent=JSON.stringify(playNativeAllianceMatch(await document.querySelector("input").files[0].text()));'+
        'document.querySelector("#locked").onclick=()=>out.textContent=JSON.stringify(playOrdinaryAllianceControl(false));'+
        'document.querySelector("#editable").onclick=()=>out.textContent=JSON.stringify(playOrdinaryAllianceControl(true));'+
        '</script>',{headers:{'Content-Type':'text/html'}});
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
        const locked={starting:[true,false,false],blueSeesAmber:true,afterBreak:true,tick:6};
        const editable={...locked,afterBreak:false};
        const getResult=async()=>JSON.parse((await output.textContent())!);
        for(const [label,expectation] of [['Play authored locked control',locked],['Play authored editable control',editable]] as const){
            await page.getByRole('button',{name:label}).click();assert.deepEqual(await getResult(),expectation);
        }
        for(const [guest,allow] of [[false,false],[true,false],[true,true]]){
            await page.getByLabel('Launch manifest').setInputFiles({name:'spawn.ini',mimeType:'text/plain',buffer:Buffer.from(authoredAlliedSpawn(guest,allow))});
            await output.evaluate(e=>e.textContent='');
            await page.getByRole('button',{name:'Play launch teams'}).click();
            await page.waitForFunction(()=>!!document.querySelector('output')?.textContent);
            assert.deepEqual(await getResult(),allow?editable:locked);
        }
        // Independent positive control: native Multi3 is AI, although its game
        // color is lower than both humans.
        const aiTeam=authoredAlliedSpawn().replace('[Multi2_Alliances]','[Multi3_Alliances]').replace('HouseAllyOne=1','HouseAllyOne=2');
        await page.getByLabel('Launch manifest').setInputFiles({name:'spawn.ini',mimeType:'text/plain',buffer:Buffer.from(aiTeam)});
        await output.evaluate(e=>e.textContent='');
        await page.getByRole('button',{name:'Play launch teams'}).click();
        await page.waitForFunction(()=>!!document.querySelector('output')?.textContent);
        const ai=await getResult();assert.deepEqual(ai.starting,[false,true,false]);assert.equal(ai.afterBreak,false);
        assert.deepEqual(errors,[]);
        console.log('PASS Chromium',browser.version(),'six offline alliance scenarios',JSON.stringify({locked,editable,ai}));
    } finally {await browser.close();}
} finally {app.stop(true);}
