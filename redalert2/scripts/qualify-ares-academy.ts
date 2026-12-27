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
        if (u.pathname === "/__ares_academy") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares academy</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_academy");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {academyCases,academySkirmish}=await load("/src/test/helpers/AresAcademySkirmish.ts");
        return Object.fromEntries(academyCases.map((mode:string)=>[mode,academySkirmish(mode)]));
    });
    const ranks:Record<string,[number,number]>={infantry:[0,50.5],building:[0,75.75],aircraft:[1,25.25],
        plain:[0,25.25],organic:[0,50.5],considered:[1,25.25],both:[1,25.25],
        "veteran-country":[1,0],"country-vat":[1,0],"elite-academy":[2,0],"middle-academy":[1,50.5],
        cap:[1,0],exclude:[0,0],stock:[0,0],cold:[0,50.5]};
    for(const [mode,r] of Object.entries(observed) as [string,any][]){
        assert.equal(r.accepted,1);assert.equal(r.spent,100);
        if(mode==="not-trainable")assert.equal(r.start,null);
        else {const [level,xp]=ranks[mode];assert.deepEqual(r.start,{level,xp});}
    }
    assert.equal(Object.keys(observed).length,16);
    assert.deepEqual(observed["country-vat"].deliveries,Array(2).fill({level:1,xp:0}));
    for(const mode of ["stock","infantry","cold"])assert.equal(observed[mode].destroyed,true);
    assert.deepEqual(observed.stock.end,{level:0,xp:51});assert.deepEqual(observed.infantry.end,{level:1,xp:0.5});
    const cold=observed.cold;assert.deepEqual(cold.restored.beforeRestore,cold.start);
    assert.deepEqual(cold.restored.recovered,cold.end);assert.deepEqual(cold.afterSecond,{level:1,xp:51.5});
    assert.deepEqual(cold.restored.afterSecond,cold.afterSecond);assert.deepEqual(errors,[]);
    console.log("PASS sixteen authored academy skirmishes; paid production/placement, actual kill and displaced XP restoration.",JSON.stringify(observed));
} finally {await browser.close();}
