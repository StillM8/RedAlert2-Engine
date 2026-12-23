// Run against the real game entry point on a local dev OR preview server.
// Tests browser input, not game debug APIs. Only the native platform file
// chooser is substituted: one cancel, one tiny authored ZIP missing the game.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, type BrowserContext, type Locator, type Page } from "playwright";
import { zipBytes } from "../src/test/content/zipFixture";

const url = new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000");
if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || !["http:", "https:"].includes(url.protocol))
    throw new Error("Use a loopback server for this isolated qualification");
const browser = await chromium.launch({ executablePath: process.env.RA2_CHROMIUM || undefined });
const external = new Set<string>();
const screenshotDir = process.env.RA2_QA_SCREENSHOTS;
async function capture(page: Page, label: string) {
    if (!screenshotDir) return;
    await mkdir(screenshotDir, {recursive:true});
    await page.screenshot({path:join(screenshotDir, label + ".png")});
}
async function localOnly(context: BrowserContext) {
    await context.route("**/*", route => {
        const req = new URL(route.request().url());
        if (req.origin !== url.origin) { external.add(req.origin); return route.abort(); }
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        const target = new URL(socket.url());
        if (target.host === url.host && target.protocol === (url.protocol === "https:" ? "wss:" : "ws:"))
            return socket.connectToServer();
        external.add(target.origin); socket.close();
    });
}
async function hittable(control: Locator) {
    const hit = await control.evaluate(element => {
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return { ok: hit === element || element.contains(hit), tag: element.tagName, rect: rect.toJSON() };
    });
    assert.ok(hit.ok, JSON.stringify(hit));
}
async function geometry(page: Page, widths: readonly number[][], touch: boolean) {
    const prompt = page.locator(".game-res-box");
    for (const [width, height] of widths) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
        const control = prompt.getByRole("button", { name: "Close" });
        await hittable(control);
        const bounds = await prompt.boundingBox();
        assert.ok(bounds && bounds.x >= -1 && bounds.y >= -1 &&
            bounds.x + bounds.width <= width + 1 && bounds.y + bounds.height <= height + 1,
            JSON.stringify({ width, height, bounds }));
        if (touch) {
            const b = await control.boundingBox();
            assert.ok(b && b.width >= 44 && b.height >= 44, "touch close must be at least 44 CSS pixels");
        }
        const field = prompt.locator('input[type="url"]');
        await field.scrollIntoViewIfNeeded();
        await hittable(field);
        const archive = prompt.locator(".browse-buttons button").last();
        await archive.scrollIntoViewIfNeeded();
        await hittable(archive);
        // Leave the inner scroller at the top before the next real resize.
        await control.scrollIntoViewIfNeeded();
        console.log(`OK ${touch ? "touch" : "mouse"} ${width}×${height} form fits, controls hit-test`);
    }
}
try {
    const desktop = await browser.newContext({ viewport: {width:1600, height:900}, screen: {width:1920,height:1080}, serviceWorkers:"block", ignoreHTTPSErrors:true });
    await localOnly(desktop);
    const archiveBytes = [...zipBytes({"README.txt": new TextEncoder().encode("Authored QA only; this file is not game content.")})];
    await desktop.addInitScript(({ bytes }) => {
        let calls = 0;
        Object.defineProperty(window, "showOpenFilePicker", {configurable:true, value:async () => {
            document.documentElement.dataset.qaPickerCalls = String(++calls);
            if (calls === 1) throw new DOMException("Cancelled by user", "AbortError");
            const root = await navigator.storage.getDirectory();
            const dir = await root.getDirectoryHandle("qa-file-picker", {create:true});
            const handle = await dir.getFileHandle("incomplete.zip", {create:true});
            const writer = await handle.createWritable(); await writer.write(new Uint8Array(bytes)); await writer.close();
            return [handle];
        }});
    }, {bytes:archiveBytes});
    const page = await desktop.newPage(), pageErrors: string[] = [];
    page.setDefaultTimeout(25000);
    page.on("pageerror", e => pageErrors.push(e.message));
    await page.goto(url.href, {waitUntil:"domcontentloaded",timeout:90000});
    const prompt = page.locator(".game-res-box");
    await prompt.waitFor({timeout:90000});
    await geometry(page, [[1600,900],[800,600],[740,550],[390,844],[320,568],[932,430],[1140,760]], false);
    await capture(page, "desktop-setup");
    const input = prompt.locator('input[type="url"]');
    const draft = "https://example.invalid/never-fetched.zip";
    await input.fill(draft);
    const picker = prompt.locator(".browse-buttons button").last();
    // A real keyboard activation enters the platform chooser boundary.
    await picker.focus(); await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.documentElement.dataset.qaPickerCalls === "1");
    await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    assert.equal(await input.inputValue({timeout:2500}), draft, "Cancel must preserve both the form and its draft");
    console.log("OK keyboard picker cancellation retains draft and does not start CDN or URL loading");
    await picker.click();
    const error = page.locator(".basic-error-box"); await error.waitFor();
    assert.match(await error.innerText(), /required|missing|found|game files/i, "owned-file validation must explain this incomplete archive");
    const ok = error.getByRole("button").first(); await ok.click(); await prompt.waitFor();
    console.log("OK mouse-picked authored incomplete ZIP shows validation; OK returns to a usable chooser");
    await page.reload({waitUntil:"domcontentloaded",timeout:90000}); await prompt.waitFor({timeout:90000});
    // Shift-Tab from the autofocused URL input to the previous native control.
    await input.focus(); await page.keyboard.press("Shift+Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Close");
    await page.keyboard.press("Space");
    await prompt.waitFor({state:"detached",timeout:3500});
    console.log("OK reload reopens chooser without a false installation; keyboard Close activates");
    assert.deepEqual(pageErrors, [], "unhandled error in browser");
    await desktop.close();

    const phone = await browser.newContext({viewport:{width:390,height:844},screen:{width:390,height:844},
        hasTouch:true,isMobile:true,deviceScaleFactor:2, serviceWorkers:"block",ignoreHTTPSErrors:true});
    await localOnly(phone);
    const touchPage = await phone.newPage(); touchPage.setDefaultTimeout(25000);
    await touchPage.goto(url.href, {waitUntil:"domcontentloaded",timeout:90000}); await touchPage.locator(".game-res-box").waitFor({timeout:90000});
    await geometry(touchPage, [[390,844],[844,390],[320,568],[390,844]], true);
    await capture(touchPage, "phone-setup");
    await touchPage.locator('.game-res-box input[type="url"]').tap();
    assert.equal(await touchPage.evaluate(() => document.activeElement?.id), "archiveUrlInput");
    await phone.close();
    assert.deepEqual([...external], [], "no public requests permitted in qualification");
} finally { await browser.close(); }
