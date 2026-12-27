import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const result=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/scatter-turn-checkpoint.browser.ts",import.meta.url))],target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!result.success)throw Error(result.logs.join("\n"));
const bundle=await result.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const fresh=async()=>{
        const page=await browser.newPage();page.on("pageerror",err=>errors.push(err.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});
        await page.setContent("<title>Player Scatter stationary Drive turn checkpoint</title><body></body>");
        await page.addScriptTag({type:"module",content:bundle});
        return {page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:45000}),read:async()=>JSON.parse(await page.locator("output").innerText()),save:page.getByRole("textbox",{name:"Checkpoint"})};
    };
    const advance=async(p:Awaited<ReturnType<typeof fresh>>,n:number)=>{await p.click("Advance to "+n);return await p.read();};
    for(const tick of [66,69,71]){
        const p=await fresh();await p.click("Begin");await p.click("Scatter");const first=(await advance(p,65)).at(-1);
        assert.deepEqual(first.cell,[20,22]);assert.equal(first.task,null);
        await p.click("Scatter");const boundary=(await advance(p,tick)).at(-1);
        assert.equal(boundary.task.type,"player-ground-scatter");assert.equal(boundary.task.version,2);
        assert.equal(boundary.concreteTurn,true);assert.equal(boundary.task.children[0].children[0].direction,180);
        assert.equal(boundary.direction,tick===66?270:tick===69?206.71875:180);
        assert.equal(boundary.spin,tick===69?-21.09375:0);assert.deepEqual(boundary.position,first.position);
        assert.equal(boundary.waypointAlias,true);assert.deepEqual(boundary.reservedIndices,[]);
        await p.click("Save");const encoded=await p.save.inputValue(),middle=await advance(p,125),arrived=middle.at(-1);
        assert.ok(middle.some((r:any)=>r.task?.type==="player-ground-scatter"&&r.task.version===1));
        assert.equal(arrived.task,null);assert.deepEqual(arrived.cell,[20,23]);
        await p.click("Scatter");const tail=await advance(p,195);assert.notEqual(tail[0].rngIndex,arrived.rngIndex);
        assert.equal(tail.at(-1).task,null);assert.deepEqual(tail.at(-1).occupied,[tail.at(-1).cell]);
        await p.page.close();
        const c=await fresh();await c.save.fill(encoded);await c.click("Restore");const restored=await c.read();
        assert.equal(restored.displaced.task,null);assert.deepEqual(restored.displaced.cell,[20,23]);
        assert.deepEqual(restored.restored,boundary);assert.deepEqual(restored.repeat,boundary);
        assert.deepEqual(await advance(c,125),middle);await c.click("Scatter");assert.deepEqual(await advance(c,195),tail);
        await c.page.close();
        console.log("PASS Drive turn",{tick,direction:boundary.direction,spin:boundary.spin,hash:boundary.hash,rngIndex:boundary.rngIndex,end:tail.at(-1).cell,continuation:middle.length+tail.length});
    }
    assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"player stationary Drive Scatter turn; no network or page errors");
}finally{await browser.close();}
