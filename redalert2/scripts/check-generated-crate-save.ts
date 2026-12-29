import { chromium } from "playwright";
import assert from "node:assert/strict";
const result=await Bun.build({
    entrypoints:[import.meta.dir+"/fixtures/generated-crate-save.browser.ts"],target:"browser",format:"esm",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false","process.env.NODE_ENV":JSON.stringify("production")},
});
if(!result.success)throw Error(result.logs.map(l=>l.message).join("\n"));
const code=await result.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
const origin="http://127.0.0.1:4000",errors:string[]=[],unexpected:string[]=[];
try{
    const fresh=async()=>{
        const context=await browser.newContext({serviceWorkers:"block"});
        await context.route("**/*",route=>{
            const url=new URL(route.request().url());
            if(url.origin===origin&&url.pathname==="/generated-crate-save")
                return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored generated collectible game save</title><script type="module" src="/bundle.js"></script>'});
            if(url.origin===origin&&url.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:code});
            unexpected.push(url.toString());return route.abort();
        });
        await context.routeWebSocket("**/*",socket=>{unexpected.push(socket.url());socket.close();});
        const page=await context.newPage();
        page.on("pageerror",e=>errors.push(e.message));
        page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
        await page.goto(origin+"/generated-crate-save");
        return {context,page,click:(label:string)=>page.getByRole("button",{name:label,exact:true}).click({timeout:45000}),
            select:page.getByRole("combobox",{name:"Scenario"}),save:page.getByRole("textbox",{name:"Checkpoint"}),
            read:async()=>JSON.parse(await page.locator("output").innerText())};
    };
    const initialHashes:number[]=[];
    for(const mode of ["ordinary","scripted","expiry","partial-expiry"]){
        const a=await fresh();await a.select.selectOption(mode);await a.click("Begin");
        const boundary=await a.read();initialHashes.push(boundary.hash);
        assert.equal(boundary.tick,mode==="partial-expiry"?117:19);
        assert.equal(boundary.registry.crates.length,mode==="partial-expiry"?4:5);
        assert.equal(boundary.staticCount,1);await a.click("Save");const data=await a.save.inputValue();
        await a.click("Continue");const expected=await a.read();
        if(mode==="expiry"||mode==="partial-expiry")
            assert.deepEqual(expected.drops,mode==="partial-expiry"?[121,137,151,157]:[117,121,137,151,157]);
        else {
            assert.deepEqual(expected.credits,[mode==="scripted"?5000:460,460,460,460,0]);
            assert.equal(expected.final.hp,200);
        }
        assert.equal(expected.final.registry.crates.length,0);assert.equal(expected.final.staticCount,1);
        await a.context.close();

        const b=await fresh();await b.save.fill(data);await b.click("Restore");
        const loaded=await b.read();assert.notEqual(loaded.displaced.hash,boundary.hash);
        assert.deepEqual(loaded.restored,boundary);assert.deepEqual(loaded.repeat,boundary);
        await b.click("Corrupt geometry");const rejected=await b.read();
        assert.match(rejected.error,/crate/i);assert.equal(rejected.unchanged,true);assert.deepEqual(rejected.before,rejected.after);
        await b.click("Continue");assert.deepEqual(await b.read(),expected);
        await b.context.close();
        console.log("PASS cold generated collectible",mode,{boundary:boundary.tick,rows:boundary.registry.crates.length,
            continuation:expected.traces.length,drops:expected.drops,credits:expected.credits});
    }
    assert.notEqual(initialHashes[0],initialHashes[1]);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
    console.log("PASS Chromium",browser.version(),"4 independently reconstructed authored games, exact crate data, immutable overlay and expiry; no unexpected network or page errors");
}finally{await browser.close();}
