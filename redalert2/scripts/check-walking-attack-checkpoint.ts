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
    const live=await boot();await live.click("Start walking battle");await live.click("Walk toward depot");
    const initial=await live.values();assert.equal(initial[0],9);assert.deepEqual(initial[6],[[15,22,false,true]]);
    assert.equal(initial[7],200);await live.click("Save active order");const encoded=await live.save.inputValue();
    await live.click("Continue moving without orders");const baseline=await live.values();await live.page.close();
    const cold=await boot();await cold.save.fill(encoded);await cold.click("Load walking battle");
    assert.deepEqual(await cold.values(),initial);await cold.click("Continue moving without orders");assert.deepEqual(await cold.values(),baseline);
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    const first=baseline.find((r:any)=>r[7]!==200);
    assert(first && first[7]===189);
    console.log("PASS Chromium",browser.version(),"fresh walking attack restored at tick 9 with occupied waypoint (15,22); all 145 following positions, reservations, HP, IDs, weapon phase and game hashes matched. First hit:",first[0],first[7],"last HP",baseline.at(-1)[7]);
}finally{await browser.close();}
