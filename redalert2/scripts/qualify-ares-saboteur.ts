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
        if (u.pathname === "/__ares_saboteur") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares saboteur gameplay</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_saboteur");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {saboteurSkirmish:run,restoreSabotageSkirmish:restore}=await load("/src/test/helpers/AresSaboteurSkirmish.ts");
        const {PointerType}=await load("/src/engine/type/PointerType.ts");
        return {pointerC4:PointerType.C4,cases:[
            run(),run("","Spyable=yes\nImmuneToSaboteurs=yes"),run("","CanC4=no\nImmuneToSaboteurs=no"),
            run("","","Amber",true),run("Saboteur=no\nAgent=yes","Spyable=yes"),
            run("","","Blue"),run("","","Amber",false,true),
        ],checkpoint:restore()};
    });
    const c=observed.cases;
    assert.equal(c[0].pointer,observed.pointerC4);
    assert.ok(c[0].survivedEntry&&c[0].removedAt-c[0].consumedAt>=17&&c[0].removedAt-c[0].consumedAt<=18);
    assert.deepEqual(c.map(o=>o.targetExists),[false,true,false,false,true,true,true]);
    assert.deepEqual(c.map(o=>o.sourceExists),[false,true,false,false,false,true,true]);
    assert.deepEqual(c.map(o=>o.events.spied),[0,0,0,0,1,0,0]);
    assert.equal(c[0].events.killer,"Blue");
    assert.equal(c[0].events.entered,1);
    assert.equal(c[2].ordinaryC4Available,false);
    assert.equal(c[3].secondRefused,true);
    assert.ok(c[3].backupExists);
    assert.deepEqual(observed.checkpoint.first,observed.checkpoint.restored);
    assert.equal(observed.checkpoint.restoredKiller,"Blue");
    assert.deepEqual(errors,[]);
    console.log("PASS: Seven authored Chromium infiltration matches and fresh replay/restore of a pending sabotage, with displaced countdown restored.");
} finally {await browser.close();}
