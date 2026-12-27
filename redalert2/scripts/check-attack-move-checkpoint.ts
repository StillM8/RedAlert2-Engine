import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const result=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/attack-move-checkpoint.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!result.success)throw Error(result.logs.join("\n"));
const bundle=await result.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try {
    const fresh=async()=>{const page=await browser.newPage();page.on("pageerror",err=>errors.push(err.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});
        await page.setContent("<title>Attack-move route</title><body></body>");await page.addScriptTag({type:"module",content:bundle});
        return {page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:45000}),
            read:async()=>JSON.parse(await page.locator("output").innerText()),save:page.getByRole("textbox",{name:"Checkpoint"})};
    };
    const live=await fresh();await live.click("Send attack-move to cell");
    const saved=[];const rows=[];
    for(const boundary of [9,136,288]){
        await live.click("Advance to "+boundary);const values=await live.read();rows.push(...values);
        if(boundary<288){await live.click("Save match");saved.push({boundary,encoded:await live.save.inputValue()});}
    }
    await live.page.close();assert.equal(rows.length,288);
    assert.equal(rows[8].type,"attack-move");assert.equal(rows[8].acquired,null);
    assert.equal(rows[133].acquired,rows[133].depot);assert.equal(rows[134].hp,22);assert.equal(rows[135].slot,true);
    assert.equal(rows[143].hp,0);assert.deepEqual(rows.at(-1).cell,[28,23]);assert.equal(rows.at(-1).type,null);
    for(const {boundary,encoded} of saved){
        const cold=await fresh();await cold.save.fill(encoded);await cold.click("Load match");
        assert.deepEqual(await cold.read(),[rows[boundary-1]]);await cold.click("Advance to 288");assert.deepEqual(await cold.read(),rows.slice(boundary));
        await cold.page.close();
    }
    assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"two fresh attack-move reloads: 279 + 152 exact subsequent ticks; cell order only; opportunistic acquire 134, hit 135, target removed 144, original destination (28,23), order complete.");
} finally {await browser.close();}
