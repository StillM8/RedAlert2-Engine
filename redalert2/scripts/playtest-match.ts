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
            // The map editor's own archive is not needed for a skirmish, and
            // the client directory holds the player's own settings rather
            // than content.
            if (/^(map editor|client)$/i.test(name)) continue;
            out.push(...collectFiles(full, `${prefix}${name}/`, mode));
        }
        else if (/\.(mix|ini|map)$/i.test(name)) {
            const size = statSync(full).size;
            // The loose files matter: Mental Omega ships its map list and its
            // maps as loose files beside the archives.
            if (/\.(ini|map)$/i.test(name)) {
                out.push({ path: `${prefix}${name}`, size });
                continue;
            }
            // The browser's origin private file system holds roughly 900 MiB in
            // total, so only the archives a match actually needs are imported.
            // The theme and movie archives are the bulk of the install and
            // are not needed to boot a skirmish.
            if (SKIP_ARCHIVES.has(name.toLowerCase())) {
                continue;
            }
            const isBase = BASE_ARCHIVES.test(name);
            // The base game lives in the storage root and the mod carries
            // only Mental Omega's own archives, so the content is stored once.
            if (mode === "base" ? !isBase : isBase) {
                continue;
            }
            out.push({ path: `${prefix}${name}`, size });
        }
    }
    return out;
}

/**
 * The address the Mental Omega installation is served from.
 *
 * The installation is never copied into the project: the development server
 * serves it from outside the tree, so it can never reach a build.
 */
const MO_HTTP = process.env.MO_HTTP ?? "http://127.0.0.1:4321";
/**
 * The archives a skirmish does not need.
 *
 * The browser's origin private file system holds roughly 900 MiB in total, so
 * only the archives needed to boot a match are imported. The theme and movie
 * archives are the bulk of the install and are not required for gameplay.
 */
/**
 * The archives the browser's storage cannot hold.
 *
 * The origin private file system holds roughly 900 MiB in total, so the
 * theme and movie archives are left out: they are the bulk of the install
 * and a skirmish does not need them.
 */
const SKIP_ARCHIVES = new Set([
    "thememo.mix", "movies01.mix", "movies02.mix", "movmd03.mix", "movmo03.mix",
    "mapsmo03.mix", "multimo.mix",
    // MO's string tables; the retail language archives cover the UI text.
    "expandmo97.mix",
]);
const files = collectFiles(MO_INSTALL);
/**
 * The retail base archives. They go into the storage root, because the engine
 * looks there for the base game before a mod is mounted on top.
 */
/**
 * The base game archives. The loose files stay in the mod, because the
 * storage root only has room for the base game itself.
 */
const baseFiles = collectFiles(MO_INSTALL, "", "base").filter((file) =>
    /\.mix$/i.test(file.path));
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
// earlier one. The served installation is mounted afterwards, so the
// storage stays empty in that mode.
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
const SERVE_ONLY = process.env.PLAYTEST_SERVE_ONLY === "1";
const importResult = SERVE_ONLY ? { ok: true, result: "served" } : await page.evaluate(async (args: { files: { path: string; size: number }[]; base: string }) => {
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
            // The base game lives at the root of the storage, so a file in a
            // subdirectory keeps only its own name there.
            const name = file.path.split("/").pop()!;
            const handle = await root.getFileHandle(name, { create: true });
            const writable = await handle.createWritable();
            const source = file.path.split("/").map(encodeURIComponent).join("/");
            const response = await fetch(`${args.base}/${source}`);
            if (!response.ok) throw new Error(`fetch failed for ${name}: ${response.status}`);
            // The bytes go in piece by piece: a browser refuses a single
            // write past its own size limit, which is what a whole archive
            // in one call would be.
            const reader = response.body!.getReader();
            while (true) {
                const chunk = await reader.read();
                if (chunk.done) break;
                if (chunk.value?.byteLength) {
                    await writable.write(chunk.value);
                }
            }
            await writable.close();
            const stored = (await handle.getFile()).size;
            if (stored !== file.size) {
                throw new Error(`"${name}" stored ${stored} bytes instead of ${file.size}`);
            }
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
// The stored size of every base archive, compared with the original.
const sizes = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const out: string[] = [];
    for await (const name of root.keys()) {
        try {
            const handle = await root.getFileHandle(name);
            out.push(`${name}:${(await handle.getFile()).size}`);
        }
        catch { out.push(`${name}:<directory>`); }
    }
    return out;
});
console.log(`stored sizes: ${sizes.join(" ")}`);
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

// Drive the menu into a skirmish and start a match.
console.log("\ndriving the menu into a skirmish...");
/**
 * Click a menu entry.
 *
 * The sidebar entries are drawn into the WebGL canvas rather than the DOM,
 * so the click is placed at the entry's screen position. The positions are
 * read from the rendered text, which the engine exposes as accessible
 * content next to the canvas.
 */
const clickIfPresent = async (label: string, timeout = 8000): Promise<boolean> => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        // The engine mirrors the menu labels into the DOM for the
        // accessible-name tree, so a hit test against the canvas can be
        // resolved from the label's own element.
        const handle = await page.evaluateHandle((text: string) => {
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            let node = walker.nextNode();
            while (node) {
                if (node.textContent?.trim() === text) {
                    return node.parentElement;
                }
                node = walker.nextNode();
            }
            return null;
        }, label);
        const element = handle.asElement();
        if (element) {
            const box = await element.boundingBox();
            if (box) {
                await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
                console.log(`  clicked "${label}" at ${Math.round(box.x)},${Math.round(box.y)}`);
                await page.waitForTimeout(2500);
                return true;
            }
        }
        await page.waitForTimeout(500);
    }
    console.log(`  "${label}" not found`);
    return false;
};

// A modal dialog blocks the canvas, so any open dialog is answered first.
const dismissDialogs = async (): Promise<void> => {
    for (let attempt = 0; attempt < 6; attempt++) {
        const open = await page.locator(".message-box").count();
        if (open === 0) return;
        const ok = page.locator(".message-box-footer button, .message-box input[type=button]").first();
        if (await ok.count() > 0) {
            await ok.click().catch(() => { });
            console.log("  dismissed a dialog");
            await page.waitForTimeout(1200);
        }
        else {
            return;
        }
    }
};

await dismissDialogs();
// The menu takes a while to appear when the content is served over the
// network, so the click waits for it.
const menuReady = await page.waitForFunction(() => {
    const controller = (window as any).__ra2debug?.mainMenuController;
    return controller?.getCurrentScreen?.()?.constructor?.name === "HomeScreen";
}, undefined, { timeout: 120_000 }).then(() => true).catch(() => false);
console.log(`  the main menu is showing: ${menuReady}`);
await dismissDialogs();
await clickIfPresent("Skirmish");
await page.waitForTimeout(4000);
await page.screenshot({ path: "/tmp/playtest-skirmish.png" });
console.log("  skirmish screenshot: /tmp/playtest-skirmish.png");
const skirmishText = await page.evaluate(() => document.body.innerText.slice(0, 600));
console.log(`  skirmish screen text: ${JSON.stringify(skirmishText.slice(0, 300))}`);

await dismissDialogs();
await page.screenshot({ path: "/tmp/playtest-lobby.png" });
console.log("  lobby screenshot: /tmp/playtest-lobby.png");

/**
 * Click a sidebar entry.
 *
 * The entries are drawn into the canvas, but each one carries a tooltip
 * attribute, so the position is found by looking for the entry whose
 * tooltip mentions the wanted label.
 */
const clickSidebarEntry = async (label: string, timeout = 12000): Promise<boolean> => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        const position = await page.evaluate((wanted: string) => {
            const candidates = [...document.querySelectorAll("[data-r-tooltip]")];
            for (const candidate of candidates) {
                const tooltip = candidate.getAttribute("data-r-tooltip") ?? "";
                if (tooltip.toLowerCase().includes(wanted.toLowerCase())) {
                    const rect = candidate.getBoundingClientRect();
                    if (rect.width > 0 && rect.height > 0) {
                        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
                    }
                }
            }
            return null;
        }, label);
        if (position) {
            await page.mouse.click(position.x, position.y);
            console.log(`  clicked "${label}" at ${Math.round(position.x)},${Math.round(position.y)}`);
            return true;
        }
        await page.waitForTimeout(500);
    }
    console.log(`  "${label}" was not found`);
    return false;
};

// The lobby's entries are drawn into the canvas, so the screen is reached
// through the menu controller and the match is started through the
// lobby's own handler.
const started = await page.evaluate(async () => {
    const debug = (window as any).__ra2debug ?? {};
    const controller = debug.mainMenuController;
    const screen = controller?.getCurrentScreen?.();
    const name = screen?.constructor?.name ?? "none";
    if (!screen) return `no screen (${name})`;
    // The lobby screen keeps the start handler on the debug root.
    const lobby = debug.skirmishLobby;
    if (!lobby?.startGame) {
        return `no lobby on screen ${name}`;
    }
    lobby.startGame();
    return `started from ${name}`;
});
console.log(`  the match was started: ${started}`);
await dismissDialogs();
await page.waitForTimeout(8000);
const lobbyText = await page.evaluate(() => document.body.innerText.slice(0, 300));
console.log(`  lobby text: ${JSON.stringify(lobbyText.slice(0, 160))}`);
// The match loads the whole content graph, which takes a while.
// The map and the whole content graph are loaded over the network, which
// takes a while.
await page.waitForFunction(() => {
    const text = document.body.innerText;
    return text.includes("Power") || text.includes("Credits") || text.includes("Options") ||
        text.length === 0 && !!document.querySelector("canvas");
}, undefined, { timeout: 180_000 }).catch(() => { });
await page.waitForTimeout(20_000);
await page.screenshot({ path: "/tmp/playtest-battle.png" });
console.log("  battle screenshot: /tmp/playtest-battle.png");
const battleText = await page.evaluate(() => document.body.innerText.slice(0, 500));
console.log(`  battle text: ${JSON.stringify(battleText.slice(0, 260))}`);
console.log("\n--- log around the game load ---");
for (const line of logs.slice(-60)) {
    console.log(`  ${line.slice(0, 240)}`);
}
await page.screenshot({ path: "/tmp/playtest-game.png" });
console.log("  game screenshot: /tmp/playtest-game.png");
const gameText = await page.evaluate(() => document.body.innerText.slice(0, 600));
console.log(`  in-game text: ${JSON.stringify(gameText.slice(0, 300))}`);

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
    /GameRes|Profile|profile|Mental|mental|Ares|ares|Import|import|Gui|Splash|Error|error|Failed|Loading|Map|Game|game|Theater|theater/i.test(line));
console.log(`\ninteresting console lines (${interesting.length}):`);
for (const line of interesting.slice(0, 40)) console.log(`  ${line.slice(0, 240)}`);

console.log(`\nconsole errors: ${errors.length}`);
for (const error of errors.slice(0, 10)) console.log(`  ${error}`);

await browser.close();
