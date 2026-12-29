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
        if (u.pathname === "/__ares_upgrade_plans") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares upgrade factory plans</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_upgrade_plans");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {upgradeFactoryPlansSkirmish:run}=await load("/src/test/helpers/AresUpgradeFactoryPlansSkirmish.ts");
        return [run("after"),run("before"),run("alias"),run("plain"),run("live"),run("no-factory"),run("alias-veto"),run("restore")];
    });
    const [after,before,alias,plain,live,noFactory,veto,restored]=observed;
    assert.deepEqual(observed.map(o=>o.delivery.produced),[1,1,1,0,0,0,0,1]);
    assert.deepEqual(observed.map(o=>o.delivery.paid),[100,100,100,0,0,0,0,100]);
    assert.equal(after.initialAvailable,false);
    assert.equal(after.afterCapture,false);
    assert.equal(after.afterInstall,true);
    assert.equal(before.afterCapture,true);
    assert.deepEqual(after.plansAfterSale.map(x=>x.toLowerCase()),["indigo"]);
    assert.ok(observed.every(o=>!o.bannedAvailable));
    assert.equal(noFactory.afterInstall,false);
    assert.deepEqual(noFactory.plansAfterInstall.map(x=>x.toLowerCase()),["indigo"]);
    assert.deepEqual(plain.plansAfterInstall,[]);
    assert.deepEqual(live.plansAfterInstall,[]);
    assert.deepEqual(veto.plansAfterInstall,[]);
    assert.equal(restored.restored.displaced,false);
    assert.equal(restored.restored.restoredAvailable,true);
    assert.deepEqual(restored.restored.delivery,{queued:1,produced:1,paid:100});
    assert.deepEqual(errors,[]);
    console.log("PASS: Eight Chromium authored upgrade-plan matches: install/capture, sold-host persistence, native alias/opt-out, live/no-factory controls, paid unit and displaced-plan restore.");
} finally {await browser.close();}
