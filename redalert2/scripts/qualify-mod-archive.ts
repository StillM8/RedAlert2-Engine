// Run against the engine's local Vite server only. A new browser context uses
// empty, disposable OPFS. The test supplies a file instead of using your OS
// picker and a minimal sidebar host instead of requiring retail menu artwork.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { zipBytes } from "../src/test/content/zipFixture";
const origin = new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000").origin;
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname)) throw new Error("Use a loopback Vite server");
const browser = await chromium.launch({ executablePath: process.env.RA2_CHROMIUM || undefined, headless: true });
try {
    const context = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: "block" });
    await context.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        if (url.pathname === "/__ra2_mod_probe") return route.fulfill({
            contentType: "text/html", body: "<!doctype html><html><body><main></main></body></html>",
        });
        return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    await page.goto(origin + "/__ra2_mod_probe");
    const archive = zipBytes({
        "Release/MODCD.INI": "[General]\nID=probe-fixture\nName=Archive probe\nVersion=1.2\n",
        "Release/RULESMD.INI": "[#include]\n1=Rules/Units.ini\n[FixtureUnit]\nStrength=25\n",
        "Release/Rules/Units.ini": "[FixtureUnit]\nStrength=150\n",
    });
    await page.evaluate(async ({ bytes }: { bytes: number[] }) => {
        const load = (path: string) => import(path);
        // The fixture page omits the real index; install Vite's usual React preamble.
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window, { $RefreshReg$: () => {}, $RefreshSig$: () => (type: unknown) => type });
        await load("/src/setupThreeGlobal.ts");
        const [{ ModSelScreen }, { ModManager }, { RealFileSystemDir }] = await Promise.all([
            load("/src/gui/screen/mainMenu/modSel/ModSelScreen.ts"), load("/src/gui/screen/mainMenu/modSel/ModManager.ts"),
            load("/src/data/vfs/RealFileSystemDir.ts"),
        ]);
        const root = await navigator.storage.getDirectory();
        const fs = new RealFileSystemDir(await root.getDirectoryHandle("mods", { create: true }));
        const zip = new File([new Uint8Array(bytes)], "release-123.zip");
        // The operating-system dialog is the only substitution in the actual click → import path.
        Object.defineProperty(window, "showOpenFilePicker", { configurable: true, value: async () => [{ getFile: async () => zip }] });
        const strings = { get: (key: string) => key };
        const modManager = new ModManager(window.location, fs, {});
        const messages = { show() {}, updateText() {}, destroy() {}, alert: async () => {}, confirm: async () => true };
        const errors = { handle(error: unknown) { document.body.dataset.error = String(error); } };
        const screen = new ModSelScreen({}, strings, {}, errors, messages, modManager, "", undefined, {}, {}, {});
        screen.setController({ setSidebarButtons(buttons: { label: string; disabled?: boolean; onClick: () => Promise<void> }[]) {
            const host = document.querySelector("main")!;
            host.replaceChildren(...buttons.map(({ label, disabled, onClick }) => {
                const button = document.createElement("button");
                button.textContent = label; button.disabled = !!disabled;
                button.onclick = async () => {
                    try { await onClick(); } catch (e) { document.body.dataset.error = String(e); }
                    document.body.dataset.done = "true";
                };
                return button;
            }));
        } });
        screen.updateSidebarButtons();
    }, { bytes: [...archive] });
    await page.getByRole("button", { name: "GUI:ImportMod", exact: true }).click();
    await page.waitForFunction(() => document.body.dataset.done === "true" || document.body.dataset.error);
    assert.equal(await page.locator("body").getAttribute("data-error"), null);
    await page.reload();
    const result = await page.evaluate(async () => {
        const load = (path: string) => import(path);
        const [{ ContentRegistry }, { RealFileSystem }, { VirtualFileSystem }, { IniSourceLoader }] = await Promise.all([
            load("/src/content/ContentRegistry.ts"), load("/src/data/vfs/RealFileSystem.ts"),
            load("/src/data/vfs/VirtualFileSystem.ts"), load("/src/engine/IniSourceLoader.ts"),
        ]);
        const root = await navigator.storage.getDirectory();
        const entry = (await new ContentRegistry().listLibrary()).find((x: any) => x.id === "mod:probe-fixture");
        if (!entry) throw new Error("Package was not listed after reload");
        const handle = await (await root.getDirectoryHandle("mods")).getDirectoryHandle(entry.modId);
        const rfs = new RealFileSystem(); rfs.addDirectoryHandle(handle);
        const vfs = new VirtualFileSystem(rfs, console);
        await vfs.loadStandaloneFiles();
        const rules = new IniSourceLoader(vfs).loadEffectiveIni("rulesmd.ini");
        return { id: entry.id, name: entry.name, version: entry.version, profile: entry.profileId, status: entry.status,
            strength: rules?.ini.getSection("FixtureUnit")?.getNumber("Strength"), diagnostics: rules?.graph.diagnostics.length };
    });
    assert.deepEqual(result, { id: "mod:probe-fixture", name: "Archive probe", version: "1.2", profile: "yr",
        status: "needs-base", strength: 150, diagnostics: 0 });
    console.log(JSON.stringify(result));
} finally {
    await browser.close();
}
