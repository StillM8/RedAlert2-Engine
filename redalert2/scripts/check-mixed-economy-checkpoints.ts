// Two complete authored fixture matches, fresh pages, exact binary saves.
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const pack=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/mixed-economy-checkpoints.browser.ts",import.meta.url))],target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!pack.success)throw Error(pack.logs.join("\n"));
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const code=await pack.outputs[0].text(),errors:string[]=[],requests:string[]=[];
    const boot=async()=>{const page=await browser.newPage();page.on("pageerror",error=>errors.push(error.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});await page.setContent("<title>Mixed effects and cash saves</title><body></body>");await page.addScriptTag({type:"module",content:code});
        return{page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:20000}),
            state:async()=>JSON.parse(await page.locator("output").innerText()),trace:async()=>JSON.parse(await page.locator("#trace").innerText()),
            proof:async()=>JSON.parse(await page.locator("#proof").innerText()),save:page.getByRole("textbox",{name:"Saved authored match"})};};
    const live=await boot();await live.click("Start mixed effects");const m=await live.state(),proof=await live.proof();
    assert.equal(proof.pulse.target.body,200);assert.equal(proof.pulse.witness.body,200);assert.equal(proof.pulse.target.shield,30);assert.equal(proof.pulse.witness.shield,30);
    assert.equal(proof.emp.find((e:any)=>e.which==="target").frames,30);assert.equal(proof.emp.find((e:any)=>e.which==="witness").frames,22);
    assert.deepEqual(proof.shots.map((s:any)=>s.weapon),["LegacyPulse","OrdinaryBlast"]);
    assert.equal(m.target.body,170);assert.equal(m.witness.body,178);assert.equal(m.target.shield,30);assert.equal(m.witness.shield,30);
    await live.click("Save mixed effects");const mixedSave=await live.save.inputValue();await live.click("Continue mixed effects");const mixedRows=await live.trace();await live.page.close();
    const cold=await boot();await cold.save.fill(mixedSave);await cold.click("Load mixed effects");assert.deepEqual(await cold.state(),m);await cold.click("Continue mixed effects");assert.deepEqual(await cold.trace(),mixedRows);assert.equal(mixedRows.length,40);const mixedEnd=await cold.state();assert.equal(mixedEnd.target.emp,0);assert.equal(mixedEnd.witness.emp,0);await cold.page.close();
    const economy=await boot();await economy.click("Start paid cash");const p=await economy.state(),paidProof=await economy.proof();assert.equal(paidProof.refund,50);assert.equal(p.sourceOwner,"Blue");assert.equal(p.plantPresent,false);assert.deepEqual(p.prices,[120,200]);assert(p.queue.items[0].creditsSpent>0);assert(p.income.cooldown>0);
    await economy.click("Save paid cash");const paidSave=await economy.save.inputValue();await economy.click("Continue paid cash");const paidRows=await economy.trace();await economy.page.close();
    const restored=await boot();await restored.save.fill(paidSave);await restored.click("Load paid cash");assert.deepEqual(await restored.state(),p);await restored.click("Continue paid cash");assert.deepEqual(await restored.trace(),paidRows);const paidEnd=await restored.state();assert.deepEqual(paidEnd.scouts.map((s:any)=>s.paid).sort((a:number,b:number)=>a-b),[120,200]);assert.deepEqual(paidEnd.prices,[]);assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"mixed ordinary/EMP area shot HP170/178 shields30/30 and duration30/22, 40 identical post-save ticks; paid-cash checkpoint",paidRows.length,"identical records including quota, credit balances, income, IDs/purchase values120/200 and engine hashes, no new order or requests.");
}finally{await browser.close();}
