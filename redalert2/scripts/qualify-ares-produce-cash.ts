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
        if (u.pathname === "/__ares_produce_cash") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares income structure runtime</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_produce_cash");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {produceCashSkirmish:run}=await load("/src/test/helpers/AresProduceCashSkirmish.ts");
        return [run(0,25,10),run(-150,0,0),run(40,25,10,"recapture"),
            run(0,25,10,"power"),run(-150,0,0,"place"),run(30,10,12,"restore"),run(40,25,10,"return")];
    });
    assert.deepEqual(observed[0].payouts.map(p=>p.amount),[25,25]);
    assert.equal(observed[0].finalCredits,150);
    assert.deepEqual(observed[1].payouts.map(p=>p.amount),[-100]);
    assert.equal(observed[2].afterRecapture,140);
    assert.equal(observed[2].finalAmber,190);
    assert.equal(observed[3].whileOffline,100);
    assert.ok(observed[3].finalCredits>=150);
    assert.deepEqual(observed[4].payouts.map(p=>p.amount),[-60]);
    assert.equal(observed[4].finalCredits,0);
    assert.deepEqual(observed[5].firstTrace,observed[5].restoredTrace);
    assert.equal(observed[6].passiveCreditsBefore,observed[6].passiveCreditsAfter);
    assert.deepEqual(errors,[]);
    console.log("PASS: Seven Chromium income skirmishes: periodic zero-startup payout, clamped negative capture/placement, enemy recapture, power gating, restored timer and passive return.");
} finally {await browser.close();}
