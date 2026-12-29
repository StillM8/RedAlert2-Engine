import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const result=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/phobos-innate-effect.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!result.success)throw Error(result.logs.join("\n"));
const bundle=await result.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try {
    const fresh=async()=>{const page=await browser.newPage();page.on("pageerror",err=>errors.push(err.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});
        await page.setContent("<title>Phobos innate timers</title><body></body>");await page.addScriptTag({type:"module",content:bundle});
        return {page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:45000}),
            read:async()=>JSON.parse(await page.locator("output").innerText()),save:page.getByRole("textbox",{name:"Checkpoint"})};
    };
    const run=await fresh();await run.click("Play named effects");await run.click("Advance to 9");
    const first=await run.read();await run.click("Save");const save=await run.save.inputValue();await run.click("Advance to 68");const after=await run.read();
    await run.page.close();const freshPage=await fresh();await freshPage.save.fill(save);await freshPage.click("Restore");
    assert.deepEqual(await freshPage.read(),[first.at(-1)]);await freshPage.click("Advance to 68");assert.deepEqual(await freshPage.read(),after);await freshPage.page.close();
    const stock=await fresh();await stock.click("Play stock control");await stock.click("Advance to 68");const ordinary=await stock.read();
    const damage=(rows:any[])=>[...new Set<number>(rows.slice(1).map((v,i)=>rows[i].hp-v.hp).filter(x=>x>0))].sort((a,b)=>a-b);
    assert.deepEqual(damage([...first,...after]),[6,12]);assert.deepEqual(damage(ordinary),[4]);assert(ordinary.every((r:any)=>r.phase===null));
    await stock.click("Play fractional effects");await stock.click("Advance to 68");assert.deepEqual(damage(await stock.read()),[8,18]);
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"named innate effects: actual hits 6/12 vs stock 4; fractional hits 8/18; fresh tick-9 reload preserved both timers and 59 consecutive damage/identity/phase/hash rows. No commands reissued.");
} finally {await browser.close();}
