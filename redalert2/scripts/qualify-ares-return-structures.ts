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
        if (u.pathname === "/__ares_return_structures") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares return structures</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_return_structures");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {returnStructuresSkirmish:run}=await load("/src/test/helpers/AresReturnStructuresSkirmish.ts");
        return ["defeat","resign","default-off","campaign","restore","unknown","original-defeated","standard-neutral","recapture"].map(runMode=>run(runMode));
    });
    const [defeat,resign,defaultOff,campaign,restored,unknown,defeatedOwner,standard,recapture]=observed;
    const checkReturned=(r:any)=>{
        assert.equal(r.defeated,true);
        assert.equal(r.blueDefeated,false);
        assert.equal(r.before.TECH.operational,true);
        assert.equal(r.before.URBAN.occupants,2);
        assert.equal(r.initial.TECH.house,"DistrictA");
        assert.equal(r.initial.PLAIN.house,"DistrictB");
        assert.equal(r.initial.TECH.operational,false);
        assert.equal(r.after.TECH.alive,true);
        assert.equal(r.after.TECH.house,"DistrictA");
        assert.equal(r.after.TECH.operational,false);
        assert.equal(r.after.PLAIN.house,"DistrictB");
        assert.equal(r.after.URBAN.house,"DistrictB");
        assert.equal(r.after.URBAN.occupants,0);
        for(const name of ["VETO","OWNTECH","FOREIGNTECH"])assert.equal(r.after[name].alive,false);
        assert.equal(r.survivingOccupants,0);
        assert.equal(r.survivingOccupantObjects,0);
    };
    assert.deepEqual(defeat.roster.filter((p:any)=>p.country==="LocalAuthority").map((p:any)=>[p.house,p.index]),[["DistrictA",3],["DistrictB",4]]);
    assert.equal(defeat.resigned,false);
    assert.equal(resign.resigned,true);
    checkReturned(defeat);checkReturned(resign);checkReturned(restored.restored);
    assert.equal(defaultOff.after.PLAIN.house,"DistrictB");
    for(const name of ["TECH","VETO","OWNTECH","URBAN","FOREIGNTECH"])assert.equal(defaultOff.after[name].alive,false);
    assert.equal(campaign.defeated,true);
    assert.ok(Object.values(campaign.after).every((o:any)=>!o.alive));
    for(const r of [unknown,defeatedOwner]) {
        assert.equal(r.after.TECH.alive,false);
        assert.equal(r.after.PLAIN.house,"DistrictB");
        assert.equal(r.after.URBAN.house,"DistrictB");
    }
    assert.equal(standard.roster.length,3);
    for(const name of ["TECH","PLAIN","URBAN"])assert.equal(standard.after[name].house,"Civilian");
    assert.equal(standard.after.OWNTECH.alive,false);
    assert.equal(standard.after.FOREIGNTECH.alive,false);
    assert.equal(restored.restored.correct,3);
    assert.equal(restored.restored.displaced,4);
    assert.equal(restored.restored.restored,3);
    assert.equal(restored.restored.hashDisplaced,true);
    assert.equal(restored.restored.hashRestored,true);
    assert.equal(restored.restored.rejected,true);
    assert.equal(restored.restored.displacedWorld.tick,restored.worldBoundary.tick+5);
    assert.equal(restored.restored.snapshotExact,true);
    assert.notEqual(restored.worldBoundary.radar.nextJammerRefreshTick,restored.restored.displacedWorld.radar.nextJammerRefreshTick);
    assert.deepEqual(restored.restored.restoredWorld,restored.worldBoundary);
    assert.deepEqual(restored.restored.trace,restored.trace);
    assert.deepEqual(restored.restored.after,restored.after);
    console.log("PASS mixed occupied return/radar cold checkpoint",JSON.stringify({boundary:restored.worldBoundary,displaced:restored.restored.displacedWorld,restored:restored.restored.restoredWorld,snapshotExact:restored.restored.snapshotExact,trace:restored.trace.map((r:any)=>[r.tick,r.hash]),returned:restored.after}));
    assert.equal(recapture.after.TECH.house,"DistrictA");
    assert.equal(recapture.afterRecapture.TECH.house,"Indigo");
    assert.equal(recapture.afterRecapture.TECH.operational,true);
    assert.equal(recapture.afterRecapture.URBAN.occupants,1);
    assert.equal(recapture.afterExit.URBAN.house,"DistrictB");
    assert.equal(recapture.afterExit.URBAN.occupants,0);
    assert.equal(recapture.egressed,true);
    assert.deepEqual(errors,[]);
    console.log("PASS: Nine Chromium authored ReturnStructures skirmishes: same-country district defeat/resign, garrison deaths, overrides, campaign, missing/dead provenance, ordinary neutral, recapture/evacuation, strict occupied cold restore.");
} finally {await browser.close();}
