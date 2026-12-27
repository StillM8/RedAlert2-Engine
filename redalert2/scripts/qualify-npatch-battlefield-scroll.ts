// B90: offline Chromium input through real DOM focus and production camera math.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const out = await Bun.build({entrypoints:[import.meta.dir+"/../src/test/helpers/BattlefieldScrollFocus.ts"],
    target:"browser", define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!out.success) throw Error(out.logs.map(x=>x.message).join("\n"));
const js=await out.outputs[0].text();
const html=`<!doctype html><canvas tabindex="0" width="300" height="300"></canvas>
<button id="menu">Open menu</button><button id="resume">Resume</button>
<iframe srcdoc="<input aria-label='other document'>"></iframe>
<script type="module">
import {makeScrollFocusScene} from "/scroll.js";
const c=document.querySelector("canvas"),s=window.scene=makeScrollFocusScene(document,c);
document.querySelector("#menu").onclick=()=>s.enabled(false);
document.querySelector("#resume").onclick=()=>{s.enabled(true);c.focus()};
window.observed={blur:0,up:0};
window.addEventListener("blur",()=>window.observed.blur++);
document.addEventListener("keyup",()=>window.observed.up++);
c.focus();
</script>`;
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}), errors:string[]=[];
    const origin="http://127.0.0.1:4012";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());
        if(u.origin!==origin){errors.push("external origin");return r.abort();}
        if(u.pathname==="/scroll.js")return r.fulfill({contentType:"text/javascript",body:js});
        if(u.pathname==="/")return r.fulfill({contentType:"text/html",body:html});
        return r.fulfill({status:404});
    });
    await context.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
    await page.goto(origin);await page.waitForFunction(()=>!!(window as any).scene);
    const frame=(n=1)=>page.evaluate(n=>(window as any).scene.frame(n),n);
    const center=()=>page.evaluate(()=>(window as any).scene.movePointer(150,150));
    await page.keyboard.down("ArrowRight");await page.keyboard.down("ArrowDown");
    assert.deepEqual(await frame(),{x:30,y:30});
    await page.frameLocator("iframe").getByRole("textbox").click();
    assert((await page.evaluate(()=>(window as any).observed.blur))>=1,"browser must actually deliver blur");
    await page.keyboard.up("ArrowRight");await page.keyboard.up("ArrowDown");
    assert.equal(await page.evaluate(()=>(window as any).observed.up),0,"keyups must stay outside battlefield document");
    assert.deepEqual(await frame(5),{x:30,y:30});await page.locator("canvas").focus();await center();
    assert.deepEqual(await frame(5),{x:30,y:30});
    await page.keyboard.down("ArrowLeft");assert.deepEqual(await frame(),{x:0,y:30});
    console.log("PASS real iframe focus and both key releases outside battlefield; return stationary; fresh left moves only left");
    await page.locator("#menu").click();
    // Unlike the iframe, the menu keeps the document focused. Its release must
    // not be needed by the detached battlefield listener and no tick may leak.
    await page.keyboard.up("ArrowLeft");assert.deepEqual(await frame(5),{x:0,y:30});
    await page.locator("#resume").click();await center();assert.deepEqual(await frame(5),{x:0,y:30});
    await page.keyboard.press("ArrowUp");assert.deepEqual(await frame(4),{x:0,y:0});
    console.log("PASS menu disable/reenable while held, fresh centered pointer and single-frame positive tap control");
    assert.deepEqual(errors,[]);console.log("Chromium",browser.version(),"no page errors, external requests or sockets");
}finally{await browser.close();}
