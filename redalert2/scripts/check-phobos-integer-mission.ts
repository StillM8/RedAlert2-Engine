import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const pack=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/phobos-integer-mission.browser.ts",import.meta.url))],
    target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!pack.success)throw Error(pack.logs.join("\n"));
const bundle=await pack.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--disable-dev-shm-usage","--mute-audio"]});
try{
    const errors:string[]=[],requests:string[]=[];
    const boot=async()=>{
        const page=await browser.newPage();
        page.on("pageerror",e=>errors.push(e.message));
        await page.route("**/*",r=>{requests.push(r.request().url());return r.abort();});
        await page.setContent("<title>Mission variables</title><body></body>");
        await page.addScriptTag({type:"module",content:bundle});
        return {page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:10000}),
            state:async()=>JSON.parse(await page.locator("output").first().innerText()),save:page.getByRole("textbox",{name:"Campaign save"})};
    };
    const g=await boot();await g.click("Start declared package");
    assert.deepEqual(await g.state(),[-3,70000,256,false,false,false,false]);
    await g.click("Select first courier");const changed=await g.state();assert.deepEqual(changed,[-15,70015,256,true,false,false,true]);
    await g.click("Save game");const saved=await g.save.inputValue();assert(saved.length>500);
    await g.page.close();
    const cold=await boot();await cold.save.fill(saved);await cold.click("Load saved game");
    assert.deepEqual(await cold.state(),changed);await cold.click("Select other courier");
    const done=await cold.state();assert.deepEqual(done,[-15,256,256,true,true,false,true]);
    await cold.click("Start unversioned package");await cold.click("Select first courier");
    assert.deepEqual(await cold.state(),[null,null,null,false,false,false,false]);
    await cold.click("Start dice mission");await cold.click("Select first courier");await cold.click("Save game");
    const beforeRoll=await cold.save.inputValue();await cold.click("Roll and print");
    const outcome=(await cold.state())[1], printed=JSON.parse(await cold.page.locator("#hud").innerText());
    assert(outcome>=-19 && outcome<=-11);assert.deepEqual(printed,[String(outcome),"-15"]);
    await cold.page.close();const repeat=await boot();await repeat.save.fill(beforeRoll);await repeat.click("Resume dice mission");await repeat.click("Roll and print");
    assert.equal((await repeat.state())[1],outcome);assert.deepEqual(JSON.parse(await repeat.page.locator("#hud").innerText()),printed);
    console.log("same next seeded mission draw and literal HUD messages after fresh-page restore",printed);
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"signed campaign state",changed,"fresh-page restore and subsequent action",done,"stock mixed trigger not partially executed; no network or page errors.");
}finally{await browser.close();}
