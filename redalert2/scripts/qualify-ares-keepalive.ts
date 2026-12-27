// Authored combat skirmishes through GameFactory, serialized Attack orders and
// the standard turn/end-of-match path. No original assets or remote services.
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
        if (u.pathname === "/__ares_keepalive") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares Short Game fixture</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_keepalive");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {keepAliveSkirmish} = await load("/src/test/helpers/AresKeepAliveSkirmish.ts");
        return [
            keepAliveSkirmish("KeepAlive=no","KeepAlive=yes"),
            keepAliveSkirmish("DontScore=yes",""),
            keepAliveSkirmish("Insignificant=yes\nKeepAlive=yes",""),
            keepAliveSkirmish("",""),
        ];
    });
    assert.deepEqual(observed[0].afterBase,{lost:false,events:[false,true],unit:true,building:true});
    assert.deepEqual(observed[0].afterInfantry,{lost:true,events:[true,true],ended:true,attackerWon:true});
    assert.equal(observed[1].afterBase.lost,true);
    assert.equal(observed[1].afterInfantry.attackerWon,true);
    for (const result of observed.slice(2)) {
        assert.equal(result.afterInfantry.lost,false);
        assert.deepEqual(result.afterInfantry.events,[false,false]);
    }
    assert.deepEqual(errors,[]);
    console.log("PASS: Four browser skirmishes, ordinary attack orders; Ares keep-alive survival, defeat, base-unit exception and 87/88 events.");
} finally {await browser.close();}
