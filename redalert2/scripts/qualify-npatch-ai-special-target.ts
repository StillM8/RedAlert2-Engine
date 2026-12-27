import { chromium } from "playwright";
import assert from "node:assert/strict";

const b = await Bun.build({ entrypoints: [import.meta.dir + "/fixtures/npatch-ai-special-target.browser.ts"],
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
    await page.waitForFunction(() => typeof (window as any).mountSpecial === "function");
    const ext = "extended-169";
    const cases: Array<[any[], "power" | "guard"]> = [
        [["none", "normal", 1, 2], "power"], [[ext, "normal", 1, 2], "guard"],
        [[ext, "brutal", 2, 1], "guard"], [[ext, "easy", 1, 3], "guard"],
        [[ext, "normal", 0, 4], "power"], [[ext, "normal", 4, 0], "power"],
        [[ext, "normal"], "power"], [[ext, "normal", 1, 2, []], "power"],
        [[ext, "normal", 1, 2, ["bad", "bad"]], "power"],
        [[ext, "normal", 1, 2, ["10,10,400", "bad"]], "guard"],
        [[ext, "normal", 1, 0, ["0,0,0"]], "guard"],
        [[ext, "normal", 1, 2, undefined, true], "guard"],
        [[ext, "normal", 1, 2, ["400,400,400", "200,200,200"], true], "power"],
    ];
    for (const [args, chosen] of cases) {
        const pre = await page.evaluate(a => (window as any).mountSpecial(a), args);
        assert.equal(pre.power.hp, 1000); assert.equal(pre.guard.hp, 1000);
        assert.deepEqual(pre.launches, []); assert.deepEqual(pre.strikes, []);
        await page.getByRole("button", { name: "Run the skirmish AI" }).click();
        const s = await page.evaluate(() => (window as any).readSpecial());
        assert.ok(s.visible.includes(s.power.id) && s.visible.includes(s.guard.id));
        assert.equal(s.launches.length, 1); assert.equal(s.strikes.length, 1);
        assert.deepEqual(s.launches[0].tile, s[chosen].tile);
        assert.deepEqual(s.strikes[0].tile, s[chosen].tile);
        assert.equal(s.launches[0].weapon, "TESTSTORM"); assert.equal(s.strikes[0].warhead, "STORMWH");
        assert.ok(s.launches[0].tick < s.strikes[0].tick); assert.equal(s[chosen].hp, 969);
        assert.equal(s[chosen === "power" ? "guard" : "power"].hp, 1000);
        console.log("PASS", JSON.stringify({ args, chosen, launch: s.launches[0], strike: s.strikes[0], hp: [s.power.hp, s.guard.hp] }));
    }
    await page.evaluate(() => (window as any).closeSpecial());
    assert.deepEqual(errors, []);
    console.log("PASS Chromium", browser.version(), cases.length, "authored matches, no external requests or page errors");
} finally { await browser.close(); }
