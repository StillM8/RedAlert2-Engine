// Real ModSelScreen/React + menu import/7-Zip + fresh Chromium OPFS.
// Authored package fixtures only. The menu host and OS picker are substituted;
// this does not load a retail game or execute any native modules.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { zipBytes } from "../src/test/content/zipFixture";

const url = new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000");
if (!["http:", "https:"].includes(url.protocol) || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("Use a loopback Vite server");
}
const origin = url.origin;
const browser = await chromium.launch({ headless: true, executablePath: process.env.RA2_CHROMIUM || undefined });
try {
    const context = await browser.newContext({ serviceWorkers: "block", viewport: { width: 920, height: 640 },
        ignoreHTTPSErrors: true });
    const external: string[] = [], errors: string[] = [];
    await context.route("**/*", route => {
        const requested = new URL(route.request().url());
        if (requested.origin !== origin) { external.push(requested.origin); return route.abort(); }
        if (requested.pathname === "/__mod_capability_gate") return route.fulfill({
            contentType: "text/html",
            body: '<!doctype html><link rel="stylesheet" href="/css/main-legacy.css"><div id="ra2web-root" style="position:relative; width:632px; height:570px; overflow:hidden"><main></main></div><nav style="position:fixed;top:10px;right:10px"></nav>',
        });
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        const requested = new URL(socket.url());
        if (requested.host !== url.host || requested.protocol !== (url.protocol === "https:" ? "wss:" : "ws:")) {
            external.push(requested.origin); socket.close();
        } else socket.connectToServer();
    });
    const page = await context.newPage();
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(30000);

    async function openMods(query = "") {
        await page.goto(origin + "/__mod_capability_gate" + query);
        await page.evaluate(async () => {
            const load = (path: string) => import(path);
            (await load("/@react-refresh")).injectIntoGlobalHook(window);
            Object.assign(window, { $RefreshReg$: () => {}, $RefreshSig$: () => (x: unknown) => x });
            await load("/src/setupThreeGlobal.ts");
            const [{ ModSelScreen }, { ModManager }, { RealFileSystemDir }, { renderJsx }, { Strings }] = await Promise.all([
                load("/src/gui/screen/mainMenu/modSel/ModSelScreen.ts"), load("/src/gui/screen/mainMenu/modSel/ModManager.ts"),
                load("/src/data/vfs/RealFileSystemDir.ts"), load("/src/gui/jsx/jsx.ts"), load("/src/data/Strings.ts"),
            ]);
            const locale = await (await fetch("/res/locale/en-US.json")).json();
            const strings = new Strings(locale);
            const root = await navigator.storage.getDirectory();
            const directory = new RealFileSystemDir(await root.getDirectoryHandle("mods", { create: true }));
            const manager = new ModManager(window.location, directory, { loadText: async () => "[General]\n" });
            const messages = { show() {}, destroy() {}, updateText() {}, confirm: async () => true, alert: async () => {} };
            const errorHandler = { handle(error: unknown, message: string) { document.body.dataset.error = String(error); document.body.dataset.errorText = message; } };
            const screen = new ModSelScreen({}, strings, { render: (element: unknown) => renderJsx(element, {}) },
                errorHandler, messages, manager, "", undefined, {}, {}, {});
            screen.setController({
                toggleMainVideo() {}, showSidebarButtons() {}, hideSidebarButtons: async () => {},
                setMainComponent(uiObject: any) {
                    const element = uiObject.getHtmlContainer();
                    element.setSize(632, 570);
                    element.render();
                    document.querySelector("main")!.replaceChildren(element.getElement());
                },
                setSidebarButtons(buttons: { label: string; disabled?: boolean; onClick: () => Promise<void> }[]) {
                    document.querySelector("nav")!.replaceChildren(...buttons.map(({label,disabled,onClick}) => {
                        const button = document.createElement("button");
                        button.textContent=label; button.disabled=!!disabled;
                        button.onclick=async () => {
                            try { await onClick(); } catch (error) { document.body.dataset.error=String(error); }
                            document.body.dataset.done="true";
                        };
                        return button;
                    }));
                },
            });
            await screen.onEnter();
        });
    }

    async function importArchive(files: Record<string, string>, expectedError?: string) {
        const bytes = [...zipBytes(files)];
        await page.evaluate(bytes => {
            delete document.body.dataset.done;
            delete document.body.dataset.error;
            delete document.body.dataset.errorText;
            const file = new File([new Uint8Array(bytes)], "authored-capability-fixture.zip");
            Object.defineProperty(window, "showOpenFilePicker", { configurable: true, value: async () => [{ getFile: async () => file }] });
        }, bytes);
        await page.getByRole("button", { name: "Import...", exact: true }).click();
        await page.waitForFunction(() => document.body.dataset.done === "true" || document.body.dataset.error);
        if (expectedError) {
            assert.ok((await page.locator("body").getAttribute("data-error"))?.includes("PackageProfileError"));
            assert.ok((await page.locator("body").getAttribute("data-error-text"))?.includes(expectedError));
        } else assert.equal(await page.locator("body").getAttribute("data-error"), null);
    }

    await openMods();
    await importArchive({
        "Release/MODCD.INI": "[General]\nID=fixture-a\nName=Capability fixture A\nVersion=1\n",
        "Release/RULESMD.INI": "[#include]\n1=Data/Types/custom.ini\n",
        "Release/Data/Types/custom.ini": "[InfantryTypes]\n0=Fixture\n[Fixture]\nGivesBounty=yes\nInvented.Unknown=secret_value_not_for_diagnostics\n",
        "Release/Empty.INI": "; Comments only\n",
        "Release/Engine/Unknown.DLL": "not an executable; synthetic marker",
        "Release/expandmd91.mix": "not a real MIX; never opened by advisory",
    });
    const report = page.locator(".mod-scan");
    await report.getByText("Loose INIs read: 3", { exact: true }).waitFor();
    const detail = report.getByText("Partial, unsupported and unregistered feature evidence (1)", { exact: true });
    await detail.click();
    await report.getByText("Data/Types/custom.ini:4 [Fixture] GivesBounty", { exact: true }).waitFor();
    await report.getByText("Unclassified setting examples (up to 30)", { exact: true }).click();
    await report.getByText("Data/Types/custom.ini:5 [Fixture] Invented.Unknown (1)", { exact: true }).waitFor();
    assert.ok(!(await report.innerText()).includes("secret_value_not_for_diagnostics"));
    await report.getByText("Engine/Unknown.DLL", { exact: true }).waitFor();
    await report.getByText("MIX archive inventory (1)", { exact: true }).click();
    await report.getByText("expandmd91.mix", { exact: true }).waitFor();
    const layout = await report.evaluate(el => ({ box: el.getBoundingClientRect().toJSON(), rootBottom: document.getElementById("ra2web-root")!.getBoundingClientRect().bottom, scroll: el.scrollHeight, client: el.clientHeight }));
    assert.ok(layout.scroll > layout.client && layout.box.height <= 190 && layout.box.bottom <= layout.rootBottom, JSON.stringify(layout));
    console.log("PASS arbitrary nested INI, registry evidence/source line, empty INI, native/MIX limits, scrollable real Mods panel");
    await importArchive({
        "Other/MODCD.INI": "[General]\nID=fixture-b\nName=Capability fixture B\nVersion=1\n",
        "Other/expandmd92.mix": "synthetic marker",
        "Other/plugin.asi": "synthetic marker",
    });
    await report.getByText("No loose INI files were read. This does not establish compatibility.", { exact: true }).waitFor();
    await report.getByText("plugin.asi", { exact: true }).waitFor();
    assert.ok(!(await report.innerText()).includes("custom.ini"), "Stale scan displayed for second package");
    await openMods();
    await page.locator(".mod-name").filter({ hasText: "Capability fixture A" }).click();
    await report.getByText("Loose INIs read: 3", { exact: true }).waitFor();
    await page.locator(".mod-name").filter({ hasText: "Capability fixture B" }).click();
    await report.getByText("plugin.asi", { exact: true }).waitFor();
    await page.locator(".mod-name").filter({ hasText: "Capability fixture A" }).click();
    await report.getByText("Engine/Unknown.DLL", { exact: true }).waitFor();
    assert.ok(!(await report.innerText()).includes("plugin.asi"), "Wrong selected package");
    console.log("PASS archive-only package is not certified, automatic import refresh, cold OPFS reload and A→B→A selection isolation");

    // File names prove only library readiness here; no fake retail content is
    // mounted or called a game. The package itself deliberately has no md/mo
    // filename signature, so only its explicit declaration selects YR.
    await page.evaluate(async () => {
        const root = await navigator.storage.getDirectory();
        for (const name of ["ra2.mix","multi.mix","language.mix","ra2md.mix","multimd.mix","langmd.mix"])
            await root.getFileHandle(name, { create: true });
    });
    await openMods();
    await importArchive({
        "New/modcd.ini": "[General]\nID=fixture-profile\nName=Declared profile fixture\nBaseProfile=YR\nRuntimeProfile=YR\nExtensions=Phobos,Custom-Data\n",
        "New/Other.ini": "[Fixture]\nStrength=150\n",
    });
    const details = page.locator(".mod-details");
    await details.getByText("Declared extensions (not certified):", {exact:true}).waitFor();
    await details.getByText("phobos, custom-data", {exact:true}).waitFor();
    assert.equal(await page.getByRole("button",{name:"Load",exact:true}).isEnabled(), true);
    assert.equal(await details.getByText("yr", {exact:true}).count(), 2);
    await Promise.all([
        page.waitForURL(u=>u.searchParams.get("content")==="mod:fixture-profile"),
        page.getByRole("button",{name:"Load",exact:true}).click(),
    ]);
    await openMods("?content=mod:fixture-profile");
    await page.getByRole("button",{name:"Unload",exact:true}).waitFor();
    await details.getByText("phobos, custom-data",{exact:true}).waitFor();
    await openMods();
    await page.getByRole("button",{name:"Unload",exact:true}).waitFor();
    const selectedProfile = await page.evaluate(async () => {
        const load=(path:string)=>import(path);
        const {ContentRegistry}=await load("/src/content/ContentRegistry.ts");
        return (await new ContentRegistry().resolveSelection({location:window.location,persist:false})).packageProfile;
    });
    assert.deepEqual(selectedProfile,{baseProfile:"yr",runtimeProfile:"yr",extensions:["phobos","custom-data"]});
    console.log("PASS explicit arbitrary package profile selects and persists YR without filename signature");

    // Exercise the second (transactional picker/desktop-shell) import path too.
    const source = [...zipBytes({
        "Shell/modcd.ini":"[General]\nID=fixture-shell\nName=Declared shell fixture\nBaseProfile=yr\nProfileId=yr\nExtensions=custom-bridge\n",
        "Shell/Unknown.ini":"[Fixture]\n",
    })];
    const imported = await page.evaluate(async bytes => {
        const load = (path:string) => import(path);
        const [{BrowserContentProvider},{importContentSourceToOpfs}] = await Promise.all([
            load("/src/content/BrowserContentProvider.ts"),load("/src/content/InstalledContentImporter.ts"),
        ]);
        const file = new File([new Uint8Array(bytes)], "shell-fixture.zip");
        Object.defineProperty(window,"showOpenFilePicker",{configurable:true,value:async()=>[{name:file.name,getFile:async()=>file}]});
        const source = await new BrowserContentProvider().pickModArchives();
        if (!source) throw new Error("Missing source");
        try { return await importContentSourceToOpfs(source); }
        finally { await source.dispose(); }
    }, source);
    assert.deepEqual({id:imported.id,base:imported.baseProfile,runtime:imported.runtimeProfile,extensions:imported.extensions},
        {id:"fixture-shell",base:"yr",runtime:"yr",extensions:["custom-bridge"]});
    console.log("PASS second archive picker and transactional importer honor the same descriptor");

    // Simulate an obsolete/corrupt completion record, not a game.
    await page.evaluate(async () => {
        const root=await navigator.storage.getDirectory();
        const mod=await (await root.getDirectoryHandle("mods")).getDirectoryHandle("fixture-profile");
        const handle=await mod.getFileHandle(".ra2-content.json");
        const stored=JSON.parse(await (await handle.getFile()).text());
        stored.runtimeProfile="obsolete-runtime";
        const writer=await handle.createWritable();
        await writer.write(JSON.stringify(stored)); await writer.close();
    });
    const rejected=await page.evaluate(async () => {
        const load=(path:string)=>import(path);
        const [{ContentRegistry},{Strings},{rejectedPackageText}] = await Promise.all([
            load("/src/content/ContentRegistry.ts"),load("/src/data/Strings.ts"),load("/src/gui/screen/mainMenu/modSel/ModProfileDiagnostics.ts"),
        ]);
        const strings=new Strings(await (await fetch("/res/locale/en-US.json")).json());
        const preview=await new ContentRegistry().resolveSelection({location:window.location,persist:false});
        const storageBefore=localStorage.getItem("_ra2_active_content");
        const normal=await new ContentRegistry().resolveSelection({location:window.location});
        return {preview,storageBefore,normal,after:localStorage.getItem("_ra2_active_content"),
            notice:rejectedPackageText(strings,normal.rejectedPackage)};
    });
    assert.equal(rejected.storageBefore,"mod:fixture-profile");
    assert.equal(rejected.preview.id,"builtin:yr");
    assert.deepEqual(rejected.normal.rejectedPackage,{modId:"fixture-profile",issue:"invalid-runtime"});
    assert.equal(rejected.normal.id,"builtin:yr");
    assert.equal(rejected.after,null);
    assert.ok(rejected.notice.includes("Could not load mod fixture-profile") && rejected.notice.includes("Unknown runtime profile"));
    await openMods("?content=mod:fixture-profile");
    await page.locator(".mod-name").filter({hasText:"Declared profile fixture"}).click();
    await details.locator(".mod-profile-issue").getByText("Unknown runtime profile. This package cannot be loaded as a retail fallback.").waitFor();
    assert.equal(await page.getByRole("button",{name:"Load",exact:true}).isDisabled(),true);
    await importArchive({
        "Bad/modcd.ini":"[General]\nID=fixture-rejected\nName=Rejected profile fixture\nRuntimeProfile=obsolete-runtime\n",
        "Bad/Other.ini":"[Fixture]",
    }, "Unknown runtime profile");
    assert.equal(await page.locator(".mod-name").filter({hasText:"Rejected profile fixture"}).count(),0);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log("PASS stale metadata rejected, fallback notice retains exact reason, Load disabled, invalid import not installed; zero third-party requests/page errors");
} finally { await browser.close(); }
