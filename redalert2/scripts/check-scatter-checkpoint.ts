import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const result=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/scatter-checkpoint.browser.ts",import.meta.url))],target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!result.success)throw Error(result.logs.join("\n"));
const bundle=await result.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const fresh=async()=>{
        const page=await browser.newPage();page.on("pageerror",err=>errors.push(err.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});
        await page.setContent("<title>Player ground Scatter checkpoint</title><body></body>");
        await page.addScriptTag({type:"module",content:bundle});
        return {page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:45000}),read:async()=>JSON.parse(await page.locator("output").innerText()),save:page.getByRole("textbox",{name:"Checkpoint"})};
    };
    const advance=async(p:Awaited<ReturnType<typeof fresh>>,n:number)=>{await p.click("Advance to "+n);return await p.read();};
    for(const kind of ["drive","foot"]){
        const p=await fresh();await p.click("Begin "+kind);await p.click("Scatter");
        const boundary=(await advance(p,5)).at(-1);
        assert.equal(boundary.task.type,"player-ground-scatter");assert.equal(boundary.concrete,true);
        assert.equal(boundary.sharedLinePath,true);assert.ok(boundary.reservedIndices.length>0);
        await p.click("Save");const encoded=await p.save.inputValue(),first=await advance(p,65);
        assert.deepEqual(first.at(-1).cell,[boundary.task.targetTile.rx,boundary.task.targetTile.ry]);
        const afterFirst=first.at(-1);assert.equal(afterFirst.task,null);assert.deepEqual(afterFirst.occupied,[afterFirst.cell]);
        await p.click("Scatter");const second=await advance(p,125),afterSecond=second.at(-1);
        assert.equal(afterSecond.task,null);assert.notEqual(second[0].rngIndex,afterFirst.rngIndex);
        assert.notDeepEqual(afterSecond.cell,afterFirst.cell);assert.deepEqual(afterSecond.occupied,[afterSecond.cell]);
        await p.page.close();
        const c=await fresh();await c.save.fill(encoded);await c.click("Restore "+kind);
        const restored=await c.read();assert.equal(restored.displaced.task,null);
        assert.notDeepEqual(restored.displaced.position,boundary.position);
        assert.deepEqual(restored.restored,boundary);assert.deepEqual(restored.repeat,boundary);
        assert.deepEqual(await advance(c,65),first);await c.click("Scatter");assert.deepEqual(await advance(c,125),second);
        await c.page.close();
        console.log("PASS",kind,{savedTick:boundary.tick,hash:boundary.hash,rngIndex:boundary.rngIndex,position:boundary.position,first:afterFirst.cell,second:afterSecond.cell,continuation:first.length+second.length});
    }
    assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"player ground Scatter checkpoint; no network or page errors");
}finally{await browser.close();}
