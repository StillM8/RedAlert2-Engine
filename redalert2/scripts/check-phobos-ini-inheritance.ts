import {chromium} from "playwright";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const pack=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/phobos-ini-inheritance.browser.ts",import.meta.url))],target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!pack.success)throw Error(pack.logs.join("\n"));
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try {
    const page=await browser.newPage();const errors:string[]=[],requests:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",r=>{requests.push(r.request().url());return r.abort();});
    await page.setContent("<title>INI inheritance</title><body></body>");await page.addScriptTag({type:"module",content:await pack.outputs[0].text()});
    const click=(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:10000});
    const read=async()=>JSON.parse(await page.locator("output").innerText());
    for(const [caseName,damage] of [["Enabled inheritance",17],["Direct override",7],["Edition without switch",0],["Switch without edition",0]] as const){
        await click(caseName);const initial=await read();await click("Attack depot");const result=await read();assert.equal(initial[1]-result[1],damage);
        console.log(caseName,initial,result);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);console.log("PASS Chromium",browser.version(),"four authored campaign order/INI controls, zero page errors or network requests.");
} finally{await browser.close();}
