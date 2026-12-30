import { describe, expect, test } from "bun:test";
import { ContentRegistry } from "@/content/ContentRegistry";
import { INSTALLED_CONTENT_METADATA_FILE } from "@/content/ContentIdentity";
import { zipBytes } from "./zipFixture";
import { ModImporter } from "@/gui/screen/mainMenu/modSel/ModImporter";
import { ModManager } from "@/gui/screen/mainMenu/modSel/ModManager";
import { DuplicateModError } from "@/gui/screen/mainMenu/modSel/DuplicateModError";
import { stripCommonArchiveRoot } from "@/content/ArchiveLayout";
import { MemArchive } from "@/data/vfs/MemArchive";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";
import { ResourceLayer } from "@/data/vfs/ResourceLayer";
import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { gamePathKey } from "@/engine/GamePath";
import { PackageProfileError } from "@/content/PackageProfile";
import { BadModArchiveError } from "@/gui/screen/mainMenu/modSel/BadModArchiveError";
import { makeTerrainTile } from "../data/tmpTerrainFixture";

// A directory adapter only; the ZIP, production 7-Zip WASM, manifest parser,
// Mods library, VFS and effective rules reader used below are real.
class Directory {
    readonly kind = "directory";
    readonly files = new Map<string, VirtualFile>();
    readonly directories = new Map<string, Directory>();
    constructor(readonly name = "mods") {}
    async *entries() {
        for (const dir of this.directories.values()) yield [dir.name, dir];
        for (const file of this.files.values()) yield [file.filename, { kind: "file" }];
    }
    async getDirectoryHandle(name: string) {
        if (!this.directories.has(gamePathKey(name))) throw new DOMException("Not found", "NotFoundError");
        return this.getDirectory(name);
    }
    async getFileHandle(name: string) {
        if (!this.files.has(gamePathKey(name))) throw new DOMException("Not found", "NotFoundError");
        return { getFile: async () => this.getRawFile(name) };
    }
    async listEntries() { return [...this.directories.values()].map((d) => d.name); }
    async *getEntries() { yield* await this.listEntries(); }
    async containsEntry(name: string) {
        return this.files.has(gamePathKey(name)) || this.directories.has(gamePathKey(name));
    }
    async getDirectory(name: string) {
        const dir = this.directories.get(gamePathKey(name));
        if (!dir) throw new Error("Directory not found: " + name);
        return dir;
    }
    async getOrCreateDirectory(name: string) {
        const key = gamePathKey(name);
        if (!this.directories.has(key)) this.directories.set(key, new Directory(name));
        return this.directories.get(key)!;
    }
    async deleteDirectory(name: string) { this.directories.delete(gamePathKey(name)); }
    async *getFileHandles() { for (const file of this.files.values()) yield { name: file.filename }; }
    async deleteFile(name: string) { this.files.delete(gamePathKey(name)); }
    async writeFile(file: VirtualFile) { this.files.set(gamePathKey(file.filename), file); }
    async getRawFile(name: string) {
        const file = this.files.get(gamePathKey(name));
        if (!file) throw new Error("File not found: " + name);
        return { text: async () => file.readAsString("utf-8") };
    }
}
const binary = Bun.file(new URL("../../../public/7zz.wasm", import.meta.url)).arrayBuffer();
const strings = { get: (key: string) => key };
const manifest = "[General]\nID=fixture-pack\nName=Fixture Pack\nVersion=1.0\n";
const encode = (s: string) => new TextEncoder().encode(s);

async function makeImporter(confirm: () => Promise<boolean> = async () => {
    throw new Error("Recognized SDK packages must not need generic-mod confirmation");
}) {
    return new ModImporter(strings, { alert: async () => {}, confirm }, {}, await binary);
}
function archive(files: Record<string, string | Uint8Array>) {
    const data = zipBytes(files);
    const file = new File([data as BlobPart], "fixture.zip");
    let disposed = 0;
    return { name: file.name, stream: () => file.stream(), size: file.size, dispose: () => { disposed++; }, get disposed() { return disposed; } };
}

describe("Main Menu → Mods archive import", () => {
    test.each(["", "Example-release/"])("lists a packaged SDK mod and resolves its nested rules (wrapper %j)", async (prefix) => {
        const dir = new Directory();
        const zip = archive({
            [prefix + "MODCD.INI"]: manifest,
            [prefix + "RULESMD.INI"]: "[#include]\n1=Rules/Units.ini\n[FixtureUnit]\nStrength=25\n",
            [prefix + "Rules/Units.ini"]: "[FixtureUnit]\nStrength=150\n",
            [prefix + "Maps/Standard/Example.map"]: "[Basic]\nName=Example\n",
        });
        const imported = await (await makeImporter()).import(zip, dir, false, () => {});
        expect(imported?.id).toBe("fixture-pack");
        expect(zip.disposed).toBe(1);
        const [listed] = await new ModManager({ href: "" }, dir, { loadText: async () => "" }).listLocal();
        expect([listed.id, listed.name, listed.supported, listed.version]).toEqual(["fixture-pack", "Fixture Pack", true, "1.0"]);
        const installed = await dir.getDirectory("fixture-pack");
        expect(installed.files.get("modcd.ini")?.filename).toBe("modcd.ini");
        expect(await installed.containsEntry("Maps/Standard/Example.map")).toBe(true);
        const layer = new MemArchive();
        for (const file of installed.files.values()) layer.addFile(file);
        const base = new MemArchive();
        base.addFile(VirtualFile.fromBytes(encode("[FixtureUnit]\nStrength=10\n"), "rulesmd.ini"));
        const vfs = new VirtualFileSystem(undefined as any, { info() {}, warn() {}, error() {} });
        vfs.addArchive(base, "fixture-base", { layer: ResourceLayer.BaseGame });
        vfs.addArchive(layer, "fixture-mod", { layer: ResourceLayer.LooseOverride });
        const rules = new IniSourceLoader(vfs).loadEffectiveIni("rulesmd.ini");
        expect(rules?.graph.diagnostics).toEqual([]);
        expect(rules?.ini.getSection("FixtureUnit")?.getNumber("Strength")).toBe(150);
    });

    test("cold-start library selects a YR overlay only after its base is present", async () => {
        const root = new Directory("root");
        const dir = await root.getOrCreateDirectory("mods");
        const importer = await makeImporter();
        await importer.import(archive({ "Release/modcd.ini": manifest, "Release/rulesmd.ini": "[General]",
            "Release/INI/BattleClient01.ini": "[Battles]", "Release/Campaigns/First.map": "[Basic]" }),
            dir, false, () => {});
        const saved = Object.getOwnPropertyDescriptor(globalThis, "navigator");
        Object.defineProperty(globalThis, "navigator", { configurable: true, value: { storage: { getDirectory: async () => root } } });
        try {
            const find = async () => (await new ContentRegistry().listLibrary()).find(item => item.id === "mod:fixture-pack");
            expect(await find()).toMatchObject({ name: "Fixture Pack", version: "1.0", profileId: "yr", baseProfile: "yr", extensions: [], status: "needs-base" });
            // Names only: this exercises the library's readiness gate, not retail content loading.
            for (const name of ["ra2.mix", "language.mix", "multi.mix", "ra2md.mix", "langmd.mix", "multimd.mix"]) {
                await root.writeFile(VirtualFile.fromBytes(new Uint8Array(), name));
            }
            expect(await find()).toMatchObject({ profileId: "yr", status: "ready" });
        } finally {
            if (saved) Object.defineProperty(globalThis, "navigator", saved);
            else delete (globalThis as { navigator?: unknown }).navigator;
        }
    });

    test("a wrapped SDK update cannot quietly create a generic mod or replace an existing install", async () => {
        const dir = new Directory();
        const existing = await dir.getOrCreateDirectory("FIXTURE-PACK");
        await existing.writeFile(VirtualFile.fromBytes(encode("kept"), "marker.txt"));
        const importer = await makeImporter();
        const zip = archive({ "release/modcd.ini": manifest, "release/rulesmd.ini": "[General]" });
        await expect(importer.import(zip, dir, false, () => {})).rejects.toBeInstanceOf(DuplicateModError);
        expect(await (await existing.getRawFile("marker.txt")).text()).toBe("kept");
        expect(await dir.listEntries()).toEqual(["FIXTURE-PACK"]);
        expect(zip.disposed).toBe(1);
    });

    test("a wrapped manifest-less mod retains its opt-in behavior and does not overwrite a case variant", async () => {
        const dir = new Directory();
        await dir.getOrCreateDirectory("IMPORTED-MOD");
        const source = () => archive({ "release/rules.ini": "[General]\n", "release/Ini/Catalog.ini": "[List]\n" });
        const declined = source();
        expect(await (await makeImporter(async () => false)).import(declined, dir, false, () => {})).toBeUndefined();
        expect(declined.disposed).toBe(1);
        const imported = await (await makeImporter(async () => true)).import(source(), dir, false, () => {});
        expect(imported?.id).toBe("imported-mod-1");
        const installed = await dir.getDirectory("imported-mod-1");
        expect([...installed.files.keys()].sort()).toEqual([INSTALLED_CONTENT_METADATA_FILE, "ini/catalog.ini", "rules.ini"]);
        expect(await dir.containsEntry("IMPORTED-MOD")).toBe(true);
    });

    test("a wrapped visual-only terrain ZIP requires opt-in and preserves authored bytes without replacing a case variant", async () => {
        const root = new Directory("root");
        const dir = await root.getOrCreateDirectory("mods");
        const existing = await dir.getOrCreateDirectory("IMPORTED-MOD");
        await existing.writeFile(VirtualFile.fromBytes(encode("keep old"), "marker.txt"));
        const terrain = makeTerrainTile(true, 20);
        const source = () => archive({ "Release/Probe01.UbN": terrain });
        let confirmations = 0;
        const declined = source();
        expect(await (await makeImporter(async () => { confirmations++; return false; })).import(declined, dir, false, () => {})).toBeUndefined();
        expect(declined.disposed).toBe(1);
        expect(await dir.listEntries()).toEqual(["IMPORTED-MOD"]);
        const accepted = source();
        const imported = await (await makeImporter(async () => { confirmations++; return true; })).import(accepted, dir, false, () => {});
        expect(confirmations).toBe(2);
        expect(accepted.disposed).toBe(1);
        expect(imported).toMatchObject({ id: "imported-mod-1", runtimeProfile: "ra2", baseProfile: "ra2", extensions: [] });
        expect(await dir.getDirectory("IMPORTED-MOD")).toBe(existing);
        expect(await (await existing.getRawFile("marker.txt")).text()).toBe("keep old");
        const installed = await dir.getDirectory("imported-mod-1");
        expect([...installed.files.keys()].sort()).toEqual([INSTALLED_CONTENT_METADATA_FILE, "probe01.ubn"]);
        const art = installed.files.get("probe01.ubn")!;
        expect(art.filename).toBe("Probe01.UbN");
        expect(art.getBytes()).toEqual(terrain);
        const metadata = JSON.parse(await (await installed.getRawFile(INSTALLED_CONTENT_METADATA_FILE)).text());
        expect(metadata).toMatchObject({ id: "imported-mod-1", runtimeProfile: "ra2", baseProfile: "ra2", extensions: [] });
        const saved = Object.getOwnPropertyDescriptor(globalThis, "navigator");
        Object.defineProperty(globalThis, "navigator", { configurable: true, value: { storage: { getDirectory: async () => root } } });
        try {
            const listed = (await new ContentRegistry().listLibrary()).find(item => item.id === "mod:imported-mod-1");
            expect(listed).toMatchObject({ profileId: "ra2", baseProfile: "ra2", status: "needs-base" });
        } finally {
            if (saved) Object.defineProperty(globalThis, "navigator", saved);
            else delete (globalThis as { navigator?: unknown }).navigator;
        }
    });

    test("a manifest-less backup or unrelated file does not admit a mod or ask for confirmation", async () => {
        const dir = new Directory();
        const existing = await dir.getOrCreateDirectory("IMPORTED-MOD");
        await existing.writeFile(VirtualFile.fromBytes(encode("keep old"), "marker.txt"));
        for (const filename of ["Release/Probe01.UbN.bak", "Release/Notes.txt"]) {
            const zip = archive({ [filename]: makeTerrainTile() });
            await expect((await makeImporter()).import(zip, dir, true, () => {})).rejects.toBeInstanceOf(BadModArchiveError);
            expect(zip.disposed).toBe(1);
            expect(await dir.listEntries()).toEqual(["IMPORTED-MOD"]);
            expect(await dir.getDirectory("IMPORTED-MOD")).toBe(existing);
            expect(await (await existing.getRawFile("marker.txt")).text()).toBe("keep old");
        }
    });

    test("the two importers share conservative layout rules for authored and mixed roots", () => {
        for (const path of ["MapsMO/Standard/Arena.map", "INI/BattleClient.ini", "MissionsMD/Story.map", "Resources/theme.ini", "Rules/Extra.ini"]) {
            expect(stripCommonArchiveRoot([path])).toEqual([path]);
        }
        const mixed = ["A/rules.ini", "B/modcd.ini"];
        expect(stripCommonArchiveRoot(mixed)).toEqual(mixed);
        expect(stripCommonArchiveRoot(["release/rules.ini"], ["release", "other"])).toEqual(["release/rules.ini"]);
        expect(stripCommonArchiveRoot(["release/INI/BattleClient.ini"])).toEqual(["INI/BattleClient.ini"]);
    });
});

test("SDK profile declarations override filename-only detection without enabling native extensions", async () => {
    const dir = new Directory();
    const importer = await makeImporter();
    const imported = await importer.import(archive({
        "Wrapper/modcd.ini": manifest + "BaseProfile=YR\nRuntimeProfile=YR\nExtensions=Ares, Phobos, Custom-Behavior\n",
        "Wrapper/Other.ini": "[Fixture]",
    }), dir, false, () => {});
    expect(imported).toMatchObject({runtimeProfile:"yr",baseProfile:"yr",extensions:["ares","phobos","custom-behavior"]});
    const installation = await dir.getDirectory("fixture-pack");
    const stored = JSON.parse(await (await installation.getRawFile(INSTALLED_CONTENT_METADATA_FILE)).text());
    expect(stored).toMatchObject({runtimeProfile:"yr",baseProfile:"yr",extensions:["ares","phobos","custom-behavior"]});
    // Validate before overwriting a working package, even when overwrite is explicit.
    await expect(importer.import(archive({
        "Wrapper/modcd.ini": manifest + "BaseProfile=RA2\nRuntimeProfile=Unknown-Engine\n",
        "Wrapper/Other.ini": "[BadReplacement]",
    }), dir, true, () => {})).rejects.toBeInstanceOf(PackageProfileError);
    expect(await (await (await dir.getDirectory("fixture-pack")).getRawFile("Other.ini")).text()).toBe("[Fixture]");
});


// The real archive importer must honor known low storage before it touches
// an existing installation. A fresh browser profile legitimately reports 0.
describe("Mods archive storage preflight", () => {
    const fixture = { "modcd.ini": manifest, "rulesmd.ini": "[General]" };
    const reserve = 1024 * 1024;
    const extractedBytes = Object.values(fixture).reduce((sum, text) => sum + encode(text).byteLength, 0);
    const required = extractedBytes + reserve;
    const cases = [
        { name: "zero usage, insufficient quota", estimate: { quota: required - 1, usage: 0 }, refused: true },
        { name: "zero quota and zero usage", estimate: { quota: 0, usage: 0 }, refused: true },
        { name: "positive usage, insufficient available space", estimate: { quota: required, usage: 1 }, refused: true },
        { name: "exact reserve boundary", estimate: { quota: required, usage: 0 }, refused: false },
        { name: "known sufficient available space", estimate: { quota: required + 2, usage: 1 }, refused: false },
        { name: "unknown usage", estimate: { quota: 1 }, refused: false },
        { name: "unknown quota", estimate: { usage: 1 }, refused: false },
        { name: "invalid negative quota", estimate: { quota: -1, usage: 1 }, refused: false },
        { name: "invalid nonfinite quota", estimate: { quota: -Infinity, usage: 1 }, refused: false },
    ];
    for (const { name, estimate, refused } of cases) {
        test(name, async () => {
            const dir = new Directory();
            const old = await dir.getOrCreateDirectory("fixture-pack");
            await old.writeFile(VirtualFile.fromBytes(encode("keep me"), "marker.txt"));
            const alerts: Array<[string, string]> = [];
            let estimates = 0;
            const importer = new ModImporter(strings, {
                alert: async (message, button) => { alerts.push([message, button]); },
                confirm: async () => { throw new Error("SDK package must not need generic confirmation"); },
            }, { estimate: async () => { estimates++; return estimate; } }, await binary);
            const zip = archive(fixture);
            const imported = await importer.import(zip, dir, true, () => {});
            expect(estimates).toBe(1);
            expect(zip.disposed).toBe(1);
            expect(await dir.listEntries()).toEqual(["fixture-pack"]);
            if (refused) {
                expect(imported).toBeUndefined();
                expect(alerts).toEqual([["GUI:InstallModStorageFull", "GUI:OK"]]);
                expect(await dir.getDirectory("fixture-pack")).toBe(old);
                expect([...old.files.keys()]).toEqual(["marker.txt"]);
                expect(await (await old.getRawFile("marker.txt")).text()).toBe("keep me");
            } else {
                expect(imported?.id).toBe("fixture-pack");
                expect(alerts).toEqual([]);
                const installed = await dir.getDirectory("fixture-pack");
                expect(installed).not.toBe(old);
                expect(await installed.containsEntry("rulesmd.ini")).toBe(true);
                expect(await installed.containsEntry("marker.txt")).toBe(false);
            }
        });
    }
});


test("known insufficient storage remains a refusal if the quota alert rejects", async () => {
    const dir = new Directory();
    const old = await dir.getOrCreateDirectory("fixture-pack");
    await old.writeFile(VirtualFile.fromBytes(encode("keep exact old install"), "marker.txt"));
    const alerts: string[] = [];
    const importer = new ModImporter(strings, {
        alert: async (message) => { alerts.push(message); throw new Error("fixture alert rejected"); },
        confirm: async () => { throw new Error("SDK package must not need generic confirmation"); },
    }, { estimate: async () => ({ quota: 1, usage: 0 }) }, await binary);
    const zip = archive({ "modcd.ini": manifest, "rulesmd.ini": "[General]" });
    await expect(importer.import(zip, dir, true, () => {})).rejects.toThrow("fixture alert rejected");
    expect(alerts).toEqual(["GUI:InstallModStorageFull"]);
    expect(zip.disposed).toBe(1);
    expect(await dir.listEntries()).toEqual(["fixture-pack"]);
    expect(await dir.getDirectory("fixture-pack")).toBe(old);
    expect([...old.files.keys()]).toEqual(["marker.txt"]);
    expect(await (await old.getRawFile("marker.txt")).text()).toBe("keep exact old install");
});
