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
        if (u.pathname === "/__ares_built_at") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares factory routing</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_built_at");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {builtAtSkirmish:run}=await load("/src/test/helpers/AresBuiltAtSkirmish.ts");
        return [
            run("BuiltAt=FIELD",["DEPOT"]),
            run("BuiltAt=FIELD"),
            run("BuiltAt=FIELD",["DEPOT","FIELD"],[]),
            run("",["FIELD","DEPOT"],["FIELD"],"FIELD"),
            run("BuiltAt=FIELD,ANNEX",["FIELD","ANNEX"],["FIELD"],"FIELD",2,true),
            run("",["DEPOT","FIELD"],[],"FIELD"),
            run("BuiltAt=FIELD",["DEPOT","FIELD"],[],"DEPOT",1,false,"vehicle"),
            run("BuiltAt=FIELD",["DEPOT","FIELD"],[],"DEPOT",1,false,"infantry",true),
            run("BuiltAt=FIELD",["DEPOT","FIELD"],[],"DEPOT",1,false,"infantry",false,true),
        ];
    });
    assert.deepEqual(observed.map(o=>o.productions.map(p=>p.factory)),[
        [],["FIELD"],["FIELD"],["DEPOT"],["FIELD","ANNEX"],["FIELD"],["FIELD"],[],[],
    ]);
    assert.deepEqual(observed.map(o=>o.paid),[0,100,100,100,200,100,100,0,0]);
    assert.equal(observed[0].visible,false);
    assert.equal(observed[1].currentPrimary,"DEPOT");
    assert.equal(observed[1].finalPrimary,"DEPOT");
    assert.ok(observed[4].productions[1].tick-observed[4].productions[0].tick<300);
    assert.equal(observed[7].remaining,0);
    assert.equal(observed[8].visible,true);
    assert.equal(observed[8].remaining,1);
    assert.deepEqual(errors,[]);
    console.log("PASS: Nine Chromium authored matches: BuiltAt availability and actual infantry/vehicle factory exits, explicit-only/busy/normal primary, sale/refund and offline rejection.");
} finally {await browser.close();}
