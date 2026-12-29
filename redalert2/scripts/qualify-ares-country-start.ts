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
        if (u.pathname === "/__ares_country_start") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares country starts</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_country_start");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {countryStartSkirmish:run} = await load("/src/test/helpers/AresCountryStartSkirmish.ts");
        return [
            run("StartInMultiplayer.WithConst=yes","","",0,"3x3",true),
            run("StartInMultiplayer.Types=RUNNER",""),
            run("StartInMultiplayer.Types=<none>",""),
            run("StartInMultiplayer.Types=INDIGOHQ,RUNNER","","StartInMultiplayerUnitCost=150"),
        ];
    });
    assert.equal(observed[0].soldYardEnded,true);
    assert.equal(observed[0].blue.yards[0].rx,18);
    assert.deepEqual(observed[0].blue.units,[]);
    assert.deepEqual(observed[0].amber.units,["VAN"]);
    assert.deepEqual(observed[1].blue.units,["RUNNER","RUNNER","RUNNER","VAN"]);
    assert.deepEqual(observed[1].amber.units,["MECHANIC","MECHANIC","VAN"]);
    assert.deepEqual(observed[2].blue.units,["VAN"]);
    assert.deepEqual(observed[3].blue.units,[...Array(6).fill("RUNNER"),"VAN"]);
    assert.deepEqual(observed[3].amber.units,[...Array(3).fill("MECHANIC"),"VAN"]);
    assert.deepEqual(errors,[]);
    console.log("PASS: Four browser skirmishes: centered, sellable predeployed yard; independent custom/default/no starting forces; fixed and derived budgets.");
} finally {await browser.close();}
