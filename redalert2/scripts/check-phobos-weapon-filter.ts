import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const result=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/phobos-weapon-filter.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!result.success)throw Error(result.logs.join("\n"));
const bundle=await result.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const fresh=async()=>{const page=await browser.newPage();page.on("pageerror",err=>errors.push(err.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});
        await page.setContent("<title>Phobos weapon eligibility</title><body></body>");await page.addScriptTag({type:"module",content:bundle});
        return {page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:45000}),
            read:async()=>JSON.parse(await page.locator("output").innerText()),save:page.getByRole("textbox",{name:"Checkpoint"})};};
    const advance=async(p:Awaited<ReturnType<typeof fresh>>,n:number)=>{await p.click("Advance to "+n);return await p.read();};
    const normal=await fresh();await normal.click("Begin");await normal.click("Attack");
    const first=await advance(normal,5);assert.equal(first.at(-1).hp,3994);assert.equal(first.at(-1).weapon,"Probe");
    await normal.click("Mark");const active=await advance(normal,10),boundary=active.at(-1);
    assert.equal(boundary.hp,3973);assert.equal(boundary.weapon,"Strike");
    await normal.click("Save");const encoded=await normal.save.inputValue(),rows=await advance(normal,31);
    assert.equal(rows[7].t,18);assert.equal(rows[7].weapon,"Probe");assert.equal(rows[7].phase.times.length,0);
    assert.equal(rows.at(-1).hp,3924);await normal.page.close();
    const cold=await fresh();await cold.save.fill(encoded);await cold.click("Restore");assert.deepEqual((await cold.read()).at(-1),boundary);
    assert.deepEqual(await advance(cold,31),rows);await cold.page.close();
    const wind=await fresh();await wind.click("Begin wind-up");await wind.click("Mark");await advance(wind,1);await wind.click("Attack");
    const wBoundary=(await advance(wind,3)).at(-1);assert.equal(wBoundary.hp,3999);assert.equal(wBoundary.weapon,"Strike");assert.equal(wBoundary.attackState,3);
    await wind.click("Save");const wEncoded=await wind.save.inputValue(),wRows=await advance(wind,22);
    assert.equal(wRows[0].hp,3999);assert.equal(wRows[4].weapon,"Probe");assert.equal(wRows.at(-1).hp,3996);await wind.page.close();
    const wCold=await fresh();await wCold.save.fill(wEncoded);await wCold.click("Restore wind-up");assert.deepEqual((await wCold.read()).at(-1),wBoundary);
    assert.deepEqual(await advance(wCold,22),wRows);
    assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);console.log("PASS Chromium",browser.version(),"unchanged order 3/20/3 HP at group activation/expiry and no stale 20HP wind-up shot; fresh binary restores match 21+19 full HP/ID/filter/state/hash records.");
}finally{await browser.close();}
