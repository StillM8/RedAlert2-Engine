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
        if (u.pathname === "/__ares_building_upgrades") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares physical building slots</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_building_upgrades");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {buildingUpgradeSkirmish:run}=await load("/src/test/helpers/AresBuildingUpgradeSkirmish.ts");
        return [run(),run("capacity"),run("limit"),run("capture"),run("unsupported"),run("cash"),run("restore"),run("captureCash")];
    });
    const [single,capacity,limit,capture,unsupported,cash,restored,recapture]=observed;
    assert.deepEqual(single.placementChecks,[true,false,false]);
    assert.deepEqual([single.wrong1,single.wrong2,single.readyAfterInvalid,single.installed,single.unitDelivered],[false,false,true,true,true]);
    assert.deepEqual([single.paid,single.worldModule,single.ownedCount],[120,0,1]);
    assert.ok(single.hostIdentity&&single.unlocked);
    assert.deepEqual(capacity.filled,["MODULE","TOLL"]);
    assert.deepEqual(capacity.powerAfterSecond,[150,25]);
    assert.ok(capacity.hostGone&&!capacity.scoutAfterSell&&!capacity.canQueueAnother);
    assert.deepEqual(capacity.afterSellPower,[0,0]);
    assert.ok(!limit.canQueueAnother&&!limit.queuedAgain);
    assert.equal(capture.owner,"Amber");
    assert.deepEqual(capture.bluePower,[0,0]);
    assert.deepEqual(capture.amberPower,[250,0]);
    assert.deepEqual(unsupported,{initialAvailable:false,queued:false});
    assert.equal(cash.startupFee,20);
    assert.equal(cash.final-cash.afterToll,115);
    assert.ok(cash.incomeEvents.some(e=>e.tick===245&&e.amount===15));
    assert.deepEqual(restored.originalTrace,restored.restoredTrace);
    assert.deepEqual(restored.originalSlotState,restored.restoredSlotState);
    assert.deepEqual(recapture.amberPower,[250,25]);
    assert.equal(recapture.capturedAmber,recapture.oldAmber-20);
    assert.equal(recapture.afterAmber-recapture.capturedAmber,40);
    assert.ok(recapture.amberAdvanced&&!recapture.blueAdvanced);
    assert.deepEqual(errors,[]);
    console.log("PASS: Eight Chromium authored upgrade matches: paid footprint installation, slot limits, prerequisites, power, recapture, independent cash and displaced-state restoration.");
} finally {await browser.close();}
