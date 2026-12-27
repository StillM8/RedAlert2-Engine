import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const result=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/phobos-powered-effects.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!result.success)throw Error(result.logs.join("\n"));
const bundle=await result.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const fresh=async()=>{const page=await browser.newPage();page.on("pageerror",err=>errors.push(err.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});
        await page.setContent("<title>Phobos powered effects</title><body></body>");await page.addScriptTag({type:"module",content:bundle});
        return {page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:45000}),
            read:async()=>JSON.parse(await page.locator("output").innerText()),save:page.getByRole("textbox",{name:"Checkpoint"})};};
    const advance=async(p:Awaited<ReturnType<typeof fresh>>,n:number)=>{await p.click("Advance to "+n);return await p.read();};
    const original=await fresh();await original.click("Begin");await original.click("Attack");
    const online=await advance(original,5);assert.equal(online.at(-1).hp,9995);
    await original.click("Capture provider");const transition=await advance(original,28),low=transition.at(-1);
    assert.equal(low.gridOwner,"Lead");assert.deepEqual(low.guard,{power:40,drain:50,level:0});
    assert.equal(transition.find((r:any)=>r.t===26).phase.times[0].online,true);
    assert.equal(low.phase.times[0].online,false);assert.equal(low.phase.times[1].duration,72);
    await original.click("Save");const encodedLow=await original.save.inputValue();
    const offline=await advance(original,115);assert.equal(offline.at(-1).hp,9715);
    assert.equal(offline.find((r:any)=>r.t===100).phase.times[1].removed,true);
    await original.click("Capture recipient");const capture=await advance(original,157),owned=capture.at(-1);
    assert.equal(owned.owner,"Lead");assert.deepEqual(owned.lead,{power:100,drain:50,level:1});
    assert.equal(capture.find((r:any)=>r.t===155).phase.times[0].online,false);
    assert.equal(owned.phase.times[0].online,true);assert.equal(owned.phase.times[1].removed,true);
    await original.click("Save");const encodedOwned=await original.save.inputValue();
    const preforce=await advance(original,160);await original.click("Force attack");
    const force=await advance(original,181);assert.equal(force[0].hp,9700);assert.equal(force.at(-1).hp,9670);
    await original.page.close();
    const cold=await fresh();await cold.save.fill(encodedLow);await cold.click("Restore");assert.deepEqual((await cold.read()).at(-1),low);
    assert.deepEqual(await advance(cold,115),offline);await cold.click("Capture recipient");assert.deepEqual(await advance(cold,157),capture);
    assert.deepEqual(await advance(cold,160),preforce);await cold.click("Force attack");assert.deepEqual(await advance(cold,181),force);await cold.page.close();
    const after=await fresh();await after.save.fill(encodedOwned);await after.click("Restore");assert.deepEqual((await after.read()).at(-1),owned);
    assert.deepEqual(await advance(after,160),preforce);await after.click("Force attack");assert.deepEqual(await advance(after,181),force);await after.page.close();
    const e=await fresh();await e.click("Begin EMP");await e.click("Attack");const eBoundary=(await advance(e,4)).at(-1);
    assert.equal(eBoundary.emp,5);assert.equal(eBoundary.phase.times[0].online,false);await e.click("Save");const eCheckpoint=await e.save.inputValue();
    const eRows=await advance(e,25);assert.equal(eRows.find((r:any)=>r.t===9).emp,0);assert.equal(eRows.find((r:any)=>r.t===10).phase.times[0].online,true);
    await e.page.close();const eCold=await fresh();await eCold.save.fill(eCheckpoint);await eCold.click("Restore EMP");assert.deepEqual((await eCold.read()).at(-1),eBoundary);
    assert.deepEqual(await advance(eCold,25),eRows);
    assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);console.log("PASS Chromium",browser.version(),"actual power provider capture, 5/30/15 HP damage, online latch and expiry after changing owner; exact 153+24+21 cold records, including real EMP recovery.");
}finally{await browser.close();}
