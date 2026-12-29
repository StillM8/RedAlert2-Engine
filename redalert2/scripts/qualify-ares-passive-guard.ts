// Authored combat skirmishes through GameFactory, serialized Guard/Attack orders
// and the normal target-selection, firing and damage path. No original assets or remote services.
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
        if (u.pathname === "/__ares_passive_guard") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares guard fixture</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_passive_guard");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {passiveGuardSkirmish:run} = await load("/src/test/helpers/AresPassiveGuardSkirmish.ts");
        return [
            run("CanPassiveAquire.Guard=no","guard-area"),
            run("CanPassiveAquire.Guard=no","attack"),
            run("Cloakable=yes\nCanPassiveAquire.Cloak=no","guard-area"),
            run("CanPassiveAquire.Cloak=no"),
            run("CanPassiveAquire.Guard=no","none",true),
        ];
    });
    for (const result of observed.slice(0,3)) {
        assert.equal(result.initialDamage,0);
        assert.ok(result.additionalDamage>0);
    }
    assert.equal(observed[0].nowArea,true);
    assert.equal(observed[2].nowArea,true);
    assert.ok(observed[3].initialDamage>0 && observed[4].initialDamage>0);
    assert.deepEqual(errors,[]);
    console.log("PASS: Five browser skirmishes: guarded vehicles hold fire, acquire on area guard and obey direct attack; building and uncloaked-capability controls attack normally.");
} finally {await browser.close();}
