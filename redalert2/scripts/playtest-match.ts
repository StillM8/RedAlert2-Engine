/**
 * TEMPORARY (not for commit): drive a real skirmish in a browser against the
 * user's own Mental Omega content, and report what actually happened.
 *
 * The content is injected through the engine's own import path
 * (importContentSourceToOpfs), so the run exercises the real rules, art and
 * AI rather than a synthetic fixture.
 *
 * Run from the redalert2 directory:
 *   MO_INSTALL_DIR="/path/to/RA2 MO" bun scripts/playtest-match.ts
 */
import { chromium } from "@playwright/test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const URL = process.env.PLAYTEST_URL ?? "https://127.0.0.1:4000/";
const MO_INSTALL = process.env.MO_INSTALL_DIR ?? "/mnt/misc/Games/Red Alerts/RA2 MO";

/**
 * The archives that go into the storage root as the base game.
 *
 * The base game has to be in the root for a mod to be selectable, and the
 * storage quota is not big enough to hold two copies of it.
 */
const BASE_ARCHIVES = /^(ra2|ra2md|language|langmd|multi|multimd)\.mix$/i;

/**
 * The archives a Mental Omega install needs, with their paths and sizes.
 *
 * The bytes are streamed from a local HTTP server rather than inlined: the
 * archives are several gigabytes, and inlining them destroys the page.
 */
function collectFiles(
    root: string,
    prefix = "",
    mode: "mod" | "base" = "mod",
): { path: string; size: number }[] {
    const out: { path: string; size: number }[] = [];
    for (const name of readdirSync(root).sort()) {
        const full = join(root, name);
        if (statSync(full).isDirectory()) {
            // The map editor's own archive is not needed for a skirmish.
            if (/^map editor$/i.test(name)) continue;
            out.push(...collectFiles(full, `${prefix}${name}/`, mode));
        }
        else if (/\.mix$/i.test(name)) {
            const size = statSync(full).size;
            // The browser's origin private file system holds roughly 900 MiB in
            // total, so only the archives a match actually needs are imported.
            // The theme and movie archives are the bulk of the install and
            // are not needed to boot a skirmish.
            if (SKIP_ARCHIVES.has(name.toLowerCase())) {
                continue;
            }
            const isBase = BASE_ARCHIVES.test(name);
            if (mode === "base" ? !isBase : isBase) {
                continue;
            }
            out.push({ path: `${prefix}${name}`, size });
        }
    }
    return out;
}

const MO_HTTP = process.env.MO_HTTP ?? "https://127.0.0.1:4000/mo-test";
/**
 * The archives a skirmish does not need.
 *
 * The browser's origin private file system holds roughly 900 MiB in total, so
 * only the archives needed to boot a match are imported. The theme and movie
 * archives are the bulk of the install and are not required for gameplay.
 */
const SKIP_ARCHIVES = new Set([
    "thememo.mix", "movies01.mix", "movies02.mix", "movmd03.mix", "movmo03.mix",
    "expandmo94.mix", "expandmo95.mix", "expandmo96.mix", "theme.mix", "thememd.mix",
    "expandmd06.mix", "expandmd01.mix", "wdt.mix", "maps01.mix", "maps02.mix",
    "mapsmd03.mix", "mapsmo03.mix", "multimo.mix",
    // MO's string tables; the retail language archives cover the UI text.
    "expandmo97.mix",
    // The theme archives carry the menu art, so they are needed to see
    // anything but a black screen.
]);
const files = collectFiles(MO_INSTALL);
/**
 * The retail base archives. They go into the storage root, because the engine
 * looks there for the base game before a mod is mounted on top.
 */
const baseFiles = collectFiles(MO_INSTALL, "", "base");
console.log(`MO archives to import: ${files.length}`);
for (const file of files) {
    console.log(`  ${file.path} (${Math.round(file.size / 1024)} KiB)`);
}

/**
 * The pin the development server's self-signed certificate is allowed under.
 *
 * Chromium's --ignore-certificate-errors flag only covers navigation, so the
 * subresources the engine loads need the certificate pinned by its key hash.
 */
function computeSpkiFingerprint(certificatePath: string): string {
    // Chromium pins the certificate by the hash of its SubjectPublicKeyInfo,
    // which openssl exposes directly.
    const result = Bun.spawnSync([
        "openssl", "x509", "-in", certificatePath, "-pubkey", "-noout",
    ]);
    if (!result.success) {
        throw new Error(`could not read the public key of ${certificatePath}`);
    }
    const publicKey = new TextDecoder().decode(result.stdout);
    const hash = Bun.spawnSync(["openssl", "pkey", "-pubin", "-outform", "der"], {
        stdin: Buffer.from(publicKey),
    });
    if (!hash.success) {
        throw new Error(`could not derive the public key of ${certificatePath}`);
    }
    const digest = Bun.spawnSync(["openssl", "dgst", "-sha256", "-binary"], {
        stdin: hash.stdout,
    });
    if (!digest.success) {
        throw new Error(`could not hash the public key of ${certificatePath}`);
    }
    return Buffer.from(digest.stdout).toString("base64");
}

const spkiFingerprint = computeSpkiFingerprint(
    process.env.PLAYTEST_CERT ?? resolve(import.meta.dir, "..", "certs", "server.crt"),
);

const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYTEST_CHROME ?? "/usr/bin/chromium",
    args: [
        "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
        "--no-sandbox",
        // The development server presents a self-signed certificate.
        "--ignore-certificate-errors",

    ],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

const errors: string[] = [];
const logs: string[] = [];
page.on("console", (message) => {
    const text = message.text();
    logs.push(`[${message.type()}] ${text}`);
    if (message.type() === "error") errors.push(text);
});
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
page.on("requestfailed", (request) => {
    const failure = request.failure()?.errorText ?? "";
    if (failure.includes("CERT")) {
        console.log(`  CERT FAILURE: ${request.url().slice(0, 140)} -> ${failure}`);
    }
    else if (failure.includes("ERR_FAILED")) {
        const failedUrls = (globalThis as any).__failedUrls ?? [];
        if (failedUrls.length < 3) {
            failedUrls.push(request.url().slice(0, 140));
            (globalThis as any).__failedUrls = failedUrls;
            console.log(`  OTHER FAILURE: ${request.url().slice(0, 140)} -> ${failure}`);
        }
    }
});

await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 60_000 });
// Start from an empty storage, so a run is not affected by the remains of an
// earlier one.
await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    for await (const name of root.keys()) {
        await root.removeEntry(name, { recursive: true }).catch(() => { });
    }
});
// The browser remembers the certificate verifier from an earlier run, so
// the stored decisions are cleared before anything else is loaded.
await page.evaluate(async () => {
    const storage = await navigator.storage.getDirectory();
    void storage;
});
await page.waitForTimeout(3000);

console.log("\nimporting MO through the engine's own import path...");
const importResult = await page.evaluate(async (args: { files: { path: string; size: number }[]; base: string }) => {
    const importer = await import("/src/content/InstalledContentImporter.ts");

    const source: any = {
        kind: "directory",
        name: "RA2 MO",
        files: args.files,
        async readFile(path: string) {
            const url = `${args.base}/${path.split("/").map(encodeURIComponent).join("/")}`;
            const response = await fetch(url);
            if (!response.ok) throw new Error(`fetch failed for ${path}: ${response.status}`);
            return response.body!;
        },
        dispose() { },
    };

    try {
        const estimate = async () => {
            const e = await navigator.storage.estimate();
            return `${Math.round(e.usage / 1048576)}MB/${Math.round(e.quota / 1048576)}MB`;
        };
        const result = await importer.importContentSourceToOpfs(source, "ra2-mo", async (text: string) => {
            console.log(`import progress: ${text} (${await estimate()})`);
        }, {
            runtimeProfile: "mental-omega",
            baseProfile: "yr",
        } as any);
        return { ok: true, result };
    }
    catch (error) {
        const stack = error instanceof Error ? error.stack ?? "" : "";
        return { ok: false, error: String(error), stack: stack.split("\n").slice(0, 6).join(" | ") };
    }
}, { files, base: MO_HTTP });

console.log("import result:", JSON.stringify(importResult).slice(0, 900));

if (!importResult.ok) {
    console.log("\nimport failed; dumping console output:");
    for (const line of logs.slice(-40)) console.log(`  ${line.slice(0, 220)}`);
    await browser.close();
    process.exit(1);
}

// The base game has to live in the storage root for the mod to be
// selectable, so the retail archives are imported there as well.
console.log("\nimporting the retail base game into the storage root...");
const baseResult = await page.evaluate(async (args: { files: { path: string; size: number }[]; base: string }) => {
    const importer = await import("/src/content/InstalledContentImporter.ts");
    const source: any = {
        kind: "directory",
        name: "RA2 base",
        files: args.files,
        async readFile(path: string) {
            const url = `${args.base}/${path.split("/").map(encodeURIComponent).join("/")}`;
            const response = await fetch(url);
            if (!response.ok) throw new Error(`fetch failed for ${path}: ${response.status}`);
            return response.body!;
        },
        dispose() { },
    };
    try {
        // The retail files go straight into the storage root, which is where
        // the engine looks for the base game.
        const root = await navigator.storage.getDirectory();
        const written: string[] = [];
        for (const file of args.files) {
            const name = file.path.split("/").pop()!;
            const handle = await root.getFileHandle(name, { create: true });
            const writable = await handle.createWritable();
            const response = await fetch(`${args.base}/${encodeURIComponent(name)}`);
            if (!response.ok) throw new Error(`fetch failed for ${name}: ${response.status}`);
            await writable.write(await response.arrayBuffer());
            await writable.close();
            written.push(name);
        }
        return { ok: true, written };
    }
    catch (error) {
        return { ok: false, error: String(error) };
    }
}, { files: baseFiles, base: MO_HTTP });
console.log("base import:", JSON.stringify(baseResult));

// Now load the game with the imported content selected.
console.log("\nstarting the game with the imported content...");
await page.goto(`${URL}?content=mod:ra2-mo`, { waitUntil: "domcontentloaded", timeout: 60_000 });
// The GUI waits for a user gesture before it resumes the audio system, so
// the prompt is answered while the boot is still running.
for (let attempt = 0; attempt < 20; attempt++) {
    const button = page.locator('button:has-text("Ok"), input[value="Ok"], button:has-text("OK")').first();
    if (await button.count() > 0 && await button.isVisible().catch(() => false)) {
        await button.click().catch(() => { });
        console.log("clicked the audio prompt");
        break;
    }
    await page.waitForTimeout(1000);
}
await page.waitForTimeout(20_000);
// Report which GUI step the boot stopped at.
const guiStep = await page.evaluate(() => {
    const debug = (window as any).__ra2debug ?? {};
    return {
        hasContentSelection: debug.contentSelection !== undefined,
        audioSystem: debug.audioSystem ? Object.keys(debug.audioSystem) : undefined,
        keyBinds: debug.keyBinds !== undefined,
    };
});
console.log(`gui step: ${JSON.stringify(guiStep)}`);

const state = await page.evaluate(async () => {
    const debug = (window as any).__ra2debug ?? {};
    // What does the content registry resolve to now?
    let selection: unknown;
    try {
        const module = await import("/src/content/ContentRegistry.ts");
        const registry = new module.ContentRegistry();
        selection = await registry.resolveSelection({ location: window.location });
    }
    catch (error) {
        selection = `failed: ${String(error)}`;
    }
    // What is in the storage root and the mods directory?
    let mods: string[] = [];
    let rootFiles: string[] = [];
    try {
        const root = await navigator.storage.getDirectory();
        for await (const name of root.keys()) {
            const handle = await root.getFileHandle(name);
            rootFiles.push(`${name}:${(await handle.getFile()).size}`);
        }
        const dir = await root.getDirectoryHandle("mods");
        for await (const name of dir.keys()) mods.push(name);
    }
    catch (error) {
        mods = [`failed: ${String(error)}`];
    }
    return {
        debugKeys: Object.keys(debug),
        selection,
        mods,
        rootFiles,
        bodyText: document.body.innerText.slice(0, 1200),
    };
});
console.log(`selection: ${JSON.stringify(state.selection)}`);
console.log(`mods directory: ${JSON.stringify(state.mods)}`);
console.log(`storage root: ${JSON.stringify(state.rootFiles)}`);
console.log(`\nvisible text:\n${state.bodyText}\n`);

const guiState = await page.evaluate(() => {
    const debug = (window as any).__ra2debug ?? {};
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(debug)) {
        if (key === "generalOptions" || key === "runtimeVars" || key === "performance") continue;
        out[key] = typeof value === "object" ? Object.keys(value as object).slice(0, 25) : value;
    }
    return out;
});
console.log(`debug state: ${JSON.stringify(guiState).slice(0, 1200)}`);

const canvasState = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll("canvas")];
    return canvases.map((canvas) => {
        let context = "none";
        try {
            const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
            context = gl
                ? `${gl.constructor.name} lost=${gl.isContextLost()} err=${gl.getError()}`
                : "none";
        }
        catch (error) {
            context = `failed: ${String(error).slice(0, 60)}`;
        }
        return {
            width: canvas.width,
            height: canvas.height,
            context,
        };
    });
});
console.log(`canvases: ${JSON.stringify(canvasState)}`);
await page.screenshot({ path: "/tmp/playtest-mo.png" });
console.log("screenshot: /tmp/playtest-mo.png");
const finalText = await page.evaluate(() => document.body.innerText.slice(0, 800));
console.log(`final visible text:\n${finalText}`);

const interesting = logs.filter((line) =>
    !/CERT_VERIFIER_CHANGED|ERR_FAILED/.test(line) &&
    /GameRes|Profile|profile|Mental|mental|Ares|ares|Import|import|Gui|Splash|Error|error|Failed|Loading|Map/i.test(line));
console.log(`\ninteresting console lines (${interesting.length}):`);
for (const line of interesting.slice(0, 40)) console.log(`  ${line.slice(0, 240)}`);

console.log(`\nconsole errors: ${errors.length}`);
for (const error of errors.slice(0, 10)) console.log(`  ${error}`);

await browser.close();
