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
        if (u.pathname === "/__ares_building_rank") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares academy</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_building_rank");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {academySkirmish:run}=await load("/src/test/helpers/AresAcademySkirmish.ts");
        const grants=["country","spy","spy-armory","spy-elite","denied","no-grant","untrainable"];
        return Object.fromEntries(grants.map(g=>[g,run("building",undefined,g)]));
    });
    for(const [mode,r] of Object.entries(observed) as [string,any][]){
        const spied=mode.startsWith("spy");
        assert.equal(r.spyUsed,spied);
        assert.equal(r.veteranAvailable,spied||mode==="country"||mode==="untrainable");
        assert.equal(r.spent,100);assert.equal(r.accepted,1);
        assert.deepEqual(r.start,mode==="untrainable"?null:
            spied||mode==="country"?{level:mode==="spy-elite"?2:1,xp:0}:{level:0,xp:75.75});
    }
    assert.equal(Object.keys(observed).length,7);assert.deepEqual(errors,[]);
    console.log("PASS seven paid placed-building ranks and spy orders.",JSON.stringify(observed));
} finally {await browser.close();}
