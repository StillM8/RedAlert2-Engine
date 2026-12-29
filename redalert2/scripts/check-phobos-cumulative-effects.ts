import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const result=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/phobos-cumulative-effects.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!result.success)throw Error(result.logs.join("\n"));
const bundle=await result.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try {
    const fresh=async()=>{const page=await browser.newPage();page.on("pageerror",err=>errors.push(err.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});
        await page.setContent("<title>Phobos cumulative effects</title><body></body>");await page.addScriptTag({type:"module",content:bundle});
        return {page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:45000}),
            read:async()=>JSON.parse(await page.locator("output").innerText()),save:page.getByRole("textbox",{name:"Checkpoint"})};};
    const advance=async(p:Awaited<ReturnType<typeof fresh>>,n:number)=>{await p.click("Advance to "+n);return await p.read();};
    const original=await fresh();await original.click("Begin");await original.click("First marker");
    const early=await advance(original,7),firstBoundary=early.at(-1);assert.equal(firstBoundary.hp,3940);
    assert.equal(firstBoundary.phase.times.length,2);await original.click("Save");const encodedA=await original.save.inputValue();
    const capped=await advance(original,15);assert.equal(capped.at(-1).hp,3900);assert.deepEqual(capped[3].phase.times.map((s:any)=>s.duration),[18,13]);
    await original.click("Second marker");const distinct=await advance(original,20),secondBoundary=distinct.at(-1);
    assert.equal(secondBoundary.hp,3820);assert.equal(secondBoundary.phase.external.length,3);
    const ids=secondBoundary.phase.external.map((e:any)=>e.invoker);assert.equal(ids[0],ids[1]);assert.notEqual(ids[0],ids[2]);
    await original.click("Save");const encodedB=await original.save.inputValue();
    await original.click("Remove");const removed=await advance(original,42);assert.equal(removed[0].hp,3788);
    assert.deepEqual(removed[0].phase.external.map((e:any)=>e.invoker),[ids[0],ids[2]]);
    assert.equal(removed[3].phase.times.length,1);assert.equal(removed[13].phase.times.length,0);await original.page.close();
    const coldA=await fresh();await coldA.save.fill(encodedA);await coldA.click("Restore");assert.deepEqual((await coldA.read()).at(-1),firstBoundary);
    assert.deepEqual(await advance(coldA,15),capped);await coldA.click("Second marker");assert.deepEqual(await advance(coldA,20),distinct);
    await coldA.click("Remove");assert.deepEqual(await advance(coldA,42),removed);await coldA.page.close();
    const coldB=await fresh();await coldB.save.fill(encodedB);await coldB.click("Restore");assert.deepEqual((await coldB.read()).at(-1),secondBoundary);
    await coldB.click("Remove");assert.deepEqual(await advance(coldB,42),removed);
    assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);console.log("PASS Chromium",browser.version(),"20/40/40/80/32 HP deltas; same-source cap, distinct-invoker overflow, oldest removal; fresh checkpoints at ticks 7/20 match 35/22 subsequent ordered records including expiry, IDs, HP, source/phase and complete hashes.");
} finally {await browser.close();}
