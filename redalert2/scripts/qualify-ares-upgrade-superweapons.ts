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
        if (u.pathname === "/__ares_upgrade_sw") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares installed upgrade specials</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_upgrade_sw");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {upgradeSuperWeaponSkirmish:run}=await load("/src/test/helpers/AresUpgradeSuperWeaponSkirmish.ts");
        return [run(),run("duplicate"),run("shell-off"),run("restore"),run("phobos-power")];
    });
    const [normal,duplicate,disabled,restored,mixed]=observed;
    const granted=["AUXGATED","BASIC","COUNTRYONLY","DELIVERY","NEGSLOT","PLAIN","SHELLOFF"];
    assert.deepEqual(normal.initial,["BASIC"]);
    assert.deepEqual(normal.after,granted);
    assert.equal(normal.paid,120);
    assert.equal(normal.standalone,false);
    assert.equal(normal.sameBasic,true);
    assert.deepEqual(normal.first,{status:0,charge:44,shots:0});
    assert.deepEqual(normal.farLaunch,{delivered:0,sw:{status:2,charge:0,shots:0}});
    assert.deepEqual(normal.nearLaunch,{delivered:1,sw:{status:0,charge:41,shots:1}});
    assert.deepEqual(normal.previousAfterCapture,[]);
    assert.deepEqual(normal.nextAfterCapture,["BASIC","DELIVERY","NEGSLOT","PLAIN","SHELLOFF"]);
    assert.deepEqual(normal.paused,{status:1,charge:45,shots:0});
    assert.deepEqual(normal.plainPaused,{status:1,charge:900,shots:0});
    assert.deepEqual(normal.unavailableLaunch,{delivered:0,sw:normal.paused});
    assert.ok(!normal.afterAux.includes("AUXGATED")&&normal.afterBoth.includes("AUXGATED"));
    assert.equal(normal.capturedLaunch.delivered,1);
    assert.deepEqual(normal.afterSale,[]);
    assert.deepEqual(normal.soldLaunch,{delivered:0,sw:null});
    assert.deepEqual(duplicate.slots,["MODULE","MODULE"]);
    assert.equal(duplicate.sameBasic,true);
    assert.equal(duplicate.sameDelivery,true);
    assert.deepEqual(duplicate.afterDuplicate,granted);
    assert.deepEqual(disabled.after,granted.filter(name=>name!=="SHELLOFF"));
    assert.equal(disabled.nearLaunch.delivered,1);
    assert.ok(!disabled.nextAfterCapture.includes("SHELLOFF"));
    assert.deepEqual(restored.checkpointState,{status:0,charge:37,shots:0});
    assert.equal(restored.restored.displaced.charge,32);
    assert.deepEqual(restored.restored.restored,restored.checkpointState);
    assert.equal(restored.result.delivered,1);
    assert.deepEqual(restored.restored.result,restored.result);
    assert.equal(mixed.paid,120);assert.equal(mixed.standalone,false);
    assert.deepEqual([mixed.online.damage,mixed.offline.damage,mixed.recovered.damage],[20,40,20]);
    assert.deepEqual([mixed.online.state.owner,mixed.offline.state.owner,mixed.recovered.state.owner],["Blue","Amber","Amber"]);
    assert.deepEqual([mixed.offline.state.hostId,mixed.recovered.state.hostId],[mixed.online.state.hostId,mixed.online.state.hostId]);
    assert.deepEqual([mixed.online.state.isPowered,mixed.offline.state.isPowered,mixed.recovered.state.isPowered],[true,false,true]);
    assert.deepEqual([mixed.online.state.effect.times[0].online,mixed.offline.state.effect.times[0].online,mixed.recovered.state.effect.times[0].online],[true,false,true]);
    assert.deepEqual([mixed.online.state.bluePower,mixed.offline.state.amberPower,mixed.recovered.state.amberPower],[[115,25],[13,25],[112,25]]);
    assert.deepEqual([mixed.blueDelivery.delivered,mixed.offlineDelivery.delivered,mixed.amberDelivery.delivered,mixed.sold.delivered],[1,0,1,0]);
    assert.deepEqual([mixed.online.state.paidSlots,mixed.offline.state.paidSlots,mixed.recovered.state.paidSlots],Array.from({length:3},()=>[["MODULE",120]]));
    assert.equal(mixed.cold.displaced.tick,mixed.boundary.tick+5);
    assert.deepEqual(mixed.cold.restored,mixed.boundary);
    assert.deepEqual(mixed.cold.restoreDiff.world,[]);assert.deepEqual(mixed.cold.restoreDiff.extension,[]);
    assert.deepEqual(mixed.cold.restoreDiff.parts,[]);
    assert.deepEqual(mixed.cold.idleTrace,mixed.idleTrace);
    assert.deepEqual(mixed.cold.recovered,mixed.recovered);assert.deepEqual(mixed.cold.afterRecovery,mixed.afterRecovery);
    assert.deepEqual(mixed.cold.sold,mixed.sold);assert.deepEqual(mixed.afterSale,[]);assert.deepEqual(mixed.powerAfterSale,[100,0]);
    console.log("PASS mixed powered upgrade",JSON.stringify({paid:mixed.paid,damage:[mixed.online.damage,mixed.offline.damage,mixed.recovered.damage],power:[mixed.online.state.bluePower,mixed.offline.state.amberPower,mixed.recovered.state.amberPower],delivered:[mixed.blueDelivery.delivered,mixed.offlineDelivery.delivered,mixed.amberDelivery.delivered,mixed.sold.delivered],boundarySnapshotEqual:true,immediateWorldHashEqual:mixed.cold.restored.hash===mixed.boundary.hash,restoreHashDifferences:mixed.cold.restoreDiff.parts,exactIdleHashes:mixed.idleTrace.map((row:any)=>row.hash),recoveredHash:mixed.afterRecovery.hash}));
    assert.deepEqual(errors,[]);
    console.log("PASS: Five Chromium installed-upgrade special skirmishes: paid slots, in-range delivery, country/dual auxiliary and shell gates, offline capture, sale, deduplication, displaced charge restore.");
} finally {await browser.close();}
