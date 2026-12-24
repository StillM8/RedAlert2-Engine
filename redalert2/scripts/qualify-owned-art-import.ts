// Standalone Chromium/OPFS gate for the original-install importer. Every
// input is authored here; no retail files, mod download or personal profile.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { makeTerrainTile } from "../src/test/data/tmpTerrainFixture";
import { MixEntry } from "../src/data/MixEntry";
import { silentWaveFixture } from "../src/test/data/silentWaveFixture";
import { zipBytes } from "../src/test/content/zipFixture";

const origin = new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000").origin;
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname)) throw new Error("Use a loopback Vite server");
const encode = (s: string) => new TextEncoder().encode(s);
type Files = Record<string, Uint8Array>;

// RA flags=0 (no encryption), count, payload length, sorted index, payload.
function mix(files: Files = {}) {
    const rows = Object.entries(files).map(([name, data]) => ({ id: MixEntry.hashFilename(name) >>> 0, data }))
        .sort((a, b) => a.id - b.id);
    const start = 10 + rows.length * 12, size = rows.reduce((n, r) => n + r.data.length, 0);
    const bytes = new Uint8Array(start + size), view = new DataView(bytes.buffer);
    view.setUint16(4, rows.length, true); view.setUint32(6, size, true);
    let offset = 0;
    rows.forEach(({ id, data }, i) => {
        const row = 10 + 12 * i;
        view.setUint32(row, id, true); view.setUint32(row + 4, offset, true); view.setUint32(row + 8, data.length, true);
        bytes.set(data, start + offset); offset += data.length;
    });
    return bytes;
}

// One colored voxel, one matching one-frame identity animation.
const body = 802 + 28, tail = body + 13;
const vxl = new Uint8Array(tail + 92), v = new DataView(vxl.buffer);
vxl.set(encode("Voxel Animation")); vxl.set(encode("Body"), 802);
for (const i of [16, 20, 24]) v.setUint32(i, 1, true);
v.setUint32(28, 13, true); vxl.set([16, 31], 32);
v.setUint32(802 + 20, 1, true); v.setUint32(802 + 24, 2, true);
v.setUint32(body + 4, 4, true); vxl.set([0, 1, 19, 3, 1], body + 8);
v.setUint32(tail + 4, 4, true); v.setUint32(tail + 8, 8, true);
for (const offset of [12, 16, 36, 56, 76, 80, 84]) v.setFloat32(tail + offset, 1, true);
vxl.set([1, 1, 1, 4], tail + 88);
const hva = new Uint8Array(88), h = new DataView(hva.buffer);
hva.set(encode("fixture")); hva.set(encode("Body"), 24);
h.setUint32(16, 1, true); h.setUint32(20, 1, true);
for (const offset of [40, 60, 80]) h.setFloat32(offset, 1, true);
// One uncompressed sprite pixel and a 6-bit RGB palette.
const shp = new Uint8Array(33), s = new DataView(shp.buffer);
for (const offset of [2, 4, 6, 12, 14]) s.setUint16(offset, 1, true);
s.setUint32(28, 32, true); shp[32] = 19;
const pal = new Uint8Array(768); pal.set([51, 13, 2], 19 * 3);
const loose: Files = { "Fixture.VXL": vxl, "FiXtUrE.HvA": hva, "ICON.SHP": shp, "COLORS.PAL": pal };
loose["Probe.WaV"] = silentWaveFixture(1);
for (const name of ["ThEmE.InI", "THEMEMD.ini", "ThemeMO.ini"])
    loose[name] = encode("[Themes]\n0=Opt\n[Opt]\nSound=Probe\n");
for (const suffix of ["TeM", "SnO", "UrB", "UbN", "DeS", "LuN"]) loose["Probe01." + suffix] = makeTerrainTile(true);
const withLocal = (files: Files) => mix({ "local.mix": mix(files) });

const browser = await chromium.launch({ executablePath: process.env.RA2_CHROMIUM || undefined });
try {
    const context = await browser.newContext({ serviceWorkers: "block", ignoreHTTPSErrors: true });
    const external: string[] = [];
    let wasmResponses = 0;
    context.on("response", r => {
        if (r.url() === origin + "/7zz.wasm" && r.ok()) wasmResponses++;
    });
    await context.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
        if (url.pathname === "/__owned_art_gate") return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Import gate</title>" });
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if (new URL(socket.url()).host !== new URL(origin).host) { external.push(socket.url()); socket.close(); }
        else socket.connectToServer();
    });
    async function openCase() {
        // Each case is an independent import. Dispose its page and WASM heap
        // before using the next, while the context retains the real OPFS.
        const page = await context.newPage();
        if (process.env.RA2_IMPORT_VERBOSE) page.on("console", msg => console.log(msg.type(), msg.text()));
        await page.goto(origin + "/__owned_art_gate");
        await page.evaluate(async () => {
            const load = (path: string) => import(path);
            (await load("/@react-refresh")).injectIntoGlobalHook(window);
            Object.assign(window, { $RefreshReg$: () => {}, $RefreshSig$: () => (type: unknown) => type });
            await load("/src/setupThreeGlobal.ts");
            await load("/src/engine/gameRes/GameResImporter.ts");
        });
        return page;
    }

    async function run(label: string, via: "folder" | "zip", ra2: Uint8Array, expectedError?: RegExp, splash = false) {
        const page = await openCase();
        const inputs: Files = {
            "RA2.MIX": ra2, "LANGUAGE.MIX": mix(), "MULTI.MIX": mix(), ...loose,
            "UNRELATED.EXE": encode("excluded marker; not a program"),
        };
        const entries = Object.entries(inputs).map(([name, bytes]): [string, number[]] => [name, [...bytes]]);
        const result = await page.evaluate(async ({ label, via, entries, zip }) => {
            const load = (path: string) => import(path);
            const { GameResImporter } = await load("/src/engine/gameRes/GameResImporter.ts");
            const { RealFileSystemDir } = await load("/src/data/vfs/RealFileSystemDir.ts");
            const root = await navigator.storage.getDirectory();
            const target = await root.getDirectoryHandle(label, { create: true });
            let source: File | FileSystemDirectoryHandle;
            if (via === "zip") source = new File([new Uint8Array(zip)], "original.zip");
            else {
                source = await root.getDirectoryHandle(label + "-source", { create: true });
                for (const [name, bytes] of entries) {
                    const writer = await (await source.getFileHandle(name, { create: true })).createWritable();
                    await writer.write(new Uint8Array(bytes)); await writer.close();
                }
            }
            const importer = new GameResImporter({}, { get: (key: string) => key });
            const targetDir = new RealFileSystemDir(target);
            try { await importer.import(source, targetDir, () => {}); }
            catch (e) { return { error: String(e) }; }
            const copied: Record<string, number[]> = {};
            for await (const [name, handle] of target.entries()) {
                if (handle.kind === "file") copied[name] = [...new Uint8Array(await (await handle.getFile()).arrayBuffer())];
            }
            const { VxlFile } = await load("/src/data/VxlFile.ts"), { HvaFile } = await load("/src/data/HvaFile.ts");
            const model = new VxlFile(await targetDir.openFile("fixture.vxl")), pose = new HvaFile(await targetDir.openFile("fixture.hva"));
            return { copied, voxel: [model.voxelCount, model.sections[0]?.name], pose: [pose.sections[0]?.matrices.length, pose.sections[0]?.name] };
        }, { label, via, entries, zip: via === "zip" ? [...zipBytes(inputs)] : [] });
        await page.close();
        if (expectedError) assert.match(result.error ?? "unexpected success", expectedError, label);
        else {
            assert.equal(result.error, undefined, label + ": " + result.error);
            assert.deepEqual(result.voxel, [1, "Body"]); assert.deepEqual(result.pose, [1, "Body"]);
            const copied = result.copied!;
            if (splash) {
                assert.deepEqual(copied["glsl.png"]?.slice(0, 8), [137, 80, 78, 71, 13, 10, 26, 10]);
                delete copied["glsl.png"];
            }
            const expected = Object.fromEntries(entries.filter(([name]) => name !== "UNRELATED.EXE").map(([name, bytes]) => [name.toLowerCase(), bytes]));
            assert.deepEqual(copied, expected, label + ": imported contents");
        }
        console.log("PASS", label);
    }
    await run("folder-no-shp", "folder", withLocal({ "gls.pal": pal }));
    await run("zip-no-pal", "zip", withLocal({ "glsl.shp": shp }));
    if (!process.env.RA2_IMPORT_MEDIA_ONLY) {
        await run("folder-with-splash", "folder", withLocal({ "gls.pal": pal, "glsl.shp": shp }), undefined, true);
        await run("missing-local", "folder", mix(), /local\.mix/i);
        // A header claiming an index row that is missing is not a valid empty MIX.
        const truncated = mix(); new DataView(truncated.buffer).setUint16(4, 1, true);
        await run("truncated-local", "folder", mix({ "local.mix": truncated }), /truncat|invalid|range|out of bounds/i);
        await run("zip-missing-local", "zip", mix(), /local\.mix/i);
        const badOffset = mix({ "other": new Uint8Array([1]) });
        new DataView(badOffset.buffer).setUint32(14, 99, true);
        await run("zip-bad-offset", "zip", mix({ "local.mix": badOffset }), /outside the archive/i);
    }
    assert.ok(wasmResponses > 0, "ZIP did not fetch the real same-origin 7-Zip WASM");
    assert.deepEqual(external, [], "third-party network attempted");
    console.log("PASS real 7z WASM, zero third-party requests");
} finally { await browser.close(); }
