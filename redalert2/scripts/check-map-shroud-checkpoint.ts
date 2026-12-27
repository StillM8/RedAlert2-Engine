import { chromium } from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const build=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/map-shroud-checkpoint.browser.ts",import.meta.url))],
target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!build.success) throw Error(build.logs.join("\n"));
const code=await build.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const fresh=async()=>{
        const page=await browser.newPage();
        page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",r=>{requests.push(r.request().url());return r.abort();});
        await page.setContent("<title>Shroud rollback</title><body></body>");await page.addScriptTag({type:"module",content:code});
        return {page,cmd:async(name:string)=>{await page.getByRole("button",{name,exact:true}).click();return JSON.parse(await page.locator("output").innerText());},
            saved:page.getByRole("textbox",{name:"Checkpoint"})};
    };
    const a=await fresh();await a.cmd("Begin");await a.cmd("Advance to 5");await a.cmd("Scout");await a.cmd("Advance to 20");
    const expected=await a.cmd("Save"),encoded=await a.saved.inputValue(),trace=await a.cmd("Advance to 190");await a.page.close();
    const b=await fresh();await b.saved.fill(encoded);const c=await b.cmd("Restore");
    assert.ok(c.full&&c.liveView);assert.deepEqual(c.restored,expected);assert.ok(c.displaced.explored[0]>expected.explored[0]+100);
    assert.deepEqual(await b.cmd("Advance to 190"),trace);assert.deepEqual(trace.at(-1).cell,[31,24]);
    assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),{restored:c.restored,displaced:c.displaced,full:c.full,liveView:c.liveView,compared:trace.length});
}finally{await browser.close();}
