// Run against a separate loopback Vite dev server; no real game installation
// needed. The fixture verifies actual GPU output, not just a selected name.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const url = new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000");
if (!["127.0.0.1", "[::1]", "localhost"].includes(url.hostname) || !["http:", "https:"].includes(url.protocol)) {
    throw new Error("Use a loopback Vite dev server");
}
const browser = await chromium.launch({
    executablePath: process.env.RA2_CHROMIUM || undefined,
    args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"],
});
try {
    const context = await browser.newContext({ serviceWorkers: "block", ignoreHTTPSErrors: true });
    const external: string[] = [];
    await context.route("**/*", route => {
        const req = new URL(route.request().url());
        if (req.origin !== url.origin) { external.push(req.origin); return route.abort(); }
        if (req.pathname === "/__skirmish_backdrop_qualification") {
            return route.fulfill({ contentType: "text/html", body: "<!doctype html><main>Authored backdrop QA</main>" });
        }
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        const req = new URL(socket.url());
        if (req.host === url.host && req.protocol === (url.protocol === "https:" ? "wss:" : "ws:")) socket.connectToServer();
        else { external.push(req.origin); socket.close(); }
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    for (const caseInput of [
        { profile: "yr", broken: false },
        { profile: "ra2", broken: false },
        { profile: "mental-omega", broken: false },
        { profile: "yr", mod: "fixture-mod", broken: false },
        { profile: "yr", broken: true },
    ]) {
        await page.goto(url.origin + "/__skirmish_backdrop_qualification");
        const result = await page.evaluate(async ({ profile, mod, broken }) => {
            const load = (name: string) => import(name);
            (await load("/@react-refresh")).injectIntoGlobalHook(window);
            Object.assign(window, { $RefreshReg$: () => {}, $RefreshSig$: () => (x: unknown) => x });
            const { drawSkirmishBackdrops } = await load("/scripts/skirmishBackdropFrameGate.ts");
            return drawSkirmishBackdrops(profile, mod, broken);
        }, caseInput);
        const { home, skirmish, maps, returned, back } = result;
        const selected = caseInput.profile === "yr" && !caseInput.mod && !caseInput.broken;
        assert.equal(home.red.count, 24 * 16, JSON.stringify(result));
        assert.equal(home.blue.count, 0);
        assert.equal(home.green.count, 5 * 4);
        for (const frame of [skirmish, maps, returned, back]) {
            assert.deepEqual(frame.green, home.green);
            assert.deepEqual(frame.position, home.position);
            assert.deepEqual(frame.marker, home.marker);
            assert.equal(frame.error, 0);
        }
        assert.deepEqual(maps, home);
        assert.deepEqual(back, home);
        assert.deepEqual(skirmish, returned);
        if (selected) {
            assert.deepEqual(skirmish.blue, home.red);
            assert.equal(skirmish.red.count, 0);
        } else {
            assert.deepEqual(skirmish, home);
        }
        console.log(JSON.stringify({ case: caseInput, home, skirmish, restored: true }));
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log("OK actual WebGL stock-YR pair; unaffected RA2/MO/custom/malformed fallback; same geometry, marker, and route return.");
}
finally { await browser.close(); }
