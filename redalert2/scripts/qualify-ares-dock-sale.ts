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
        if (u.pathname === "/__ares_dock_sale") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares repair depot sale</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_dock_sale");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {dockSaleSkirmish:run} = await load("/src/test/helpers/AresDockSaleSkirmish.ts");
        return [
            run(), run("UnitSell=no","","",true), run("UnitSell=yes","Unsellable=yes","",true),
            run("UnitSell=yes","Unsellable=no","UnitsUnsellable=yes"), run("UnitRepair=no\nUnitSell=yes"),
            run("UnitRepair=no","","",true),
        ];
    });
    const expected=[true,false,false,true,true,false];
    for (let i=0;i<observed.length;i++) {
        const o=observed[i], sold=expected[i];
        assert.deepEqual(o, {beforeDenied:true,afterAllowed:sold,sold,refund:sold?120:0,depotRemains:true,slotFreed:sold,atRealDock:true});
    }
    assert.deepEqual(errors,[]);
    console.log("PASS: Six authored Chromium depot skirmishes exercised ordinary docking, sell cursor/command, rule overrides and exact refunds.");
} finally {await browser.close();}
