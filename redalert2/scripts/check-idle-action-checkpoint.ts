import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const result=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/idle-checkpoint.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!result.success)throw Error(result.logs.join("\n"));
const bundle=await result.outputs[0].text(), errors:string[]=[], requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const fresh=async()=>{
        const page=await browser.newPage();
        page.on("pageerror",err=>errors.push(err.message));
        await page.route("**/*",r=>{requests.push(r.request().url());return r.abort();});
        await page.setContent("<title>Infantry checkpoint</title>");
        await page.addScriptTag({type:"module",content:bundle});
        return {page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:45000}),
            read:async()=>JSON.parse(await page.locator("output").innerText()),save:page.getByRole("textbox",{name:"Checkpoint"})};
    };
    for(const tick of [1,4,13,14]){
        const p=await fresh(); await p.click("Begin"); await p.click("Advance to "+tick); await p.click("Save");
        const expected=await p.read(), encoded=await p.save.inputValue();
        await p.click("Advance to 65"); const idle=await p.read();
        assert.deepEqual([expected,...idle].filter(row=>row.due).map(row=>row.tick),[14,26,39,54]);
        await p.click("Move"); await p.click("Advance to 145"); const walk=await p.read();
        assert.ok(walk.some((row:any)=>row.hasTask));assert.deepEqual(walk.at(-1).cell,[21,22]);
        await p.page.close();
        const c=await fresh(); await c.save.fill(encoded); await c.click("Restore"); const recovered=await c.read();
        assert.notEqual(recovered.displaced.idleHash,expected.idleHash);assert.deepEqual(recovered.restored,expected);
        await c.click("Advance to 65");assert.deepEqual(await c.read(),idle);
        await c.click("Move");await c.click("Advance to 145");assert.deepEqual(await c.read(),walk);
        await c.page.close();console.log("PASS", {tick,hash:expected.hash,due:expected.due,rngIndex:expected.rngIndex,continuation:idle.length+walk.length});
    }
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"fresh-page infantry idle/load/move; no network or page errors");
}finally{await browser.close();}
