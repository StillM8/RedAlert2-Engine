import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const result=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/radar-checkpoint.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!result.success)throw Error(result.logs.join("\n"));
const bundle=await result.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const fresh=async()=>{const page=await browser.newPage();page.on("pageerror",err=>errors.push(err.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});
        await page.setContent("<title>Radar checkpoint</title><body></body>");await page.addScriptTag({type:"module",content:bundle});
        return {page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:45000}),
            read:async()=>JSON.parse(await page.locator("output").innerText()),save:page.getByRole("textbox",{name:"Checkpoint"})};};
    const advance=async(p:Awaited<ReturnType<typeof fresh>>,n:number)=>{await p.click("Advance to "+n);return await p.read();};
    const jammer=await fresh();await jammer.click("Begin jammer");const stationary=(await advance(jammer,5)).at(-1);
    assert.equal(stationary.radar.nextJammerRefreshTick,5);await jammer.click("Save");const encodedJammer=await jammer.save.inputValue();
    await jammer.click("Near");const near=await advance(jammer,45);assert.equal(near.find((r:any)=>r.tick===26).amberDisabled,true);
    await jammer.click("Far");const far=await advance(jammer,110);assert.equal(far.find((r:any)=>r.tick===101).amberDisabled,false);await jammer.page.close();
    const coldJammer=await fresh();await coldJammer.save.fill(encodedJammer);await coldJammer.click("Restore jammer");const jc=await coldJammer.read();
    assert.equal(jc.displaced.radar.nextJammerRefreshTick,10);assert.deepEqual(jc.restored,stationary);
    await coldJammer.click("Near");assert.deepEqual(await advance(coldJammer,45),near);await coldJammer.click("Far");assert.deepEqual(await advance(coldJammer,110),far);
    await coldJammer.page.close();
    const storms=await fresh();await storms.click("Begin storms");await advance(storms,2);await storms.click("Deliver decoy");
    await advance(storms,4);await storms.click("Blue storm");await advance(storms,6);await storms.click("Amber storm");
    const boundary=(await advance(storms,10)).at(-1);assert.deepEqual(boundary.radar.outages.map((e:any)=>[e.ownerIndex,e.effectIndex,e.active]),[[0,1,true],[1,2,false]]);
    assert.equal(boundary.blueDisabled,false);assert.equal(boundary.amberDisabled,true);
    await storms.click("Save");const encodedStorms=await storms.save.inputValue();
    const firstRows=await advance(storms,22),second=firstRows.at(-1);
    assert.deepEqual(second.radar.outages.map((e:any)=>[e.ownerIndex,e.effectIndex,e.active]),[[1,1,false]]);
    await storms.click("Save");const encodedSecond=await storms.save.inputValue();
    const secondRows=await advance(storms,43);assert.deepEqual(secondRows.find((r:any)=>r.tick===34).radar.outages.map((e:any)=>[e.ownerIndex,e.effectIndex]),[[1,0]]);
    assert.deepEqual(secondRows.at(-1).radar.outages,[]);await storms.page.close();
    const coldStorm=await fresh();await coldStorm.save.fill(encodedStorms);await coldStorm.click("Restore storms");const sc=await coldStorm.read();
    assert.equal(sc.displaced.blueDisabled,true);assert.deepEqual(sc.restored,boundary);
    assert.deepEqual(await advance(coldStorm,22),firstRows);assert.deepEqual(await advance(coldStorm,43),secondRows);await coldStorm.page.close();
    const coldSecond=await fresh();await coldSecond.save.fill(encodedSecond);await coldSecond.click("Restore storms");assert.deepEqual((await coldSecond.read()).restored,second);
    assert.deepEqual(await advance(coldSecond,43),secondRows);
    assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);console.log("PASS Chromium",browser.version(),
        "displaced cold checkpoints immediate full hashes exact; jammer 105 actual move records and concurrent two-owner lightning 33+21 records including pending, active, early end and global effect reindex.");
}finally{await browser.close();}
