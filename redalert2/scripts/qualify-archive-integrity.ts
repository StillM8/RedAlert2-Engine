import assert from "node:assert/strict";
import { chromium } from "playwright";

const built = await Bun.build({
    entrypoints: [import.meta.dir + "/fixtures/archive-integrity.browser.ts"], target: "browser",
    define: { "import.meta.env.DEV": "false", "__RA2_TAURI_BUILD__": "false", "process.env.NODE_ENV": '"production"' },
});
if (!built.success) throw Error(built.logs.map(l => l.message).join("\n"));
const source = await built.outputs[0].text();
if (process.argv.includes("--build-only")) {
    console.log(`Browser qualification bundle built (${built.outputs[0].size} bytes); no Chromium launched.`);
    process.exit(0);
}

const origin = "http://127.0.0.1:17837", block = 1024 * 1024;
const marker = Buffer.from(Uint8Array.from({ length: 2 * block + 37 }, (_, i) => (i * 37 + (i >>> 9)) & 255));
const browser = await chromium.launch({ executablePath: process.env.RA2_CHROMIUM || undefined });
const results: unknown[] = [];
try {
    for (const mode of ["served", "local", "replacement"] as const) {
        const context = await browser.newContext({ serviceWorkers: "block" });
        try {
            const page = await context.newPage(), reads: string[] = [], unexpected: string[] = [];
            page.on("pageerror", e => unexpected.push(e.message));
            await page.routeWebSocket("**/*", ws => { unexpected.push("websocket"); ws.close(); });
            await page.route("**/*", route => {
                const url = new URL(route.request().url());
                if (url.origin === origin) {
                    if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: '<!doctype html><script type="module" src="/fixture.js"></script>' });
                    if (url.pathname === "/fixture.js") return route.fulfill({ contentType: "text/javascript", body: source });
                    if (["/data/ra2.mix", "/data/multi.mix"].includes(url.pathname)) {
                        reads.push(url.pathname);
                        return route.fulfill({ contentType: "application/x-test", body: url.pathname === "/data/ra2.mix" ? marker : Buffer.alloc(0) });
                    }
                }
                unexpected.push(url.toString()); return route.abort();
            });
            await page.goto(origin);
            await page.waitForFunction(() => typeof (window as any).runArchiveIntegrity === "function");
            const out = await page.evaluate(m => (window as any).runArchiveIntegrity(m), mode);
            const slice = (start: number, end: number) => [start, end, end - start, end - start];
            const local = mode === "local", replacement = mode === "replacement";
            const windows = local ? [slice(0, block), slice(block, block + 1)]
                : [slice(0, block), slice(block, 2 * block), slice(2 * block, marker.length)];
            if (replacement) windows.push(slice(0, 0));
            assert.deepEqual(out.windows, windows);
            assert.equal(out.wholeFileReads, 0); assert.equal(out.responseBuffers, 0);
            assert.equal(out.responseBlobs, local ? 0 : replacement ? 2 : 1);
            assert.deepEqual(reads, local ? [] : replacement ? ["/data/ra2.mix", "/data/multi.mix"] : ["/data/ra2.mix"]);
            if (replacement) assert.equal(out.failure, null);
            else {
                assert.equal(out.failure.name, "ChecksumError"); assert.equal(out.failure.file, "ra2.mix");
                const [size, crc] = local ? [block + 1, "EAE08559"] : [marker.length, "3DD13059"];
                assert.equal(out.failure.message, `Checksum mismatch for "ra2.mix" (size: ${size}). Checksum "${crc}" doesn't match known values: E7BA3BE, 5DC70844`);
            }
            assert.deepEqual(unexpected, []);
            results.push({ ...out, reads, unexpected });
        } finally { await context.close(); }
    }
    console.log(JSON.stringify({ chromium: browser.version(), results }, null, 2));
} finally { await browser.close(); }
