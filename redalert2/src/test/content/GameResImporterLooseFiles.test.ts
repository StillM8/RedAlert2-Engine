import { describe, expect, test } from "bun:test";
import { GameResImporter, copyRootLooseGameFiles, copyProfileLooseMapFiles, copyProfileLooseResourceFiles } from "@/engine/gameRes/GameResImporter";
import { RealFileSystemDir } from "@/data/vfs/RealFileSystemDir";
import { RealFileSystem } from "@/data/vfs/RealFileSystem";
import { VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";
import { MixEntry } from "@/data/MixEntry";
import { Config } from "@/Config";
import { Strings } from "@/data/Strings";
import { Engine } from "@/engine/Engine";
import { GAME_PROFILES, type GameProfileId } from "@/engine/GameProfile";

type TestEntry = TestDirectory | TestFile;

class TestFile {
    readonly kind = "file";
    readonly name: string;
    bytes: Uint8Array;
    failWrite = false;

    constructor(name: string, contents: string | Uint8Array) {
        this.name = name;
        this.bytes = typeof contents === "string" ? new TextEncoder().encode(contents) : contents;
    }

    async getFile(): Promise<File> {
        return new File([this.bytes], this.name);
    }

    async createWritable() {
        let pending = new Uint8Array();
        return {
            write: async (data: string | Uint8Array) => {
                if (this.failWrite) throw new Error(`Authored write failure for ${this.name}`);
                pending = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
            },
            close: async () => { this.bytes = pending; },
            abort: async () => { pending = new Uint8Array(); },
        };
    }
}

class TestDirectory {
    readonly kind = "directory";
    readonly name: string;
    readonly children = new Map<string, TestEntry>();
    readonly failWriteNames = new Set<string>();

    constructor(name: string) {
        this.name = name;
    }

    addDirectory(name: string): TestDirectory {
        const child = new TestDirectory(name);
        this.children.set(name, child);
        return child;
    }

    addFile(name: string, contents: string | Uint8Array): TestFile {
        const child = new TestFile(name, contents);
        child.failWrite = this.failWriteNames.has(name);
        this.children.set(name, child);
        return child;
    }

    async *values() { yield* this.children.values(); }

    async *entries(): AsyncIterableIterator<[string, FileSystemHandle]> {
        for (const [name, child] of this.children) {
            yield [name, child as unknown as FileSystemHandle];
        }
    }

    async getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<TestDirectory> {
        const found = this.children.get(name);
        if (found instanceof TestDirectory) return found;
        if (found || !options?.create) throw Object.assign(new Error(`Missing directory: ${name}`), { name: "NotFoundError" });
        return this.addDirectory(name);
    }

    async getFileHandle(name: string, options?: { create?: boolean }): Promise<TestFile> {
        const found = this.children.get(name);
        if (found instanceof TestFile) return found;
        if (found || !options?.create) throw Object.assign(new Error(`Missing file: ${name}`), { name: "NotFoundError" });
        return this.addFile(name, "");
    }

    async removeEntry(name: string): Promise<void> {
        this.children.delete(name);
    }
}

async function readText(root: RealFileSystemDir, path: string): Promise<string> {
    return (await root.openFile(path)).readAsString();
}

describe("Game resource import profile loose files", () => {
    test("original-install folder copies independent root artwork and ignores incidental entries", async () => {
        const src = new TestDirectory("source"), dst = new TestDirectory("target");
        for (const [name, data] of Object.entries({
            "mcv.vxl": "later duplicate", "MCV.VXL": "preferred", "Bus.HVA": "body transforms",
            "hud.SHP": "sprite", "unit.PAL": "colors", "brief.PCX": "image", "pop.wav": "sound",
            "ordinary.dll": "not art", "side.vxl.bak": "not art",
        })) src.addFile(name, data);
        src.addDirectory("not-a-file.shp").addFile("inner.vxl", "not at root");
        src.addDirectory("other").addFile("other.hva", "not at root");
        const source = new RealFileSystemDir(src as unknown as FileSystemDirectoryHandle, true);
        const target = new RealFileSystemDir(dst as unknown as FileSystemDirectoryHandle);
        const files = await copyRootLooseGameFiles(source, target);
        expect(files.sort()).toEqual(["brief.pcx", "bus.hva", "hud.shp", "mcv.vxl", "pop.wav", "unit.pal"]);
        expect(await readText(target, "mcv.vxl")).toBe("preferred");
        expect(await readText(target, "bus.hva")).toBe("body transforms");
    });

    test("copies known MO catalogs with case-insensitive paths and skips absent optional files", async () => {
        const source = new TestDirectory("source");
        const ini = source.addDirectory("ini");
        ini.addFile("mentalomegamaps.ini", "[Maps]\n1=MO_Map");
        const target = new TestDirectory("target");
        const progress: string[] = [];

        const copied = await copyProfileLooseResourceFiles(
            "mental-omega",
            new RealFileSystemDir(source as unknown as FileSystemDirectoryHandle, true),
            new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle),
            (text) => { if (text) progress.push(text); },
        );

        expect(copied).toEqual(["ini/mentalomegamaps.ini"]);
        expect(await readText(new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle), copied[0]!))
            .toBe("[Maps]\n1=MO_Map");
        expect(progress).toEqual(["Importing INI/MentalOmegaMaps.ini..."]);
    });

    test("does not copy MO-only support files for vanilla profiles", async () => {
        const source = new TestDirectory("source");
        const ini = source.addDirectory("INI");
        ini.addFile("MentalOmegaMaps.ini", "[Maps]");
        const target = new TestDirectory("target");

        await expect(copyProfileLooseResourceFiles(
            "yr",
            new RealFileSystemDir(source as unknown as FileSystemDirectoryHandle, true),
            new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle),
        )).resolves.toEqual([]);
        expect(target.children.size).toBe(0);
    });

    test("copies loose MO scenarios into normalized paths but skips preview images", async () => {
        const source = new TestDirectory("source");
        const maps = source.addDirectory("MapsMO");
        const standard = maps.addDirectory("Standard");
        standard.addFile("ActionReaction.MAP", "scenario bytes");
        standard.addFile("ActionReaction.PNG", "preview bytes");
        const target = new TestDirectory("target");
        const progress: string[] = [];

        const copied = await copyProfileLooseMapFiles(
            "mental-omega",
            new RealFileSystemDir(source as unknown as FileSystemDirectoryHandle, true),
            new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle),
            (text) => { if (text) progress.push(text); },
        );

        expect(copied).toEqual(["mapsmo/standard/actionreaction.map"]);
        expect(await readText(new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle), copied[0]!))
            .toBe("scenario bytes");
        expect(progress).toEqual(["Importing mapsmo/standard/actionreaction.map..."]);
        expect(await new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle).containsEntry("mapsmo/standard/actionreaction.png"))
            .toBe(false);
    });

    test("does not copy profile-specific maps for vanilla game installs", async () => {
        const source = new TestDirectory("source");
        source.addDirectory("MapsMO").addDirectory("Standard").addFile("ActionReaction.map", "scenario bytes");
        const target = new TestDirectory("target");

        await expect(copyProfileLooseMapFiles(
            "yr",
            new RealFileSystemDir(source as unknown as FileSystemDirectoryHandle, true),
            new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle),
        )).resolves.toEqual([]);
        expect(target.children.size).toBe(0);
    });
});

// Authored structural MIX containers only; no media member is generated or
// imported. Empty language/local tables deliberately omit retail splash/video.
function authoredMix(entries: Array<[string, Uint8Array]> = []): Uint8Array {
    const header = 6 + 12 * entries.length;
    const bytes = new Uint8Array(header + entries.reduce((n, [, value]) => n + value.length, 0));
    const view = new DataView(bytes.buffer);
    view.setUint16(0, entries.length, true);
    view.setUint32(2, bytes.length - header, true);
    if (!entries.length) bytes[3] = 1; // select TD-style empty header
    let pos = 0;
    for (const [i, [name, data]] of entries.entries()) {
        view.setUint32(6 + i * 12, MixEntry.hashFilename(name), true);
        view.setUint32(10 + i * 12, pos, true);
        view.setUint32(14 + i * 12, data.length, true);
        bytes.set(data, header + pos);
        pos += data.length;
    }
    return bytes;
}

function installation(profile: GameProfileId = "mental-omega"): TestDirectory {
    const source = new TestDirectory("source");
    for (const name of profile === "ra2" ? GAME_PROFILES.ra2.requiredFiles : GAME_PROFILES.yr.requiredFiles) {
        source.addFile(name, name === "ra2.mix" ? authoredMix([["local.mix", authoredMix()]]) : authoredMix());
    }
    return source;
}

function importDirectory(source: TestDirectory, target: TestDirectory, profile: GameProfileId, progress: string[] = []) {
    const importer = new GameResImporter(new Config(), new Strings(), undefined, profile);
    return importer.import(source as unknown as FileSystemDirectoryHandle,
        new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle),
        text => { if (text) progress.push(text); });
}

describe("legacy folder importer declared root rule/art inputs", () => {
    test("actual folder import copies only detected profile's declared root aliases; actual VFS reads exact bytes", async () => {
        const source = installation(), target = new TestDirectory("target");
        const rules = "[General]\r\nAuthorControl=4\r\n";
        const art = "[AUTHORED]\nImage=PLACEHOLDER\n";
        source.addFile("RULESMO.INI", rules);
        source.addFile("ArtMO.Ini", art);
        source.addFile("aimo.ini", "[AI]\nNotIncluded=1");
        source.addFile("rules.ini", "[Other]\nNotIncluded=1");
        source.addFile("rulesmd.ini", "[Other]\nNotIncluded=1");
        source.addFile("arbitrary.ini", "[Other]\nNotIncluded=1");
        source.addDirectory("Nested").addFile("rulesmo.ini", "[Other]\nNotIncluded=1");
        source.addDirectory("rulesmo.ini").addFile("arbitrary.ini", "[Other]");
        const progress: string[] = [];
        const beforeEngine = Engine.getActiveEngine(), beforeProfile = Engine.getActiveProfile();
        // Automatic fallback stock profile can import a combined installation;
        // importer never changes the caller's active selection.
        await importDirectory(source, target, "ra2", progress);
        expect(Engine.getActiveEngine()).toBe(beforeEngine);
        expect(Engine.getActiveProfile()).toBe(beforeProfile);
        expect(progress.filter(text => /^Importing (?:art|rules)mo\.ini/.test(text))).toEqual([
            "Importing artmo.ini...", "Importing rulesmo.ini...",
        ]);
        expect(target.children.has("aimo.ini")).toBe(false);
        expect(target.children.has("rules.ini")).toBe(false);
        expect(target.children.has("rulesmd.ini")).toBe(false);
        expect(target.children.has("arbitrary.ini")).toBe(false);
        expect(target.children.has("Nested")).toBe(false);
        const rfs = new RealFileSystem();
        rfs.addRootDirectoryHandle(target as unknown as FileSystemDirectoryHandle);
        const vfs = new VirtualFileSystem(rfs, { info() {}, warn() {}, error() {} });
        await vfs.loadStandaloneFiles();
        const profile = GAME_PROFILES["mental-omega"];
        expect(vfs.openFile(profile.resolveCanonicalFile("rules.ini")).readAsString()).toBe(rules);
        expect(vfs.openFile(profile.resolveCanonicalFile("art.ini")).readAsString()).toBe(art);
        expect(vfs.fileExists("aimo.ini")).toBe(false);
        expect(source.children.has("RULESMO.INI")).toBe(true);
    });

    test("vanilla folder and nested or directory-shaped aliases never become implicit root overrides", async () => {
        const source = installation("ra2"), target = new TestDirectory("target");
        source.addFile("rules.ini", "[Other]\nDoNotImport=1");
        source.addFile("art.ini", "[Other]\nDoNotImport=1");
        source.addDirectory("rulesmo.ini").addFile("inner.ini", "[Other]");
        source.addDirectory("Unrelated").addFile("artmo.ini", "[Other]");
        await importDirectory(source, target, "ra2");
        expect([...target.children.keys()].filter(name => name.endsWith(".ini"))).toEqual([]);
    });

    test("preselected profile imports actual optional root override alone, without copying unrelated INIs", async () => {
        const source = installation("yr"), target = new TestDirectory("target");
        source.addFile("ArtMO.INI", "[AUTHORED]\nValue=1");
        source.addFile("config.ini", "[Other]");
        await importDirectory(source, target, "mental-omega");
        expect(await readText(new RealFileSystemDir(target as unknown as FileSystemDirectoryHandle), "artmo.ini")).toBe("[AUTHORED]\nValue=1");
        expect(target.children.has("rulesmo.ini")).toBe(false);
        expect(target.children.has("config.ini")).toBe(false);
    });

    test("source case collisions and conflicting target file/directory reject before legacy writes", async () => {
        for (const mode of ["duplicate", "different", "directory"]) {
            const source = installation(), target = new TestDirectory("target");
            source.addFile("rulesmo.ini", "[General]\nValue=1");
            source.addFile("artmo.ini", "[Other]\nValue=2");
            if (mode === "duplicate") source.addFile("RULESMO.INI", "[General]\nValue=9");
            const previous = target.addFile("ra2.mix", "existing untouched bytes");
            if (mode === "different") target.addFile("RULESMO.INI", "existing rules");
            if (mode === "directory") target.addDirectory("RULESMO.INI");
            await expect(importDirectory(source, target, "ra2")).rejects.toThrow(
                mode === "duplicate" ? /Ambiguous root profile INI/ : /Existing root profile INI conflicts/);
            expect(target.children.get("ra2.mix")).toBe(previous);
            expect(await (await previous.getFile()).text()).toBe("existing untouched bytes");
            expect(target.children.has("artmo.ini")).toBe(false);
            if (mode === "different") expect(await (await (target.children.get("RULESMO.INI") as TestFile).getFile()).text()).toBe("existing rules");
            if (mode === "directory") expect(target.children.get("RULESMO.INI")?.kind).toBe("directory");
        }
    });

    test("identical destination input is retained without rewriting even if case differs", async () => {
        const source = installation(), target = new TestDirectory("target");
        source.addFile("rulesmo.ini", "[General]\nValue=1");
        source.addFile("artmo.ini", "[Other]\nValue=2");
        const existing = target.addFile("RULESMO.INI", "[General]\nValue=1");
        existing.failWrite = true;
        await importDirectory(source, target, "ra2");
        expect(target.children.get("RULESMO.INI")).toBe(existing);
        expect(target.children.has("rulesmo.ini")).toBe(false);
        expect(target.children.has("artmo.ini")).toBe(true);
    });

    test("new alias batch removes only attempted writes after failure and preserves existing inputs", async () => {
        for (const keepArt of [false, true]) {
            const source = installation(), target = new TestDirectory("target");
            source.addFile("artmo.ini", "[Other]\nValue=2");
            source.addFile("rulesmo.ini", "[General]\nValue=1");
            const retained = keepArt ? target.addFile("ARTMO.INI", "[Other]\nValue=2") : undefined;
            target.failWriteNames.add("rulesmo.ini");
            await expect(importDirectory(source, target, "ra2")).rejects.toThrow(/Authored write failure/);
            expect(target.children.has("rulesmo.ini")).toBe(false);
            expect(target.children.has("artmo.ini")).toBe(false);
            expect(target.children.get("ARTMO.INI")).toBe(retained);
            // The older legacy archive-copy workflow is not transactional;
            // no broader rollback or VFS admission success is claimed.
            expect(target.children.has("ra2.mix")).toBe(true);
        }
    });
});
