import {chromium} from "playwright";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
const bundle=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/phobos-shield-orders.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!bundle.success) throw Error(bundle.logs.join("\n"));
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--disable-dev-shm-usage","--mute-audio"]});
try {
    const page=await browser.newPage();const errors:string[]=[],requests:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/*",r=>{requests.push(r.request().url());return r.abort();});
    await page.setContent('<title>Shield orders</title><body></body>');
    await page.addScriptTag({type:"module",content:await bundle.outputs[0].text()});
    const click=(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:4000});
    const read=async():Promise<[number,number,number]>=>JSON.parse(await page.locator("output").first().innerText());
    for(const [name,initial,first,second] of [
        ["Load capped hits",[1000,30],[1000,15],[990,0]],
        ["Load duel",[1000,30],[1000,0],[989,0]],["Load repair",[100,5],[100,25],[100,30]],
    ] as const) {
        assert.deepEqual(errors,[]);
        await click(name);assert.deepEqual((await read()).slice(1),initial);
        await click("Issue order");
        await click("Wait for impact");const a=await read();assert.deepEqual(a.slice(1),first);
        await click("Wait for impact");const b=await read();assert.deepEqual(b.slice(1),second);assert(b[0]>a[0]);
        console.log(name,a,b);
    }
    await click("Load breaker");await click("Issue order");await click("Wait for impact");
    const forced=await read();assert.deepEqual(forced.slice(1),[992,0]);await click("Stop");
    await click("Wait for impact");assert.deepEqual(await read(),[forced[0]+9,992,15]);
    console.log("forced break before damage and subsequent respawn",forced,await read());
    await click("Load recovery");await click("Issue order");await click("Wait for impact");
    const broken=await read();assert.deepEqual(broken.slice(1),[1000,0]);await click("Stop");
    for(const [dt,hp] of [[9,15],[18,21],[27,27],[36,30]]){
        await click("Wait for impact");assert.deepEqual(await read(),[broken[0]+dt,1000,hp]);
    }
    console.log("break → respawn → recovery",broken,await read());
    const mission=async()=>JSON.parse(await page.locator("#vars").innerText());
    await click("Start mission");assert.deepEqual((await mission()).slice(1),[200,30,false,false]);
    await click("Attack marked depot");await click("Advance to next hit");const interrupted=await mission();
    assert.deepEqual(interrupted.slice(1),[200,14,false,false]);
    await click("Advance to next hit");const triggered=await mission();
    assert.deepEqual(triggered.slice(1),[198,0,true,false]);
    console.log("attached event 600 → authored local variable",interrupted,triggered);
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"five authored skirmish shield orders and one tagged campaign mission, no page errors or requests.");
} finally {await browser.close();}
