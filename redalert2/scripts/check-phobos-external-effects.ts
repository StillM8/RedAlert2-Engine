import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const result=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/phobos-external-effects.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!result.success)throw Error(result.logs.join("\n"));
const bundle=await result.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try {
    const fresh=async()=>{const page=await browser.newPage();page.on("pageerror",err=>errors.push(err.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});
        await page.setContent("<title>Phobos incoming effects</title><body></body>");await page.addScriptTag({type:"module",content:bundle});
        return {page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:45000}),
            read:async()=>JSON.parse(await page.locator("output").innerText()),save:page.getByRole("textbox",{name:"Checkpoint"})};
    };
    const start=await fresh();await start.click("Begin");await start.click("Mark");await start.click("Advance to 5");const boundary=(await start.read()).at(-1);
    assert.equal(boundary.hp,3980);assert.deepEqual(boundary.phase.external,[{name:"Expose",original:12}]);
    await start.click("Save");const encoded=await start.save.inputValue();await start.click("Advance to 35");const expiry=await start.read();
    assert(expiry.some((r:any)=>!r.phase.times.length));await start.page.close();
    const cold=await fresh();await cold.save.fill(encoded);await cold.click("Restore");assert.deepEqual((await cold.read()).at(-1),boundary);
    await cold.click("Advance to 35");assert.deepEqual(await cold.read(),expiry);await cold.page.close();
    const sequence=async(p:Awaited<ReturnType<typeof fresh>>)=>{await p.click("Refresh");await p.click("Advance to 7");const second=await p.read();
        assert.equal(second.at(-1).hp,3960);assert.equal(second.at(-1).phase.times.length,1);
        await p.click("Remove");await p.click("Advance to 10");const end=await p.read();assert.equal(end.at(-1).hp,3952);assert.equal(end.at(-1).phase.times.length,0);return [...second,...end];};
    const orig=await fresh();await orig.click("Begin");await orig.click("Mark");await orig.click("Advance to 5");const live=await sequence(orig);await orig.page.close();
    const saved=await fresh();await saved.save.fill(encoded);await saved.click("Restore");assert.deepEqual(await sequence(saved),live);
    assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);console.log("PASS Chromium",browser.version(),"ordinary 20/20/8 HP hits; two fresh loads matched passive expiration (30 ticks) and refresh/removal orders (5 ticks), IDs/HP/timers/hashes.");
} finally {await browser.close();}
