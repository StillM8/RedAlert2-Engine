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
        if (u.pathname === "/__ares_ai_build_counts") return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Ares built-in AI build counts</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if(new URL(socket.url()).host !== url.host) { errors.push(socket.url());socket.close(); }
        else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_ai_build_counts");
    const observed = await page.evaluate(async () => {
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {buildCountSkirmish:run}=await load("/src/test/helpers/AresBuildCountSkirmish.ts");
        const {AiDifficulty:d}=await load("/src/game/gameopts/GameOpts.ts");
        return [
            run(d.Brutal),run(d.Normal),run(d.Easy),
            ...[6,0,1,0].map(seed=>run(d.Brutal,seed,"1,1,1","2,2,2")),
            run(d.Normal,71,"3,2,1","0,0,0",475,true),
            run(d.Normal,71,"3,2,1","0,0,0",475,false,true),
        ];
    });
    for(const [i,r] of observed.entries()){
        const total=[3,2,1,1,2,3,2,2,2][i], paidCount=total-(i===7?1:0);
        assert.equal(r.botIsAi,true);
        assert.equal(r.placements.length,total); assert.equal(r.credits,2000-paidCount*100);
        assert.equal(r.queue,0);
        assert.equal(r.commands.filter((c:string)=>c.includes("Add to queue HALL")).length,paidCount);
        assert.equal(r.commands.filter((c:string)=>c.includes("Place building HALL")).length,paidCount);
        assert.equal(r.commands.some((c:string)=>c.includes("Cancel HALL")),false);
    }
    assert.deepEqual(observed[4],observed[6]);
    assert.deepEqual(errors,[]);
    console.log("PASS: nine offline Chromium skirmishes with the actual built-in bot; paid placements, three difficulties, optional-count endpoints, deterministic rerun, preowned structure and armory.");
} finally {await browser.close();}
