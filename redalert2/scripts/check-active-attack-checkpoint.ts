import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const result=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/active-attack-checkpoint.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!result.success)throw Error(result.logs.join("\n"));
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const bundle=await result.outputs[0].text(),errors:string[]=[],requests:string[]=[];
    const boot=async()=>{const page=await browser.newPage();page.on("pageerror",err=>errors.push(err.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});
        await page.setContent("<title>Active order checkpoint</title><body></body>");await page.addScriptTag({type:"module",content:bundle});
        return {page,click:(n:string)=>page.getByRole("button",{name:n,exact:true}).click({timeout:15000}),
            state:async()=>JSON.parse(await page.locator("output").innerText()),values:async()=>JSON.parse(await page.locator("#ticks").innerText()),
            save:page.getByRole("textbox",{name:"Saved battle"})};
    };
    const live=await boot();await live.click("Start battle");await live.click("Attack depot");
    const initial=await live.state();assert.equal(initial.hp,189);assert.equal(initial.task.weapon.slot,1);assert.equal(initial.weapon.burstsLeft,2);
    await live.click("Save active order");const encoded=await live.save.inputValue();await live.click("Continue without orders");
    const baseline=await live.values();await live.page.close();
    const cold=await boot();await cold.save.fill(encoded);await cold.click("Load battle");assert.deepEqual(await cold.state(),initial);
    await cold.click("Continue without orders");assert.deepEqual(await cold.values(),baseline);assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"95 tick rows identical including HP, IDs, weapon slot, cooldown, burst index and game hash. Hits:",
        baseline.filter((row:any,i:number)=>row[1]!== (i?baseline[i-1][1]:initial.hp)).map((row:any)=>[row[0],row[1]]));
}finally{await browser.close();}
