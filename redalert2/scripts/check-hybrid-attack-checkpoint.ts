// Authored-only fresh-page qualification. No original assets or online services.
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const pack=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/hybrid-attack-checkpoint.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!pack.success)throw Error(pack.logs.join("\n"));
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const bundle=await pack.outputs[0].text(),errors:string[]=[],requests:string[]=[];
    const boot=async()=>{const page=await browser.newPage();page.on("pageerror",error=>errors.push(error.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});
        await page.setContent("<title>Active shield checkpoint</title><body></body>");await page.addScriptTag({type:"module",content:bundle});
        return{page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:15000}),
            state:async()=>JSON.parse(await page.locator("output").innerText()),trace:async()=>JSON.parse(await page.locator("#ticks").innerText()),
            save:page.getByRole("textbox",{name:"Saved shield battle"})};};
    const live=await boot();await live.click("Start shield battle");await live.click("Issue one attack");const at=await live.state();
    assert.equal(at.shieldHp,20);assert.equal(at.bodyHp,200);assert.equal(at.ammo,2);assert.equal(at.primary.burstsLeft,2);assert.equal(at.task.weapon.slot,0);
    await live.click("Save active shield battle");const current=await live.save.inputValue();await live.click("Continue without orders");const baseline=await live.trace();await live.page.close();
    const cold=await boot();await cold.save.fill(current);await cold.click("Load shield battle");assert.deepEqual(await cold.state(),at);
    await cold.click("Continue without orders");const observed=await cold.trace();assert.deepEqual(observed,baseline);assert.equal(observed.length,145);
    const drain=observed.find((v:any)=>v.ammo===0&&v.shieldHp===0),firstHull=observed.find((v:any)=>v.bodyHp<200),reload=observed.find((v:any)=>v.tick>drain.tick&&v.ammo===3&&v.bodyHp<200);
    assert(drain&&firstHull&&reload);assert.equal(firstHull.weapon,"CheckpointHullShot");assert.equal(reload.weapon,"CheckpointHullShot");assert(observed.at(-1).bodyHp<193&&observed.at(-1).bodyHp>0);
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"145 identical shield/ammo/weapon/task/hash tick records, no new attack order or requests. Shield break, hull fallback, reload:",
        [drain,firstHull,reload].map(v=>[v.tick,v.shieldHp,v.bodyHp,v.ammo,v.weapon]));
}finally{await browser.close();}
