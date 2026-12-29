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
        if (u.pathname === "/__ares_repair_resume") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares repair resume</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_repair_resume");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {repairSkirmish:run}=await load("/src/test/helpers/AresRepairSkirmish.ts");
        return ["pause","stock","explicit-stop","ai","cancel","capture","engineer-yes","engineer-no","engineer-default","restore","fraction-restore"].map(mode=>run(mode));
    });
    const [pause,stock,stop,ai,cancel,capture,allow,deny,ordinaryEngineer,restored,fraction]=observed;
    const assertStatus=(s:any,hp:number,credits:number,enabled:boolean)=>{
        assert.equal(s.hp,hp);assert.equal(s.credits,credits);assert.equal(s.enabled,enabled);
    };
    assertStatus(pause.initial,50,0,false);
    assertStatus(pause.afterWrench,50,0,true);assertStatus(pause.empty,50,0,true);
    assertStatus(pause.afterFunds,50,12,true);assertStatus(pause.final,100,16,false);assert.equal(pause.wrenchClicks,1);
    for(const r of [stock,stop,ai]){
        assertStatus(r.empty,50,0,false);assertStatus(r.final,50,36,false);
    }
    assert.equal(ai.aiOwner,true);
    assert.equal(cancel.empty.enabled,true);assert.equal(cancel.afterCancel.enabled,false);
    assertStatus(cancel.final,50,36,false);assert.equal(cancel.wrenchClicks,2);
    assert.equal(capture.empty.enabled,true);assert.equal(capture.captured.owner,"Amber");
    assertStatus(capture.captured,50,0,false);assertStatus(capture.final,50,36,false);
    assertStatus(allow.beforeEngineerWrench,50,100,false);assert.equal(allow.wrenchClicks,0);
    assertStatus(allow.afterEngineer,100,100,false);assert.equal(allow.engineerExists,false);
    assertStatus(deny.afterEngineer,50,100,false);assert.equal(deny.engineerExists,true);
    assertStatus(deny.afterWrench,100,80,false);assert.equal(deny.wrenchClicks,1);
    assertStatus(ordinaryEngineer.afterEngineer,100,100,false);assert.equal(ordinaryEngineer.engineerExists,false);
    assert.deepEqual(restored.empty.state,{version:1,disabled:false,cooldownTicks:11,healLeftover:0});
    assert.equal(restored.restored.displaced.state.cooldownTicks,4);
    for(const r of [restored,fraction]){
        assert.equal(r.restored.hashDisplaced,true);assert.equal(r.restored.hashRestored,true);
        assert.deepEqual(r.restored.recovered,r.empty);assert.deepEqual(r.restored.trace,r.trace);
        assert.equal(r.final.hp,100);
    }
    assert.equal(fraction.empty.hp,52);assert.equal(fraction.empty.credits,0);
    assert.ok(fraction.empty.state.healLeftover>0&&fraction.empty.state.healLeftover<1);
    assert.deepEqual(errors,[]);
    console.log("PASS: Eleven Chromium authored repair scenarios: human pause and actual income, stock/AI stop, cancel/capture, engineer override, strict ordinary/fractional repair resume.");
} finally {await browser.close();}
