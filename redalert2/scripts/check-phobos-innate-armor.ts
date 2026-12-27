import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const result=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/phobos-innate-armor.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!result.success)throw Error(result.logs.join("\n"));
const bundle=await result.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try {
    const fresh=async()=>{const page=await browser.newPage();page.on("pageerror",err=>errors.push(err.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});
        await page.setContent("<title>Phobos armor</title><body></body>");await page.addScriptTag({type:"module",content:bundle});
        return {page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:45000}),
            read:async()=>JSON.parse(await page.locator("output").innerText()),save:page.getByRole("textbox",{name:"Checkpoint"})};
    };
    const run=await fresh();await run.click("Fire Pale");await run.click("Advance to 6");const first=await run.read();
    await run.click("Save");const encoded=await run.save.inputValue();await run.click("Advance to 55");const after=await run.read();await run.page.close();
    const cold=await fresh();await cold.save.fill(encoded);await cold.click("Restore");assert.deepEqual(await cold.read(),[first.at(-1)]);
    await cold.click("Advance to 55");assert.deepEqual(await cold.read(),after);
    const hits=(rows:any[])=>[...new Set<number>(rows.slice(1).map((r,i)=>rows[i].hp-r.hp).filter(x=>x>0))].sort((a,b)=>a-b);
    assert.deepEqual(hits([...first,...after]),[5,30]);
    for(const [wh,want] of [["Ochre",[15,30]],["Clear",[15,30]],["Stock",[60]]] as const){
        await cold.click("Fire "+wh);await cold.click("Advance to 55");assert.deepEqual(hits(await cold.read()),want);}
    assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"actual 60-damage projectile: allowed 5/30, disallowed or unlisted 15/30, stock 60; 49 exact subsequent ticks after fresh reload.");
} finally {await browser.close();}
