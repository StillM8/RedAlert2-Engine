// Authored skirmishes through GameFactory, actual starting objects and serialized
// Sell action for the predeployed yard. No original assets or remote services.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const url = new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000");
if (!["127.0.0.1","localhost","[::1]"].includes(url.hostname)) throw Error("Require a local game server");
const browser = await chromium.launch({executablePath:process.env.RA2_CHROMIUM || undefined});
try {
    const context = await browser.newContext({serviceWorkers:"block",ignoreHTTPSErrors:true});
    const errors: string[] = [];
    await context.route("**/*", route => {
        const u = new URL(route.request().url());
        if (u.origin !== url.origin) {errors.push(u.origin); return route.abort();}
        if (u.pathname === "/__ares_buildtime") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares factory build times</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_buildtime");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {buildTimeSkirmish:run}=await load("/src/test/helpers/AresBuildTimeSkirmish.ts");
        const tags="BuildTime.Speed=0.5\nBuildTime.Cost=1000\nBuildTime.LowPowerPenalty=1\nBuildTime.MultipleFactory=0.5";
        return [run(tags),run(tags,2),run(tags,1,50,100),run(tags,2,50,100),run(tags,1,50,100,true),
            run("BuildTime.Speed=0.5\nBuildTime.Cost=1000\nBuildTime.LowPowerPenalty=0\nBuildTime.MaxLowPower=1",1,50,100)];
    });
    assert.deepEqual(observed.map(o=>o.atFinish),[432,216,864,432,452,432]);
    assert.ok(observed.every(o=>o.produced===1&&o.charged===200&&o.queueEmpty));
    assert.deepEqual(observed[4].endPower,[50,0]);
    assert.deepEqual(errors,[]);
    console.log("PASS: Six Chromium skirmishes with actual production commands, exact timing, delivered unit/credits and mid-order power restoration.");
} finally {await browser.close();}
