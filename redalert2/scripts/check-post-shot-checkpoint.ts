import { chromium } from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const build=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/post-shot-checkpoint.browser.ts",import.meta.url))],
target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!build.success) throw Error(build.logs.join("\n"));
const code=await build.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const fresh=async()=>{
        const page=await browser.newPage();
        page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",r=>{requests.push(r.request().url());return r.abort();});
        await page.setContent("<title>Post-shot rollback</title><body></body>");await page.addScriptTag({type:"module",content:code});
        return {page,cmd:async(name:string)=>{await page.getByRole("button",{name,exact:true}).click();return JSON.parse(await page.locator("output").innerText());},
            saved:page.getByRole("textbox",{name:"Checkpoint"})};
    };
    for(const mode of ["Promotion","No promotion"]){
        const a=await fresh();await a.cmd(mode);await a.cmd("First kill by 0");
        const expected=await a.cmd("Save"),encoded=await a.saved.inputValue(),trace=await a.cmd("Continue");await a.page.close();
        const b=await fresh();await b.cmd(mode);const alt=await b.cmd("First kill by 1");assert.notEqual(alt.hash,expected.hash);
        await b.saved.fill(encoded);assert.deepEqual(await b.cmd("Restore"),expected);
        assert.equal(expected.live,false);assert.equal(expected.equipped,mode==="No promotion");
        assert.equal(expected.rank.level,mode==="Promotion"?1:0);
        assert.deepEqual(await b.cmd("Continue"),trace);await b.page.close();
        console.log("PASS",mode,{version:browser.version(),saved:expected,nextKill:trace[0],compared:trace.length});
    }
    assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
}finally{await browser.close();}
