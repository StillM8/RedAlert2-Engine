import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const result=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/phobos-group-removal.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!result.success)throw Error(result.logs.join("\n"));
const bundle=await result.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const fresh=async()=>{const page=await browser.newPage();page.on("pageerror",err=>errors.push(err.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});
        await page.setContent("<title>Phobos group removal</title><body></body>");await page.addScriptTag({type:"module",content:bundle});
        return {page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:45000}),
            read:async()=>JSON.parse(await page.locator("output").innerText()),save:page.getByRole("textbox",{name:"Checkpoint"})};};
    const start=await fresh();await start.click("Begin");await start.click("First marker");await start.click("Advance to 15");
    await start.click("Second marker");await start.click("Advance to 20");const boundary=(await start.read()).at(-1);
    assert.equal(boundary.hp,3820);const ids=boundary.phase.external.map((e:any)=>e.invoker);assert.equal(ids.length,3);assert.equal(ids[0],ids[1]);assert.notEqual(ids[1],ids[2]);
    await start.click("Save");const encoded=await start.save.inputValue();await start.click("Group removal");await start.click("Advance to 42");
    const rows=await start.read();assert.equal(rows[0].hp,3804);assert.deepEqual(rows[0].phase.external.map((e:any)=>e.invoker),[ids[2]]);
    assert.equal(rows[13].phase.times.length,0);await start.page.close();
    const cold=await fresh();await cold.save.fill(encoded);await cold.click("Restore");assert.deepEqual((await cold.read()).at(-1),boundary);
    await cold.click("Group removal");await cold.click("Advance to 42");assert.deepEqual(await cold.read(),rows);
    assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);console.log("PASS Chromium",browser.version(),"group-only clearing removed two of three cumulatives with min2/max1; 16 HP, newest invoker retains remaining stack, exact cold continuation 22 records and expiry.");
}finally{await browser.close();}
