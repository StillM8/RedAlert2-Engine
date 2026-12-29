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
        if (u.pathname === "/__ares_factory_plant") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares factory plant economy</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_factory_plant");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {factoryPlantSkirmish:run}=await load("/src/test/helpers/AresFactoryPlantSkirmish.ts");
        return [run(),run("0.5"),run("-1"),run("0.5",2),run(undefined,1,"repeat"),
            run(undefined,1,"sell","FactoryPlant=yes","TECHLAB"),run(undefined,0,"capture"),run("10")];
    });
    assert.deepEqual(observed.map(o=>o.firstPrice),[120,160,280,136,120,800,120,0]);
    assert.deepEqual(observed.map(o=>o.paid),[120,160,280,136,320,800,120,0]);
    assert.deepEqual(observed[0].otherCategoryQuotes,[500,750,800,900]);
    assert.equal(observed[0].initialTooltip,"SCOUT\n$120");
    assert.deepEqual(observed[4].separatePrices,[120,200]);
    assert.deepEqual(observed[4].restoredPrices,[120,200]);
    assert.deepEqual(observed[4].purchaseValues,[120,200]);
    assert.equal(observed[4].laterTooltip,"SCOUT\n$200");
    assert.equal(observed[5].refundOnProduced,400);
    assert.deepEqual(observed[6].purchaseValues,[120]);
    assert.equal(observed[6].finalEnemyQuote,200);
    assert.ok(observed.every(o=>o.queueEmpty&&o.produced>0));
    assert.deepEqual(errors,[]);
    console.log("PASS: Eight Chromium FactoryPlant economy skirmishes: live category quotes, purchased units, paid ticket prices, a placed and sold building, engineering capture, explicit multipliers and free product.");
} finally {await browser.close();}
