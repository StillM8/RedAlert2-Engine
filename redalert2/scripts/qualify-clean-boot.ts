// Production boot without Vite, browser routes, picker overrides or preloaded storage.
// Run after bun run build: bun scripts/qualify-clean-boot.ts
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, type Browser } from "playwright";
const dir = resolve(import.meta.dir, "../dist");
const index = await readFile(resolve(dir,"index.html"));
const digest = (v:Uint8Array) => createHash("sha256").update(v).digest("hex");
const executable = process.env.RA2_CHROMIUM || undefined;
const server = spawn("python3", ["-u", "-c", [
    "import http.server",
    "s=http.server.ThreadingHTTPServer(('127.0.0.1',0),http.server.SimpleHTTPRequestHandler)",
    "print(s.server_port,flush=True)",
    "s.serve_forever()",
].join("\n")], {cwd:dir, stdio:["ignore","pipe","ignore"]});
let browser:Browser|undefined;
try {
    const port=await new Promise<number>((done,fail)=>{
        const timer=setTimeout(()=>fail(Error("Static server did not start")),10000);
        let out="";
        server.stdout.on("data",d=>{out+=String(d);if (/^\d+\r?\n/.test(out)) {clearTimeout(timer);done(Number(out.trim()));}});
        server.on("error",e=>{clearTimeout(timer);fail(e);});
        server.on("exit",c=>{clearTimeout(timer);fail(Error("Static server exited: "+c));});
    });
    const origin="http://127.0.0.1:"+port;
    browser=await chromium.launch({executablePath:executable,
        args:["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"]});
    // Real pristine context, default service-worker behavior, no init script and
    // no network interception. Only host resolution prevents external connections.
    const context=await browser.newContext({viewport:{width:1366,height:768}});
    const page=await context.newPage(), errors:string[]=[], external:string[]=[];
    page.on("pageerror", e=>errors.push(e.message));
    page.on("request", r=>{const u=new URL(r.url());if (["http:","https:","ws:","wss:"].includes(u.protocol)&&u.origin!==origin) external.push(u.origin);});
    const reply=await page.goto(origin+"/",{waitUntil:"domcontentloaded",timeout:60000});
    assert.ok(reply?.ok(), "The compiled root returned HTTP "+reply?.status());
    assert.equal(digest(await reply.body()),digest(index),"Not the intended dist/index.html");
    await page.locator(".game-res-box").waitFor({state:"visible",timeout:30000}).catch(async error=>{
        throw Error("Compiled app did not render original-file setup: "+errors.join("; ")+" / "+(await page.locator("body").innerText()).slice(0,200),{cause:error});
    });
    assert.ok(await page.getByRole("button",{name:"Close"}).isVisible());
    assert.ok(await page.locator('.game-res-box input[type="url"]').isVisible());
    const state=await page.evaluate(async()=>{
        await new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())));
        return {crossOriginIsolated,secureContext:isSecureContext,hadServiceWorkerController:!!navigator.serviceWorker?.controller,
            recognisableSetup:!!document.querySelector(".game-res-box"),visibleButtons:document.querySelectorAll(".game-res-box button").length};
    });
    assert.ok(state.recognisableSetup&&state.visibleButtons>0);
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log(JSON.stringify({test:"plain static dist root",indexSHA256:digest(index),...state,pageErrors:errors,externalRequests:external}));
} finally {try{await browser?.close();} finally{server.kill();}}
