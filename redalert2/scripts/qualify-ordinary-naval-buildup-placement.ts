import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {navalBuildUpCases} from '../src/test/helpers/OrdinaryNavalBuildUpPlacementCases';
import {verifyNavalBuildUp} from '../src/test/helpers/OrdinaryNavalBuildUpPlacementAssertions';
const build=await Bun.build({entrypoints:[import.meta.dir+'/fixtures/ordinary-naval-buildup-placement.browser.ts'],target:'browser',define:{'import.meta.env.DEV':'false','__RA2_TAURI_BUILD__':'false'}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join('\n'));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const page=await browser.newPage({serviceWorkers:'block'}),errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 const origin='http://127.0.0.1:4000';
 await page.route('**/*',r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push('external');return r.abort();}
    if(url.pathname==='/bundle.js')return r.fulfill({contentType:'text/javascript',body:script});
    if(url.pathname!=='/'){errors.push('unexpected path');return r.abort();}
    return r.fulfill({contentType:'text/html',body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
 await page.routeWebSocket('**/*',s=>{errors.push('websocket');s.close();});
 await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).observeOrdinaryNavalBuildUpPlacement==='function');
 let worlds=0;for(const [name,opts] of Object.entries(navalBuildUpCases)){const r=await page.evaluate(o=>(window as any).observeOrdinaryNavalBuildUpPlacement(o),opts);verifyNavalBuildUp(r,opts);console.log(JSON.stringify({name,paidBirths:r.births.length,bank:r.final.credits,held:r.final.headQuantity}));worlds++;}
 assert.equal(worlds,Object.keys(navalBuildUpCases).length);assert.deepEqual(errors,[]);
 console.log(`${worlds} actual authored Chromium ordinary naval BuildUp placement worlds passed; no external requests, sockets or errors`);
}finally{await browser.close();}
