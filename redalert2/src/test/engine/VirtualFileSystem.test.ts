import { describe, expect, test } from "bun:test";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { MemArchive } from "@/data/vfs/MemArchive";
import { isCampaignOnlyMixFilename, VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";
import { ResourceLayer } from "@/data/vfs/ResourceLayer";
import { FileNotFoundError } from "@/data/vfs/FileNotFoundError";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { EngineType } from "@/engine/EngineType";
import { LazyResourceCollection } from "@/engine/LazyResourceCollection";
import { DataStream } from "@/data/DataStream";
import { MixEntry } from "@/data/MixEntry";
import { MixFile } from "@/data/MixFile";

function archiveWith(filename: string, contents: string): MemArchive {
    const archive = new MemArchive();
    archive.addFile(VirtualFile.fromBytes(new TextEncoder().encode(contents), filename));
    return archive;
}

function createVfs(): VirtualFileSystem {
    return new VirtualFileSystem(undefined as any, {
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
    });
}

function createMixBytes(entries: Array<[string, Uint8Array]>): Uint8Array {
    const headerSize = 6 + entries.length * MixEntry.size;
    const totalSize = headerSize + entries.reduce((size, [, bytes]) => size + bytes.length, 0);
    const buffer = new ArrayBuffer(totalSize);
    const view = new DataView(buffer);
    view.setUint16(0, entries.length, true);
    view.setUint32(2, 0, true);
    let offset = 0;
    for (let index = 0; index < entries.length; index++) {
        const [filename, bytes] = entries[index];
        const entryOffset = 6 + index * MixEntry.size;
        view.setUint32(entryOffset, MixEntry.hashFilename(filename), true);
        view.setUint32(entryOffset + 4, offset, true);
        view.setUint32(entryOffset + 8, bytes.length, true);
        new Uint8Array(buffer, headerSize + offset, bytes.length).set(bytes);
        offset += bytes.length;
    }
    return new Uint8Array(buffer);
}

function createMix(entries: Array<[string, Uint8Array]>): MixFile {
    return new MixFile(new DataStream(createMixBytes(entries)));
}

function createEmptyMixBytes(): Uint8Array {
    const bytes = createMixBytes([]);
    // MixFile distinguishes the TD header from a Westwood flags word using
    // the first four bytes. Keep an empty fixture on the TD path.
    bytes[3] = 1;
    return bytes;
}

function createIdxBytes(filename: string): Uint8Array {
    const bytes = new Uint8Array(36 + 16);
    const view = new DataView(bytes.buffer);
    bytes.set(new TextEncoder().encode("GABA"), 0);
    view.setInt32(4, 2, true);
    view.setInt32(8, 1, true);
    bytes.set(new TextEncoder().encode(filename), 12);
    view.setUint32(28, 0, true);
    view.setUint32(32, 4, true);
    view.setUint32(36, 22050, true);
    view.setUint32(40, 0x02, true);
    view.setUint32(44, 0, true);
    return bytes;
}

describe("VirtualFileSystem resource precedence", () => {
    test("higher explicit layers win regardless of insertion order", () => {
        const vfs = createVfs();
        vfs.addArchive(archiveWith("rulesmd.ini", "base"), "ra2md.mix", {
            layer: ResourceLayer.Expansion,
            source: "game",
        });
        vfs.addArchive(archiveWith("rulesmd.ini", "mod"), "expandmo95.mix", {
            layer: ResourceLayer.ModPatch,
            source: "mod",
            profile: "mental-omega",
        });
        vfs.addArchive(archiveWith("rulesmd.ini", "loose"), "mem.archive", {
            layer: ResourceLayer.LooseOverride,
            source: "mod",
            profile: "mental-omega",
        });

        expect(vfs.openFile("RULESMD.INI").readAsString()).toBe("loose");
        const resolution = vfs.explain("rulesmd.ini");
        expect(resolution.found).toBe(true);
        expect(resolution.winner?.archive).toBe("mem.archive");
        expect(resolution.winner?.layer).toBe(ResourceLayer.LooseOverride);
        expect(resolution.shadowed.map((candidate) => candidate.archive)).toEqual([
            "expandmo95.mix",
            "ra2md.mix",
        ]);
    });

    test("keeps legacy insertion order for unannotated test/CDN archives", () => {
        const vfs = createVfs();
        vfs.addArchive(archiveWith("foo.ini", "first"), "first.archive");
        vfs.addArchive(archiveWith("foo.ini", "second"), "second.archive");

        expect(vfs.openFile("foo.ini").readAsString()).toBe("first");
        expect(vfs.debugListFileOwners("foo.ini")).toEqual([
            "first.archive",
            "second.archive",
        ]);
    });

    test("uses canonical archive identity and retains resource provenance", () => {
        const vfs = createVfs();
        vfs.addArchive(archiveWith("rulesmo.ini", "mod"), "Imported/MIX/EXPANDMO95.MIX", {
            layer: ResourceLayer.ModPatch,
            source: "mod",
            profile: "mental-omega",
            provenance: ["Imported/MIX/expandmo95.mix", "ra2md.mix"],
        });

        expect(vfs.hasArchive("imported\\mix\\expandmo95.mix")).toBe(true);
        const resolution = vfs.explain("RULESMO.INI");
        expect(resolution.winner?.provenance).toEqual([
            "Imported/MIX/expandmo95.mix",
            "ra2md.mix",
            "Imported/MIX/EXPANDMO95.MIX",
        ]);
    });

    test("keeps absolute engine resource origins as opaque provenance", () => {
        const vfs = createVfs();
        vfs.addArchive(archiveWith("menulogo.png", "logo"), "engine-resources", {
            layer: ResourceLayer.ExtensionRuntime,
            source: "engine",
            provenance: ["/res/menulogo.png"],
        });

        expect(vfs.openFile("menulogo.png").readAsString()).toBe("logo");
        expect(vfs.explain("menulogo.png").winner?.provenance).toEqual([
            "/res/menulogo.png",
            "engine-resources",
        ]);
    });

    test("falls back to a deterministic imported-storage leaf path", async () => {
        const files = new Map([
            ["a/expandmo95.mix", VirtualFile.fromBytes(new TextEncoder().encode("chosen"), "expandmo95.mix")],
            ["z/expandmo95.mix", VirtualFile.fromBytes(new TextEncoder().encode("other"), "expandmo95.mix")],
        ]);
        const rfs = {
            async *getEntriesRecursive() {
                yield "z/expandmo95.mix";
                yield "a/expandmo95.mix";
            },
            async openFile(filename: string) {
                const file = files.get(filename);
                if (!file) throw new FileNotFoundError(filename);
                return file;
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        const file = await vfs.openFileWithRfs("EXPANDMO95.MIX");
        expect(file?.readAsString()).toBe("chosen");
    });

    test("aliases standalone imported files to game-relative names", async () => {
        const files = new Map([
            ["Install/MIX/rulesmo.ini", VirtualFile.fromBytes(new TextEncoder().encode("[Rules]"), "rulesmo.ini")],
            ["Install/MIX/rules/units.ini", VirtualFile.fromBytes(new TextEncoder().encode("[Unit]"), "units.ini")],
            ["Install/MIX/sidebar.pal", VirtualFile.fromBytes(new Uint8Array([1, 2, 3]), "sidebar.pal")],
            ["Install/MIX/radar.shp", VirtualFile.fromBytes(new Uint8Array([4, 5, 6]), "radar.shp")],
        ]);
        const rfs = {
            async *getEntriesRecursive() {
                yield "Install/MIX/rulesmo.ini";
                yield "Install/MIX/rules/units.ini";
                yield "Install/MIX/sidebar.pal";
                yield "Install/MIX/radar.shp";
            },
            async openFile(filename: string) {
                const file = files.get(filename);
                if (!file) throw new FileNotFoundError(filename);
                return file;
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        await vfs.loadStandaloneFiles();

        expect(vfs.openFile("RULESMO.INI").readAsString()).toBe("[Rules]");
        expect(vfs.openFile("rules/UNITS.INI").readAsString()).toBe("[Unit]");
        expect(vfs.openFile("SIDEBAR.PAL").getBytes()).toEqual(new Uint8Array([1, 2, 3]));
        expect(vfs.openFile("radar.shp").getBytes()).toEqual(new Uint8Array([4, 5, 6]));
    });

    test("mounts loose models and animations independently ahead of packed counterparts", async () => {
        const files = new Map([["Split/Folder/MCV.VXL", "loose body"], ["Tank.HVA", "loose transforms"],
            ["Vehicle.vxl.bak", "not a resource"], ["run.dll", "not a resource"]]);
        const fs = {
            async *getEntriesRecursive() { yield* files.keys(); },
            async openFile(name: string) { return VirtualFile.fromBytes(new TextEncoder().encode(files.get(name)), name); },
        };
        const vfs = new VirtualFileSystem(fs as any, { info() {}, warn() {}, error() {} });
        const packed = archiveWith("mcv.vxl", "packed body");
        for (const [key, val] of [["mcv.hva", "packed transforms"], ["tank.hva", "old transforms"]]) {
            packed.addFile(VirtualFile.fromBytes(new TextEncoder().encode(val), key));
        }
        vfs.addArchive(packed, "base.mix", { layer: ResourceLayer.BaseGame });
        await vfs.loadStandaloneFiles();
        expect(vfs.openFile("mcv.vxl").readAsString()).toBe("loose body");
        expect(vfs.openFile("folder/mcv.vxl").readAsString()).toBe("loose body");
        expect(vfs.openFile("mcv.hva").readAsString()).toBe("packed transforms");
        expect(vfs.openFile("tank.hva").readAsString()).toBe("loose transforms");
        expect(vfs.explain("mcv.vxl").shadowed.map(r => r.archive)).toContain("base.mix");
        expect(vfs.explain("vehicle.vxl.bak").found).toBe(false);
        expect(vfs.explain("run.dll").found).toBe(false);
    });

    test("resolves standalone collisions by mounted layer and coherent duplicate-copy generation", async () => {
        const files = new Map([
            ["INI/Map Code/Free For All.ini", VirtualFile.fromBytes(new TextEncoder().encode("base"), "Free For All.ini")],
            ["INI/Map Code/Free for All.ini", VirtualFile.fromBytes(new TextEncoder().encode("old mod"), "Free for All.ini")],
            ["INI (1)/Map Code/Free for All.ini", VirtualFile.fromBytes(new TextEncoder().encode("new mod"), "Free for All.ini")],
            ["INI (1)/Map Code/New Mode.ini", VirtualFile.fromBytes(new TextEncoder().encode("new only"), "New Mode.ini")],
        ]);
        const rfs = {
            async *getEntriesRecursiveWithDirectoryIndex() {
                yield { entryName: "INI/Map Code/Free For All.ini", directoryIndex: 0 };
                yield { entryName: "INI/Map Code/Free for All.ini", directoryIndex: 1 };
                yield { entryName: "INI (1)/Map Code/Free for All.ini", directoryIndex: 1 };
                yield { entryName: "INI (1)/Map Code/New Mode.ini", directoryIndex: 1 };
            },
            async openFile(filename: string) {
                const file = files.get(filename);
                if (!file) throw new FileNotFoundError(filename);
                return file;
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        await expect(vfs.loadStandaloneFiles()).resolves.toBeUndefined();

        expect(vfs.openFile("Map Code/Free For All.ini").readAsString()).toBe("new mod");
        expect(vfs.openFile("INI/Map Code/New Mode.ini").readAsString()).toBe("new only");
        expect(await vfs.listRfsFiles()).toEqual([
            "INI (1)/Map Code/New Mode.ini",
            "INI (1)/Map Code/Free for All.ini",
        ]);
        expect(await vfs.listRfsFileEntries()).toEqual([
            {
                path: "INI (1)/Map Code/New Mode.ini",
                effectivePath: "INI/Map Code/New Mode.ini",
                directoryIndex: 1,
            },
            {
                path: "INI (1)/Map Code/Free for All.ini",
                effectivePath: "INI/Map Code/Free for All.ini",
                directoryIndex: 1,
            },
        ]);
    });

    test("opens a canonical map path from the selected duplicate-copy tree", async () => {
        const files = new Map([
            ["MapsMO/Standard/Arena.map", VirtualFile.fromBytes(new TextEncoder().encode("old"), "Arena.map")],
            ["MapsMO (1)/Standard/Arena.map", VirtualFile.fromBytes(new TextEncoder().encode("new"), "Arena.map")],
        ]);
        const rfs = {
            async *getEntriesRecursiveWithDirectoryIndex() {
                yield { entryName: "MapsMO/Standard/Arena.map", directoryIndex: 0 };
                yield { entryName: "MapsMO (1)/Standard/Arena.map", directoryIndex: 0 };
            },
            async openFile(filename: string) {
                const file = files.get(filename);
                if (!file) throw new FileNotFoundError(filename);
                return file;
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        const file = await vfs.openFileWithRfs("mapsmo/standard/arena.map");

        expect(file?.readAsString()).toBe("new");
    });

    test("keeps full distinct map identities, rejects a missing directory, and preserves wrapper imports", async () => {
        const files = new Map([
            ["MapsMO/Standard/Arena.map", VirtualFile.fromBytes(new TextEncoder().encode("standard"), "Arena.map")],
            ["MapsMO/Special/Arena.map", VirtualFile.fromBytes(new TextEncoder().encode("special"), "Arena.map")],
            ["Release/MapsMO/Wrapped/Arena.map", VirtualFile.fromBytes(new TextEncoder().encode("wrapped"), "Arena.map")],
        ]);
        const opened: string[] = [];
        const rfs = {
            async *getEntriesRecursive() { yield* files.keys(); },
            async openFile(filename: string) {
                opened.push(filename);
                const file = files.get(filename);
                if (!file) throw new FileNotFoundError(filename);
                return file;
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined, warn: () => undefined, error: () => undefined,
        });
        expect((await vfs.openFileWithRfs("mapsmo/standard/arena.map"))?.readAsString()).toBe("standard");
        expect((await vfs.openFileWithRfs("MapsMO\\Special\\Arena.map"))?.readAsString()).toBe("special");
        expect((await vfs.openFileWithRfs("mapsmo/wrapped/arena.map"))?.readAsString()).toBe("wrapped");
        expect(await vfs.openFileWithRfs("mapsmo/missing/arena.map")).toBeUndefined();
        expect(opened).toEqual(["MapsMO/Standard/Arena.map","MapsMO/Special/Arena.map",
            "Release/MapsMO/Wrapped/Arena.map","mapsmo/missing/arena.map"]);
    });
    test("reuses the imported-storage index across resource consumers", async () => {
        let scans = 0;
        const files = new Map([
            ["maps/arena.map", VirtualFile.fromBytes(new TextEncoder().encode("map"), "arena.map")],
            ["rulesmo.ini", VirtualFile.fromBytes(new TextEncoder().encode("[Rules]"), "rulesmo.ini")],
        ]);
        const rfs = {
            async *getEntriesRecursive() {
                scans++;
                yield* files.keys();
            },
            async openFile(filename: string) {
                const file = files.get(filename);
                if (!file) throw new FileNotFoundError(filename);
                return file;
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        await vfs.loadStandaloneFiles();
        expect(await vfs.listRfsFiles()).toEqual(["rulesmo.ini", "maps/arena.map"]);
        expect(scans).toBe(1);
    });

    test("discovers known nested MIX names and preserves parent provenance", async () => {
        const nestedBytes = new TextEncoder().encode("[General]\nName=MO\n");
        const nestedMixBytes = createMixBytes([["rulesmo.ini", nestedBytes]]);
        const outerMix = createMix([["expandmo95.mix", nestedMixBytes]]);
        const vfs = createVfs();
        vfs.addArchive(outerMix, "ra2.mix", { layer: ResourceLayer.BaseGame, source: "game" });

        await vfs.loadNestedMixFiles(EngineType.YurisRevenge, GAME_PROFILES["mental-omega"]);

        expect(vfs.openFile("rulesmo.ini").readAsString()).toBe("[General]\nName=MO\n");
        expect(vfs.explain("rulesmo.ini").winner?.provenance).toEqual([
            "ra2.mix",
            "expandmo95.mix",
        ]);
    });

    test("inherits parent layer when a side MIX is loaded from a mod container", async () => {
        const nestedMixBytes = createMixBytes([
            ["tab00.shp", new Uint8Array([1, 2, 3])],
        ]);
        const outerMix = createMix([["sidec04.mix", nestedMixBytes]]);
        const vfs = createVfs();
        vfs.addArchive(outerMix, "expandmo96.mix", {
            layer: ResourceLayer.ModPatch,
            source: "mod",
            profile: "mental-omega",
            provenance: ["imported/expandmo96.mix"],
        });

        await vfs.addMixFile("sidec04.mix");

        const resolution = vfs.explain("tab00.shp");
        expect(resolution.winner).toMatchObject({
            archive: "sidec04.mix",
            layer: ResourceLayer.ModPatch,
            priority: ResourceLayer.ModPatch,
            source: "mod",
            profile: "mental-omega",
            provenance: ["imported/expandmo96.mix", "expandmo96.mix", "sidec04.mix"],
        });
    });

    test("discovers Ares side MIX archives nested in a mod container", async () => {
        const nestedMixBytes = createMixBytes([
            ["tab00.shp", new Uint8Array([4, 5, 6])],
        ]);
        const outerMix = createMix([["sidec04.mix", nestedMixBytes]]);
        const vfs = createVfs();
        vfs.addArchive(outerMix, "expandmo96.mix", {
            layer: ResourceLayer.ModPatch,
            source: "mod",
            profile: "mental-omega",
        });

        await vfs.loadNestedMixFile("sidec04.mix");

        expect(vfs.hasArchive("sidec04.mix")).toBe(true);
        expect(vfs.openFile("tab00.shp").getBytes()).toEqual(new Uint8Array([4, 5, 6]));
    });

    test("fails loudly when a profile-required implicit MIX is unavailable", async () => {
        const vfs = createVfs();
        await expect(vfs.loadImplicitMixFiles(3, GAME_PROFILES.ra2)).rejects.toThrow(/Required archive "language\.mix"/);
    });

    test("discovers Ares extension audio bags from imported storage", async () => {
        const files = new Map([
            ["ra2.mix", VirtualFile.fromBytes(createEmptyMixBytes(), "ra2.mix")],
            ["language.mix", VirtualFile.fromBytes(createEmptyMixBytes(), "language.mix")],
            ["multi.mix", VirtualFile.fromBytes(createEmptyMixBytes(), "multi.mix")],
            ["audio01.bag", VirtualFile.fromBytes(new Uint8Array([1, 2, 3, 4]), "audio01.bag")],
            ["audio01.idx", VirtualFile.fromBytes(createIdxBytes("aresvoice"), "audio01.idx")],
        ]);
        const rfs = {
            async *getEntriesRecursive() {
                yield* files.keys();
            },
            async openFile(filename: string) {
                const file = files.get(filename.toLocaleLowerCase("en-US"));
                if (!file) throw new FileNotFoundError(filename);
                return file;
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        await vfs.loadImplicitMixFiles(EngineType.RedAlert2, GAME_PROFILES.ra2);

        expect(vfs.hasArchive("audio01.bag")).toBe(true);
        expect(vfs.openFile("aresvoice.wav").getSize()).toBeGreaterThan(4);
    });

    test("rechecks extension audio bags after nested MIX discovery", async () => {
        const nestedMix = createMixBytes([
            ["audio01.bag", new Uint8Array([1, 2, 3, 4])],
            ["audio01.idx", createIdxBytes("nestedvoice")],
        ]);
        const files = new Map<string, Uint8Array>([
            ["ra2.mix", createMixBytes([["expandmo96.mix", nestedMix]])],
            ["language.mix", createEmptyMixBytes()],
            ["multi.mix", createEmptyMixBytes()],
        ]);
        const rfs = {
            async *getEntriesRecursive() {
                yield* files.keys();
            },
            async openFile(filename: string) {
                const bytes = files.get(filename.toLocaleLowerCase("en-US"));
                if (!bytes) throw new FileNotFoundError(filename);
                return VirtualFile.fromBytes(bytes, filename);
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        await vfs.loadImplicitMixFiles(EngineType.RedAlert2, GAME_PROFILES.ra2);
        expect(vfs.hasArchive("audio01.bag")).toBe(false);

        await vfs.loadNestedMixFiles(EngineType.RedAlert2, GAME_PROFILES["mental-omega"]);

        expect(vfs.hasArchive("expandmo96.mix")).toBe(true);
        expect(vfs.hasArchive("audio01.bag")).toBe(true);
        expect(vfs.openFile("nestedvoice.wav").getSize()).toBeGreaterThan(4);
    });

    test("mounts non-numbered profile MIX containers from imported storage", async () => {
        const files = new Map<string, Uint8Array>([
            ["mapsmo03.mix", createEmptyMixBytes()],
            ["multimo.mix", createEmptyMixBytes()],
        ]);
        const rfs = {
            async *getEntriesRecursive() {
                yield* files.keys();
            },
            async openFile(filename: string) {
                const bytes = files.get(filename.toLocaleLowerCase("en-US"));
                if (!bytes) throw new FileNotFoundError(filename);
                return VirtualFile.fromBytes(bytes, filename);
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        await vfs.loadExtraMixFiles(EngineType.YurisRevenge, GAME_PROFILES["mental-omega"]);

        expect(vfs.hasArchive("mapsmo03.mix")).toBe(true);
        expect(vfs.hasArchive("multimo.mix")).toBe(true);
    });

    test("leaves campaign-only MIX containers out of the multiplayer boot mount", async () => {
        const files = new Map<string, Uint8Array>([
            ["maps01.mix", createEmptyMixBytes()],
            ["movies01.mix", createEmptyMixBytes()],
            ["movmd03.mix", createEmptyMixBytes()],
            ["missionsmo.mix", createEmptyMixBytes()],
        ]);
        const rfs = {
            async *getEntriesRecursive() {
                yield* files.keys();
            },
            async openFile(filename: string) {
                const bytes = files.get(filename.toLocaleLowerCase("en-US"));
                if (!bytes) throw new FileNotFoundError(filename);
                return VirtualFile.fromBytes(bytes, filename);
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        expect(isCampaignOnlyMixFilename("movies01.mix")).toBe(true);
        expect(isCampaignOnlyMixFilename("movmd03.mix")).toBe(true);
        expect(isCampaignOnlyMixFilename("campaign.mix")).toBe(true);
        expect(isCampaignOnlyMixFilename("missionsmo.mix")).toBe(true);
        expect(isCampaignOnlyMixFilename("maps01.mix")).toBe(false);

        await vfs.loadExtraMixFiles(EngineType.YurisRevenge, GAME_PROFILES["mental-omega"]);

        expect(vfs.hasArchive("maps01.mix")).toBe(true);
        expect(vfs.hasArchive("movies01.mix")).toBe(false);
        expect(vfs.hasArchive("movmd03.mix")).toBe(false);
        expect(vfs.hasArchive("missionsmo.mix")).toBe(false);
    });

    test("mounts campaign-only archives explicitly with deterministic provenance", async () => {
        const files = new Map<string, Uint8Array>([
            ["mods/user/missionsmo.mix", createMixBytes([
                ["missionmo.ini", new TextEncoder().encode("[MissionMO]")],
            ])],
            ["mods/user/campaign.mix", createMixBytes([
                ["mapselmo.ini", new TextEncoder().encode("[MapSelMO]")],
                ["INI/BattleClient07.ini", new TextEncoder().encode("[BattleClient]")],
            ])],
            ["mods/user/mapsmo01.mix", createMixBytes([
                ["arena.map", new TextEncoder().encode("skirmish")],
            ])],
        ]);
        const rfs = {
            async *getEntriesRecursive() {
                yield* files.keys();
            },
            async openFile(filename: string) {
                const bytes = files.get(filename.toLocaleLowerCase("en-US"));
                if (!bytes) {
                    throw new FileNotFoundError(filename);
                }
                return VirtualFile.fromBytes(bytes, filename);
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        await vfs.loadExtraMixFiles(EngineType.YurisRevenge, GAME_PROFILES["mental-omega"]);

        expect(vfs.hasArchive("campaign.mix")).toBe(false);
        expect(vfs.hasArchive("missionsmo.mix")).toBe(false);
        expect(vfs.hasArchive("mapsmo01.mix")).toBe(true);

        const result = await vfs.loadCampaignArchives(EngineType.YurisRevenge, GAME_PROFILES["mental-omega"]);

        expect(result.loaded.map((entry) => entry.filename)).toEqual(["campaign.mix", "missionsmo.mix"]);
        expect(vfs.hasArchive("campaign.mix")).toBe(true);
        expect(vfs.hasArchive("missionsmo.mix")).toBe(true);
        expect(vfs.explain("mapselmo.ini").winner?.campaignOnly).toBe(true);
        expect(vfs.listFiles()).toContain("INI/BattleClient07.ini");
        expect(vfs.explain("mapselmo.ini").winner?.provenance).toEqual([
            "mods/user/campaign.mix",
            "campaign.mix",
        ]);
        expect(result.loaded.map((entry) => entry.filename)).not.toContain("mapsmo01.mix");
    });

    test("discovers nested campaign archives with parent provenance", async () => {
        const nested = createMixBytes([
            ["missionsmo.mix", createMixBytes([
                ["missionmo.ini", new TextEncoder().encode("[MissionMO]")],
            ])],
        ]);
        const files = new Map<string, Uint8Array>([
            ["campaign.mix", nested],
        ]);
        const rfs = {
            async *getEntriesRecursive() {
                yield* files.keys();
            },
            async openFile(filename: string) {
                const bytes = files.get(filename.toLocaleLowerCase("en-US"));
                if (!bytes) {
                    throw new FileNotFoundError(filename);
                }
                return VirtualFile.fromBytes(bytes, filename);
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        const result = await vfs.loadCampaignArchives({
            filenames: ["campaign.mix"],
        });

        expect(result.loaded.map((entry) => entry.filename)).toEqual([
            "campaign.mix",
            "missionsmo.mix",
        ]);
        expect(vfs.explain("missionmo.ini").winner?.provenance).toEqual([
            "campaign.mix",
            "missionsmo.mix",
        ]);
    });

    test("keeps campaign archives below mod and loose language layers", async () => {
        const vfs = createVfs();
        vfs.addArchive(archiveWith("missionmo.ini", "mod"), "expandmo42.mix", {
            layer: ResourceLayer.ModPatch,
            source: "mod",
            profile: "mental-omega",
        });
        vfs.addArchive(archiveWith("missionmo.ini", "campaign"), "campaign.mix", {
            layer: ResourceLayer.ModPatch,
            source: "mod",
            profile: "mental-omega",
            campaignOnly: true,
        });
        vfs.addArchive(archiveWith("missionmo.ini", "loose"), "mem.archive", {
            layer: ResourceLayer.LooseOverride,
            source: "mod",
        });

        const result = await vfs.loadCampaignArchives({
            filenames: ["campaign.mix"],
        });

        expect(result.loaded.map((entry) => entry.filename)).toEqual(["campaign.mix"]);
        expect(vfs.openFile("missionmo.ini").readAsString()).toBe("loose");
        expect(vfs.explain("missionmo.ini").shadowed.map((candidate) => candidate.archive)).toEqual([
            "expandmo42.mix",
            "campaign.mix",
        ]);
    });

    test("rejects unsafe campaign archive requests without throwing", async () => {
        const vfs = createVfs();
        const result = await vfs.loadCampaignArchives({
            filenames: ["../campaign.mix", "not-a-mix"],
        });
        expect(result.loaded).toHaveLength(0);
        expect(result.skipped).toEqual(["../campaign.mix", "not-a-mix"]);
    });

    test("keeps a deferred expandmo campaign override available before menu parsing", async () => {
        const profileCore = createMixBytes([
            ["rulesmo.ini", new TextEncoder().encode("[Rules]")],
            ["artmo.ini", new TextEncoder().encode("[Art]")],
            ["aimo.ini", new TextEncoder().encode("[AI]")],
        ]);
        const campaignOverride = createMixBytes([
            ["missionmo.ini", new TextEncoder().encode("[MissionMO]\nValue=campaign")],
        ]);
        const deferredLayer = createMixBytes([
            ["deferred-only.ini", new TextEncoder().encode("deferred")],
        ]);
        const files = new Map<string, Uint8Array>([
            ["expandmo99.mix", profileCore],
            ["expandmo42.mix", campaignOverride],
            ["expandmo41.mix", deferredLayer],
        ]);
        const rfs = {
            async *getEntriesRecursive() {
                yield* files.keys();
            },
            async openFile(filename: string) {
                const bytes = files.get(filename.toLocaleLowerCase("en-US"));
                if (!bytes) {
                    throw new FileNotFoundError(filename);
                }
                return VirtualFile.fromBytes(bytes, filename);
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        await vfs.loadExtraMixFiles(EngineType.YurisRevenge, GAME_PROFILES["mental-omega"], {
            deferAfterProfileFiles: true,
        });

        expect(vfs.openFile("missionmo.ini").readAsString()).toContain("Value=campaign");
        expect(vfs.explain("missionmo.ini").winner?.archive).toBe("expandmo42.mix");
        expect(vfs.hasArchive("expandmo41.mix")).toBe(false);

        await vfs.loadDeferredExtraMixFiles(EngineType.YurisRevenge, GAME_PROFILES["mental-omega"]);

        expect(vfs.hasArchive("expandmo41.mix")).toBe(true);
        expect(vfs.explain("missionmo.ini").winner?.archive).toBe("expandmo42.mix");
    });

    test("delaying a numbered MIX does not reverse same-priority shell ownership versus eager loading", async () => {
        const b = (value: string) => new TextEncoder().encode(value);
        const packs = new Map([
            ["expand99.mix", createMixBytes([["profile.ini", b("ready")]])],
            ["expand95.mix", createMixBytes([["screen.shp", b("numbered")]])],
            ["unrelated.mix", createMixBytes([["screen.shp", b("fallback")], ["only-here.bin", b("kept")]])],
        ]);
        const profile = { ...GAME_PROFILES.yr, fileNameOverrides: { "rules.ini": "profile.ini" }, campaignIniFiles: [] };
        async function mount(deferred: boolean) {
            const reads: string[] = [];
            const rfs = {
                async *getEntriesRecursive() { yield* packs.keys(); },
                async openFile(name: string) {
                    const bytes = packs.get(name.toLowerCase());
                    if (!bytes) throw new FileNotFoundError(name);
                    reads.push(name);
                    return VirtualFile.fromBytes(bytes, name);
                },
            };
            const vfs = new VirtualFileSystem(rfs as any, { info() {}, warn() {}, error() {} });
            await vfs.loadExtraMixFiles(EngineType.YurisRevenge, profile, { deferAfterProfileFiles: deferred, deferMapArchives: true });
            const cache = new LazyResourceCollection(file => file.readAsString());
            cache.setVfs(vfs);
            if (deferred) {
                expect(reads).not.toContain("expand95.mix");
                expect(cache.get("screen.shp")).toBe("fallback");
                await vfs.loadDeferredExtraMixFiles(EngineType.YurisRevenge, profile);
                await vfs.loadDeferredExtraMixFiles(EngineType.YurisRevenge, profile);
            }
            expect(reads.filter(n => n === "expand95.mix")).toHaveLength(1);
            expect(cache.get("screen.shp")).toBe("numbered");
            expect(cache.get("only-here.bin")).toBe("kept");
            const owners = vfs.debugListFileOwners("screen.shp");
            vfs.removeArchive("expand95.mix");
            expect(cache.get("screen.shp")).toBe("fallback");
            return owners;
        }
        expect(await mount(false)).toEqual(["expand95.mix", "unrelated.mix"]);
        expect(await mount(true)).toEqual(["expand95.mix", "unrelated.mix"]);
    });

    test("latest explicit directory wins same-name numbered MIX collisions, without losing older unique members", async () => {
        const payload = (s: string) => new TextEncoder().encode(s);
        const rfs = {
            async *getEntriesRecursive() { yield "expand98.mix"; },
            async openFile(name: string) { throw new FileNotFoundError(name); },
            // Enumeration order is intentionally unrelated to the overlay order.
            async openFilesFromLayers(name: string) {
                return [1, 0, 2].map(i => ({
                    file: VirtualFile.fromBytes(createMixBytes([
                        ["pixel.bin", payload("layer" + i)], ["distinct" + i, payload("kept")],
                    ]), name),
                    directoryIndex: i,
                }));
            },
        };
        const vfs = new VirtualFileSystem(rfs as any, { info() {}, warn() {}, error() {} });
        await vfs.loadExtraMixFiles(EngineType.YurisRevenge, GAME_PROFILES.yr, { deferMapArchives: true });
        expect(vfs.openFile("pixel.bin").readAsString()).toBe("layer2");
        for (let i = 0; i < 3; i++) expect(vfs.fileExists("distinct" + i)).toBe(true);
    });

    test("defers large profile MIX layers until a content consumer requests them", async () => {
        const profileCore = createMixBytes([
            ["rulesmo.ini", new TextEncoder().encode("[Rules]")],
            ["artmo.ini", new TextEncoder().encode("[Art]")],
            ["aimo.ini", new TextEncoder().encode("[AI]")],
        ]);
        const files = new Map<string, Uint8Array>([
            ["expandmo99.mix", profileCore],
            ["expandmo95.mix", createEmptyMixBytes()],
            ["multimo.mix", createEmptyMixBytes()],
        ]);
        const layeredReads: string[] = [];
        const rfs = {
            async *getEntriesRecursive() {
                yield* files.keys();
            },
            async openFile(filename: string) {
                const bytes = files.get(filename.toLocaleLowerCase("en-US"));
                if (!bytes) throw new FileNotFoundError(filename);
                return VirtualFile.fromBytes(bytes, filename);
            },
            async openFilesFromLayers(filename: string) {
                const normalized = filename.toLocaleLowerCase("en-US");
                const bytes = files.get(normalized);
                if (!bytes) {
                    return [];
                }
                layeredReads.push(normalized);
                return [{ file: VirtualFile.fromBytes(bytes, filename), directoryIndex: 0 }];
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        await vfs.loadExtraMixFiles(EngineType.YurisRevenge, GAME_PROFILES["mental-omega"], {
            deferAfterProfileFiles: true,
        });

        expect(vfs.hasArchive("expandmo99.mix")).toBe(true);
        expect(vfs.hasArchive("expandmo95.mix")).toBe(false);
        expect(vfs.hasArchive("multimo.mix")).toBe(true);
        expect(vfs.openFile("rulesmo.ini").readAsString()).toBe("[Rules]");
        expect(layeredReads).toEqual(["expandmo99.mix"]);

        await vfs.loadDeferredExtraMixFiles(EngineType.YurisRevenge, GAME_PROFILES["mental-omega"]);

        expect(vfs.hasArchive("expandmo95.mix")).toBe(true);
        expect(layeredReads).toEqual(["expandmo99.mix", "expandmo95.mix"]);
    });

    test("falls back to the base MIX when an active overlay has the same filename", async () => {
        const baseMix = createMixBytes([
            ["rulesmo.ini", new TextEncoder().encode("[Rules]\nBase=yes")],
            ["base-only.ini", new TextEncoder().encode("base")],
        ]);
        const overlayMix = createMixBytes([
            ["overlay-only.ini", new TextEncoder().encode("overlay")],
        ]);
        const rfs = {
            async *getEntriesRecursive() {
                yield "expandmo99.mix";
            },
            async openFile(filename: string) {
                if (filename.toLocaleLowerCase() !== "expandmo99.mix") {
                    throw new FileNotFoundError(filename);
                }
                return VirtualFile.fromBytes(baseMix, filename);
            },
            async openFilesFromLayers(filename: string) {
                if (filename.toLocaleLowerCase() !== "expandmo99.mix") {
                    return [];
                }
                return [
                    { file: VirtualFile.fromBytes(baseMix, "expandmo99.mix"), directoryIndex: 0 },
                    { file: VirtualFile.fromBytes(overlayMix, "expandmo99.mix"), directoryIndex: 1 },
                ];
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        await vfs.loadExtraMixFiles(EngineType.YurisRevenge, GAME_PROFILES["mental-omega"]);

        expect(vfs.openFile("rulesmo.ini").readAsString()).toContain("Base=yes");
        expect(vfs.openFile("base-only.ini").readAsString()).toBe("base");
        expect(vfs.openFile("overlay-only.ini").readAsString()).toBe("overlay");
        expect(vfs.debugListFileOwners("rulesmo.ini")).toEqual(["expandmo99.mix"]);
    });

    test("replaces a duplicate MIX as one coherent generation instead of merging by size", async () => {
        const oldMix = new Uint8Array([
            ...createMixBytes([
                ["rulesmo.ini", new TextEncoder().encode("[Rules]\nVersion=old")],
                ["old-only.ini", new TextEncoder().encode("old")],
            ]),
            ...new Uint8Array(128),
        ]);
        const newMix = createMixBytes([
            ["rulesmo.ini", new TextEncoder().encode("[Rules]\nVersion=new")],
            ["new-only.ini", new TextEncoder().encode("new")],
        ]);
        const rfs = {
            async *getEntriesRecursive() {
                yield "expandmo99.mix";
                yield "expandmo99 (1).mix";
            },
            async openFile(filename: string) {
                throw new FileNotFoundError(filename);
            },
            async openFilesFromLayers(filename: string) {
                if (filename.toLocaleLowerCase() !== "expandmo99.mix") {
                    return [];
                }
                return [
                    { file: VirtualFile.fromBytes(oldMix, "expandmo99.mix"), directoryIndex: 1 },
                    { file: VirtualFile.fromBytes(newMix, "expandmo99 (1).mix"), directoryIndex: 1 },
                ];
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        await vfs.loadExtraMixFiles(EngineType.YurisRevenge, GAME_PROFILES["mental-omega"]);

        expect(vfs.openFile("rulesmo.ini").readAsString()).toContain("Version=new");
        expect(vfs.openFile("new-only.ini").readAsString()).toBe("new");
        expect(vfs.fileExists("old-only.ini")).toBe(false);
        expect(vfs.listArchives()).toContain("expandmo99.mix");
        expect(vfs.listArchives()).not.toContain("expandmo99 (1).mix");
        expect(vfs.explain("rulesmo.ini").winner?.provenance).toContain("expandmo99 (1).mix");
    });

    test("defers standalone map archives without deferring profile MIX files", async () => {
        const files = new Map<string, Uint8Array>([
            ["arena.mmx", createEmptyMixBytes()],
            ["arena.yro", createEmptyMixBytes()],
            ["mapsmo03.mix", createEmptyMixBytes()],
        ]);
        const rfs = {
            async *getEntriesRecursive() {
                yield* files.keys();
            },
            async openFile(filename: string) {
                const bytes = files.get(filename.toLocaleLowerCase("en-US"));
                if (!bytes) throw new FileNotFoundError(filename);
                return VirtualFile.fromBytes(bytes, filename);
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        await vfs.loadExtraMixFiles(EngineType.YurisRevenge, GAME_PROFILES["mental-omega"], {
            deferMapArchives: true,
        });

        expect(vfs.hasArchive("mapsmo03.mix")).toBe(true);
        expect(vfs.hasArchive("arena.mmx")).toBe(false);
        expect(vfs.hasArchive("arena.yro")).toBe(false);

        await vfs.loadDeferredMapArchives(EngineType.YurisRevenge, GAME_PROFILES["mental-omega"]);

        expect(vfs.hasArchive("arena.mmx")).toBe(true);
        expect(vfs.hasArchive("arena.yro")).toBe(true);
    });

    test("retries deferred map archives after a transient open failure", async () => {
        const bytes = createEmptyMixBytes();
        let openAttempts = 0;
        const rfs = {
            async *getEntriesRecursive() {
                yield "arena.mmx";
            },
            async openFile(filename: string) {
                if (filename.toLocaleLowerCase("en-US") === "arena.mmx") {
                    openAttempts++;
                    if (openAttempts === 1) throw new FileNotFoundError(filename);
                    return VirtualFile.fromBytes(bytes, filename);
                }
                throw new FileNotFoundError(filename);
            },
        } as any;
        const vfs = new VirtualFileSystem(rfs, {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
        });

        await expect(vfs.loadExtraMixFiles(EngineType.RedAlert2, GAME_PROFILES.ra2, {
            deferMapArchives: true,
        })).resolves.toBeUndefined();
        let firstAttemptFailed = false;
        try {
            await vfs.loadDeferredMapArchives(EngineType.RedAlert2, GAME_PROFILES.ra2);
        }
        catch (error) {
            firstAttemptFailed = error instanceof FileNotFoundError;
        }
        expect(firstAttemptFailed).toBe(true);
        await vfs.loadDeferredMapArchives(EngineType.RedAlert2, GAME_PROFILES.ra2);
        await vfs.loadDeferredMapArchives(EngineType.RedAlert2, GAME_PROFILES.ra2);

        expect(vfs.hasArchive("arena.mmx")).toBe(true);
        expect(openAttempts).toBe(2);
    });
});
