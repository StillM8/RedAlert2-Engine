import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const pack=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/phobos-cell-events.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!pack.success)throw Error(pack.logs.join("\n"));
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--disable-dev-shm-usage","--mute-audio"]});
try{
    const page=await browser.newPage();const errors:string[]=[],requests:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",r=>{requests.push(r.request().url());return r.abort();});
    await page.setContent("<title>Cell events</title><body></body>");
    await page.addScriptTag({type:"module",content:await pack.outputs[0].text()});
    const read=async()=>JSON.parse(await page.locator("output").innerText());
    const click=(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:4000});
    for(const [scenario,want] of [["Start type trigger",true],["Start list trigger",true],["Start wrong-house list trigger",false]] as const) {
        await click(scenario);assert.deepEqual((await read()).slice(1),[20,22,false]);
        await click("Walk away");assert.deepEqual((await read()).slice(1),[19,22,false]);
        await click("Enter tagged cell");const observed=await read();
        assert.deepEqual(observed.slice(1),[21,22,want]);console.log(scenario,observed);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"three authored campaign cell triggers and movement controls, no network or page errors.");
}finally{await browser.close();}
