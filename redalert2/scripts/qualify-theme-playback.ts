// Usage: RA2_HTTP=1 bun --bun vite --host 127.0.0.1 ; then RA2_PLAYTEST_URL=http://127.0.0.1:4000 bun scripts/qualify-theme-playback.ts
import assert from "node:assert/strict";
import { chromium } from "playwright";
const origin=new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000").origin;
if (!["localhost","127.0.0.1","[::1]"].includes(new URL(origin).hostname)) throw Error("Require loopback");
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM || undefined, args:["--disable-gpu","--renderer-process-limit=1"]});
try {
    const context=await browser.newContext({serviceWorkers:"block",ignoreHTTPSErrors:true});
    let externalCount = 0, errorCount = 0, firstExternal = "", firstError = "";
    const external = (url: string) => { externalCount++; firstExternal ||= url; };
    await context.route("**/*", r => {
        const u=new URL(r.request().url());
        if(u.origin!==origin) { external(u.origin); return r.abort(); }
        if(u.pathname==="/__theme_gate") return r.fulfill({contentType:"text/html",body:"<!doctype html><title>Theme gate</title><div id='root'></div>"});
        return r.continue();
    });
    await context.routeWebSocket("**/*",s=>{ if(new URL(s.url()).host !== new URL(origin).host){external(s.url());s.close();} else s.connectToServer(); });
    const p=await context.newPage();
    p.on("pageerror", err => { errorCount++; if (!firstError) { firstError = err.message; console.error("First page error:", firstError); } });
    for(const [state,name,dur] of [["base","Base marker",0.5],["overlay","Overlay marker",1],["restore","Base marker",0.5]] as const) {
        await p.goto(origin+"/__theme_gate");
        await p.evaluate(async state=>{
            const load=(path:string)=>import(path);
            (await load("/@react-refresh")).injectIntoGlobalHook(window);
            Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((t:unknown)=>t)});
            await load("/src/setupThreeGlobal.ts");
            const harness=await load("/scripts/themePlaybackHarness.tsx");
            (window as any).probe=(await harness.openGate(state)).probe;
        },state);
        await p.getByText(name).click();
        await p.getByRole("button",{name:"GUI:Play"}).click();
        await p.waitForFunction(d=>{const x=(window as any).probe();return x.dur===d && x.t>0.02 && !x.paused && x.src.startsWith("blob:");},dur,{timeout:10000});
        const x=await p.evaluate(()=>(window as any).probe());
        await p.getByRole("button",{name:"GUI:Stop"}).click();
        await p.waitForFunction(()=> (window as any).probe().paused);
        console.log(`PASS ${state}: ${name}, duration=${x.dur}s, clock=${x.t.toFixed(3)}s; stopped`);
        assert.equal(errorCount,0,firstError);
        assert.equal(externalCount,0,firstExternal);
        await p.goto("about:blank");
    }
    assert.equal(errorCount,0,firstError); assert.equal(externalCount,0,firstExternal); console.log("PASS: no external requests or page errors.");
} finally { await browser.close(); }
