// Production boot without Vite, browser routes, picker overrides or preloaded storage.
// Run after bun run build: bun scripts/qualify-clean-boot.ts
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { chromium, type Browser } from "playwright";
const dir = resolve(import.meta.dir, "../dist");
const index = await readFile(resolve(dir,"index.html"));
const digest = (v:Uint8Array) => createHash("sha256").update(v).digest("hex");
const executable = process.env.RA2_CHROMIUM || undefined;
const directoryFallback = process.argv.includes("--directory-fallback");
const bridgeError = process.argv.includes("--desktop-bridge-error");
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
        args:["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1",
              ...(directoryFallback ? ["--disable-blink-features=FileSystemAccessLocal"] : [])]});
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
    // Use the real browser accessibility surface, not the React source or a
    // mocked native bridge. These same visible controls are the first Mac
    // installed-app gate. The Chromium file chooser is NOT Apple's NSOpenPanel.
    const cdp=await context.newCDPSession(page);
    const ax=await cdp.send("Accessibility.getFullAXTree");
    const labels=(role:string)=>ax.nodes.filter(n=>!n.ignored && n.role?.value===role).map(n=>n.name?.value);
    assert.ok(labels("StaticText").includes("Locate original game assets"), "Missing accessible setup title");
    for(const name of ["Select folder...","Select archive..."])
        assert.ok(labels("button").includes(name), "Missing accessible real setup control: "+name);
    if(directoryFallback) {
        assert.equal(await page.evaluate(()=>typeof (window as any).showDirectoryPicker),"undefined",
                     "Fallback check requires the actual browser API to be unavailable");
        const [chooser]=await Promise.all([
            page.waitForEvent("filechooser",{timeout:10000}),
            page.getByRole("button",{name:"Select folder...",exact:true}).click()
        ]);
        assert.ok(await chooser.element().evaluate(node=>node instanceof HTMLInputElement && node.type==="file" && node.webkitdirectory),
                  "Real Select folder control did not open a directory chooser");
        const folder=await mkdtemp(resolve(tmpdir(),"openrts-incomplete-"));
        try {
            await writeFile(resolve(folder,"QA-ONLY.txt"),"Authored test marker. Not game content.\n");
            await chooser.setFiles(folder);
            const error=page.locator(".basic-error-box");
            await error.waitFor({timeout:30000});
            assert.match(await error.innerText(),/file "language\.mix" not found/i);
            await error.getByRole("button").first().click();
            await page.getByRole("button",{name:"Select folder...",exact:true}).waitFor();
            await page.reload({waitUntil:"domcontentloaded"});
            await page.getByRole("button",{name:"Select folder...",exact:true}).waitFor();
        } finally { await rm(folder,{recursive:true,force:true}); }
        console.log("Compiled browser directory-input fallback: authored incomplete folder rejected; chooser recovered after reload. Not a native Mac result.");
    }
    if(bridgeError) {
        // Explicit contract test only. The production UI and @tauri-apps
        // adapters are real; this stub stands in for the OS/Rust return values.
        // Only the separate installed-app test can verify a real native picker.
        const reason="This is not a complete Red Alert 2 / Yuri's Revenge folder. Missing: language.mix, multi.mix, ra2.mix";
        await page.evaluate(reason=>{
            (window as any).__TAURI_INTERNALS__={invoke:async(cmd:string)=>{
                if(cmd==="plugin:dialog|open")return "/authored/incomplete";
                if(cmd==="import_game_directory")throw reason;
                throw new Error("Unexpected stub call: "+cmd);
            }};
        },reason);
        const message=page.waitForEvent("dialog",{timeout:10000}).then(async d=>{
            const text=d.message();
            await d.accept();
            return text;
        });
        await page.getByRole("button",{name:"Select folder...",exact:true}).click();
        assert.equal(await message,reason,"First-run UI hid the native importer's missing-file reason");
        await page.getByRole("button",{name:"Select folder...",exact:true}).waitFor();
        console.log("Compiled first-run UI showed the exact authored Rust string rejection via stubbed desktop IPC. Not a native Mac result.");
    }
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log(JSON.stringify({test:"plain static dist root",indexSHA256:digest(index),...state,pageErrors:errors,externalRequests:external}));
} finally {try{await browser?.close();} finally{server.kill();}}
