// Bundle the authored game fixture so concurrent Vite edits cannot hot-reload the gate.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await Bun.build({ entrypoints: [import.meta.dir + "/fixtures/npatch-skirmish.browser.ts"], target: "browser", define: { 'import.meta.env.DEV': 'false', '__RA2_TAURI_BUILD__': 'false' } });
if (!b.success)
    throw Error(b.logs.map(l => l.message).join("\n"));
const script = await b.outputs[0].text();
const browser = await chromium.launch({ executablePath: process.env.RA2_CHROMIUM || undefined });
try {
    const page = await browser.newPage({ serviceWorkers: "block" });
    const errors: string[] = [];
    page.on("pageerror", e => { errors.push(e.message); console.error(e.message); });
    const origin = "http://127.0.0.1:4000";
    await page.route("**/*", r => {
        const url = new URL(r.request().url());
        if (url.origin !== origin) {
            errors.push("external");
            return r.abort();
        }
        if (url.pathname === "/bundle.js")
            return r.fulfill({ contentType: "text/javascript", body: script });
        return r.fulfill({ contentType: "text/html", body: '<!doctype html><body><script type="module" src="/bundle.js"></script></body>' });
    });
    await page.routeWebSocket("**/*", route => { errors.push("unexpected websocket"); route.close(); });
    await page.goto(origin);
    await page.waitForFunction(() => typeof (window as any).mount === "function", undefined, { timeout: 15000 });
    for (const [args, expected, linked] of [[["30%", "extended-169"], [360, 840], true], [["100%", "extended-169"], [1200, 0], true], [["30%", "extended-169", false], [0, 0], true], [["30%", "none"], [0, 1200], true], [["30%", "extended-169", true, true], [0, 1200], false]] as const) {
        const before = await page.evaluate(a => (window as any).mount(a), args);
        assert.equal(before.controlled, false);
        assert.deepEqual(before.xp, [0, 0]);
        await page.getByRole("button", { name: "Capture" }).click();
        const c = await page.evaluate(() => (window as any).read());
        assert.equal(c.linked, linked);
        assert.equal(c.controlled, true);
        await page.getByRole("button", { name: "Attack", exact: true }).click();
        const k = await page.evaluate(() => (window as any).read());
        assert.equal(k.defeated, true);
        assert.deepEqual(k.xp, expected);
        console.log("PASS", JSON.stringify({ args, capture: c.tick, kill: k.tick, xp: k.xp }));
    }
    const trace = async (hull: number, turret?: number) => {
        await page.evaluate(a => (window as any).turret(a), { hull, turret });
        await page.getByRole("button", { name: "Turn and fire" }).click();
        const frames = await page.evaluate(() => (window as any).trace);
        assert.ok(frames.at(-1).hp < 100);
        console.log("PASS vehicle attack", JSON.stringify({ hull, turret, hitTick: frames.length, firstHeading: frames[1].facing }));
        return frames;
    };
    const slow = await trace(5), fast = await trace(17);
    assert.deepEqual(await trace(5, -1), slow);
    assert.deepEqual(await trace(17, -1), fast);
    assert.deepEqual(await trace(5, 17), fast);
    assert.ok(fast.length < slow.length);
    const effects = [
        [["extended-169","infantry",true], 100],
        [["extended-169","infantry",false], 60],
        [["none","infantry",true], 60],
        [["extended-169","vehicle",true], 60],
    ] as const;
    for (const [args, expectedHealth] of effects) {
        const before = await page.evaluate(a => (window as any).beginDeathEffect(a), args);
        assert.equal(before.witnessHealth,100);
        assert.equal(before.victimHealth,10);
        await page.getByRole("button",{name:"Engage marked unit"}).click();
        const after = await page.evaluate(() => (window as any).effectResult);
        assert.equal(after.dead,true);
        assert.equal(after.witnessHealth,expectedHealth);
        console.log("PASS destruction effect",JSON.stringify({args, buildingHealth:after.witnessHealth}));
    }
    const relations = [
        [["extended-169",true,true,false,false],false,[],10,100],
        [["extended-169",true,true,true,true],false,["TestAlternate"],6,100],
        [["extended-169",true,true,false,true],true,["TestSingle"],10,97],
        [["extended-169",true,false,false,false],true,["TestSingle"],10,100],
        [["none",true,true,false,false],false,["TestSingle"],7,97],
    ] as const;
    for (const [args, ground, shots, victimHealth, witnessHealth] of relations) {
        const initial = await page.evaluate(a => (window as any).beginRelations(a), args);
        assert.equal(initial.allied, true);
        await page.getByRole("button",{name:ground ? "Fire at ground" : "Engage marked unit"}).click();
        const after = await page.evaluate(() => (window as any).effectResult);
        assert.deepEqual(after.shots,shots);
        assert.equal(after.victimHealth,victimHealth);
        assert.equal(after.witnessHealth,witnessHealth);
        console.log("PASS hostile-target mask",JSON.stringify({args,ground,shots,victimHealth,witnessHealth}));
    }
    const aircraftCases=[
        [["extended-169",true,25,true],["shot","effect","destroy"],0,true],
        [["extended-169",false,25,true],["shot","crash","effect","destroy"],0,false],
        [["none",true,25,true],["shot","crash","effect","destroy"],0,false],
        [["extended-169",true,3,true],["shot"],7,false],
        [["extended-169",true,25,false],["shot","destroy"],0,false],
    ] as const;
    for(const [args,expectedEvents,hp,immediateAirborne] of aircraftCases) {
        const before=await page.evaluate(a=>(window as any).beginAircraft(a),args);
        assert.equal(before.zone,args[3]?1:0);
        assert.equal(before.hp,10);
        await page.getByRole("button",{name:"Engage aircraft"}).click();
        const after=await page.evaluate(()=>(window as any).aircraftResult);
        assert.deepEqual(after.events.map((e:any)=>e.event),expectedEvents);
        assert.equal(after.hp,hp);
        assert.equal(after.destroyed,hp===0);
        if(after.destroyed) {
            assert.equal(after.present,false);
            const terminal=after.events.at(-1);
            assert.equal(terminal.attributed,true);
            assert.equal(terminal.elevation>0,immediateAirborne);
            if(immediateAirborne)assert.equal(terminal.tick,after.events[0].tick);
        }
        console.log("PASS aircraft destruction",JSON.stringify({args,before:before.elevation,events:after.events}));
    }
    const carrierCases=[
        [["extended-169",true,true,false],[1200,1200]],
        [["extended-169",true,false,false],[0,0]],
        [["extended-169",false,true,false],[0,1200]],
        [["none",true,true,false],[0,1200]],
        [["extended-169",true,true,true],[0,1200]],
        [["none",true,true,false,"50%"],[600,1200]],
    ] as const;
    for(const [args,xp] of carrierCases) {
        const initial=await page.evaluate(a=>(window as any).beginCarrier(a),args);
        assert.equal(initial.stored,1);
        assert.equal(initial.childId,null);
        assert.equal(initial.targetHp,10);
        await page.getByRole("button",{name:"Dispatch aircraft"}).click();
        const after=await page.evaluate(()=>(window as any).carrierResult);
        assert.equal(after.dead,true);
        assert.equal(after.linked,true);
        assert.deepEqual(after.shots.map((e:any)=>e.unit),["VAN","TESTFLYER"]);
        assert.equal(after.shots[1].zone,1);
        assert.equal(after.defeats.length,1);
        assert.equal(after.defeats[0].unit,"TESTFLYER");
        assert.equal(after.defeats[0].linked,true);
        assert.deepEqual(after.xp.map((e:any)=>e.xp),xp);
        if(args[3])assert.equal(after.xp[0].level,2);
        console.log("PASS spawned aircraft XP",JSON.stringify({args,shots:after.shots,kills:after.defeats,xp:after.xp}));
    }
    const stageCases=[
        [["extended-169",true,false,true,false,1,false],[[0,0],[1,16],[2,40],[0,0]],true],
        [["extended-169",true,true,true,false,1,false],[[0,0],[1,10],[2,24],[0,0]],true],
        [["extended-169",false,false,true,false,1,false],[[0,0],[1,54],[2,108]],false],
        [["none",true,false,true,false,1,false],[[0,0],[1,54],[2,108]],false],
        [["extended-169",true,false,false,false,1,false],[[null,null]],false],
        [["extended-169",true,false,true,true,1,false],[[0,0],[1,54],[2,108],[0,0]],true],
        [["extended-169",true,false,true,false,7,false],[[0,0],[1,21],[2,42],[0,0]],true],
    ] as const;
    for(const [args,transitions,wraps] of stageCases){
        const before=await page.evaluate(a=>(window as any).beginStages(a),args);
        await page.getByRole("button",{name:"Sustain stage attack"}).click();
        const result=await page.evaluate(()=>(window as any).stagedResult);
        assert.deepEqual(result.transitions.slice(0,transitions.length).map((t:any)=>[t.stage,t.counter]),transitions);
        if(!wraps)assert.equal(result.transitions.length,transitions.length);
        assert.ok(result.engaged.hp<before.hp);
        if(wraps){
            const high=result.engaged.shots.findIndex((s:any)=>s.weapon.includes("Stage3Ground"));
            assert.ok(high>=0);
            assert.ok(result.engaged.shots.slice(high+1).some((s:any)=>s.weapon.includes("Stage1Ground")));
            assert.equal(result.transitions[0].gun,result.transitions[3].gun);
            assert.equal(result.transitions[0].air,result.transitions[3].air);
        }
        await page.getByRole("button",{name:"Stop staged attack"}).click();
        const stopped=await page.evaluate(()=>(window as any).stagedStopped);
        assert.deepEqual(stopped.shots,result.engaged.shots);
        assert.equal(stopped.hp,result.engaged.hp);
        assert.equal(stopped.stage,args[3]?0:null);
        assert.equal(stopped.counter,args[3]?0:null);
        console.log("PASS cyclic stages",JSON.stringify({args,stages:result.transitions.slice(0,7),shots:result.engaged.shots.length,hp:result.engaged.hp,stopped:stopped.counter}));
    }
    await page.evaluate(() => (window as any).shutdown());
    assert.deepEqual(errors, []);
    console.log("PASS Chromium", browser.version(), "5 capture kills, 5 turret attack traces, 4 destruction effects, 5 enemy/allied target cases, 5 aircraft destruction cases, 6 carrier experience cases, 7 staged engagement cases; no page errors or external requests.");
}
finally {
    await browser.close();
}
