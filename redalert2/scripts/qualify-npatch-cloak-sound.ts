import { chromium } from "playwright";
import assert from "node:assert/strict";

const b = await Bun.build({ entrypoints: [import.meta.dir + "/fixtures/npatch-cloak-sound.browser.ts"],
    target: "browser", define: { "import.meta.env.DEV": "false", "__RA2_TAURI_BUILD__": "false" } });
if (!b.success) throw Error(b.logs.map(l => l.message).join("\n"));
const script = await b.outputs[0].text();
const browser = await chromium.launch({ executablePath: process.env.RA2_CHROMIUM || undefined });
try {
    const page = await browser.newPage({ serviceWorkers: "block" }), errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    const origin = "http://127.0.0.1:4000";
    await page.route("**/*", r => {
        const u = new URL(r.request().url());
        if (u.origin !== origin) { errors.push("unexpected external request"); return r.abort(); }
        if (u.pathname === "/bundle.js") return r.fulfill({ contentType: "text/javascript", body: script });
        return r.fulfill({ contentType: "text/html", body: '<!doctype html><body><script type="module" src="/bundle.js"></script></body>' });
    });
    await page.routeWebSocket("**/*", r => { errors.push("unexpected websocket"); r.close(); });
    await page.goto(origin);
    await page.waitForFunction(() => typeof (window as any).mountCloakSound === "function");
    const input = "TEST_IN", out = "TEST_OUT", gc = "TEST_GLOBAL", gd = "TEST_GOUT",
        def = "NavalUnitEmerge", wrong = "TEST_OTHER";
    const cases: Array<[any, string[], string?]> = [
        [{cloak:input,decloak:out,globalCloak:gc,globalDecloak:gd},[input,out,input]],
        [{cloak:input,globalCloak:gc,globalDecloak:gd},[input,gd,input]],
        [{decloak:out,globalCloak:gc},[gc,out,gc]],
        [{globalCloak:gc},[gc,gc,gc]], [{},[def,def,def]],
        [{cloakable:false,cloak:input,decloak:out},[]],
        [{silentFire:true,cloak:input,decloak:out},[input]],
        [{globalCloak:gc,otherSectionDecloak:wrong},[gc,gc,gc]],
        [{globalCloak:gc,globalDecloak:gd,otherSectionDecloak:wrong},[gc,gd,gc]],
        [{globalCloak:gc,otherSectionDecloak:wrong},[gc,wrong,gc],"none"],
        [{cloak:input,decloak:out},[input,out,input],"none"],
    ];
    for (const [settings, expected, edition] of cases) {
        const pre = await page.evaluate(a => (window as any).mountCloakSound(a), [settings,edition ?? "extended-169"]);
        assert.equal(pre.hitPoints,1000);
        await page.getByRole("button",{name:"Attack with selected vehicle"}).click();
        const s=await page.evaluate(()=>(window as any).readCloakSound());
        assert.equal(s.hitPoints,990);
        assert.deepEqual(s.events.map((e:any)=>e.active),settings.cloakable===false?[]:settings.silentFire?[true]:[true,false,true]);
        const calls=s.audio.filter((c:any)=>c.target===s.id && (c.id.startsWith("TEST") || c.id===def));
        assert.deepEqual(calls.map((c:any)=>c.id),expected);
        assert.deepEqual(calls.map((c:any)=>c.tick),s.events.map((e:any)=>e.tick));
        assert.ok(calls.every((c:any)=>c.channel===s.effectChannel && c.volume===1 && c.loops===0));
        console.log("PASS",JSON.stringify({settings,edition:edition??"extended-169",calls,health:s.hitPoints}));
    }
    await page.evaluate(() => (window as any).closeCloakSound());
    assert.deepEqual(errors, []);
    console.log("PASS Chromium", browser.version(), cases.length, "authored cloak sound dispatch matches, no external requests or page errors");
} finally { await browser.close(); }
