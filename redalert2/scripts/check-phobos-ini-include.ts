import {chromium} from "playwright";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const pack=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/phobos-ini-include.browser.ts",import.meta.url))],target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!pack.success)throw Error(pack.logs.join("\n"));
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try {
    const errors:string[]=[],requests:string[]=[],bundle=await pack.outputs[0].text();
    const boot=async()=>{const page=await browser.newPage();
    page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",r=>{requests.push(r.request().url());return r.abort();});
    await page.setContent("<title>INI includes</title><body></body>");await page.addScriptTag({type:"module",content:bundle});
    const click=(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:10000});
    const read=async()=>JSON.parse(await page.locator("output").innerText());
    return {page,click,read,save:page.getByRole("textbox",{name:"Saved battle"})};};
    const first=await boot(),{click,read}=first;
    for(const [caseName,damage] of [["Included rules",19],["Included map",17],["Edition without switch",7],["Switch without edition",7]] as const){
        await click(caseName);const initial=await read();await click("Attack depot");const result=await read();assert.equal(initial[1]-result[1],damage);
        console.log(caseName,initial,result);
    }
    await click("Included map");await click("Attack depot");await click("Stop attacker");await click("Save battle");
    const checkpoint=await first.save.inputValue(), atSave=await read();await click("Continue battle");const continued=await read();
    assert.equal(atSave[1]-continued[1],17);await first.page.close();
    const cold=await boot();await cold.save.fill(checkpoint);await cold.click("Restore with changed data");
    assert.match(await cold.page.locator("#reason").innerText(),/differs from the saved match/);
    await cold.click("Restore battle");assert.equal(await cold.page.locator("#reason").innerText(),"");assert.deepEqual(await cold.read(),atSave);await cold.click("Continue battle");assert.deepEqual(await cold.read(),continued);
    console.log("Cold restore rejected changed dependency; matching restored HP/tick and subsequent hit:",atSave,continued);
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);console.log("PASS Chromium",browser.version(),"four authored campaign order/INI controls, zero page errors or network requests.");
} finally{await browser.close();}
