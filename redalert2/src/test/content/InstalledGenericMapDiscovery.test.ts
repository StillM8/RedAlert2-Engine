import { afterAll, beforeAll, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { extractArchiveContentSource } from "@/content/ArchiveContentSource";
import { importContentSourceToOpfs } from "@/content/InstalledContentImporter";
import type { ContentImportSource } from "@/content/PlatformContentProvider";
import { ContentRegistry } from "@/content/ContentRegistry";
import { MapFile } from "@/data/MapFile";
import { MemArchive } from "@/data/vfs/MemArchive";
import { ResourceLayer } from "@/data/vfs/ResourceLayer";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { Engine, EngineType } from "@/engine/Engine";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { GameResSource } from "@/engine/gameRes/GameResSource";
import { gamePathKey } from "@/engine/GamePath";
import { MapFileLoader } from "@/gui/screen/game/MapFileLoader";
import { solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { zipBytes } from "./zipFixture";

// Independently authored FileSystemAccess test boundary. Extraction, transactional
// install, RFS and VFS discovery, lobby map-list and requested map-load are real.
// No owner files, browser, native picker, CDN, or full game boot is used.
class LocalFile {
    readonly kind = "file";
    private bytes = new Uint8Array();
    constructor(readonly name: string) {}
    async getFile(): Promise<File> { return new File([this.bytes], this.name); }
    async createWritable() {
        let chunks: Uint8Array[] = [];
        return {
            write: async (value: string | Uint8Array) => { chunks.push(typeof value === "string" ? new TextEncoder().encode(value) : value.slice()); },
            close: async () => { this.bytes = new Uint8Array(chunks.reduce((n, p) => n + p.length, 0)); let pos = 0; for (const c of chunks) { this.bytes.set(c, pos); pos += c.length; } },
            abort: async () => { chunks = []; },
        };
    }
}
class LocalDirectory {
    readonly kind = "directory";
    readonly children = new Map<string, LocalFile | LocalDirectory>();
    constructor(readonly name: string) {}
    async getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<LocalDirectory> {
        const value = this.children.get(name);
        if (value instanceof LocalDirectory) return value;
        if (value || !options?.create) throw new DOMException(`Directory ${name} not found`, "NotFoundError");
        const child = new LocalDirectory(name); this.children.set(name, child); return child;
    }
    async getFileHandle(name: string, options?: { create?: boolean }): Promise<LocalFile> {
        const value = this.children.get(name);
        if (value instanceof LocalFile) return value;
        if (value || !options?.create) throw new DOMException(`File ${name} not found`, "NotFoundError");
        const child = new LocalFile(name); this.children.set(name, child); return child;
    }
    async *entries(): AsyncIterableIterator<[string, FileSystemHandle]> {
        for (const [name, child] of this.children) yield [name, child as unknown as FileSystemHandle];
    }
    async *keys() { yield* this.children.keys(); }
    async *values(): AsyncIterableIterator<FileSystemHandle> { for (const value of this.children.values()) yield value as unknown as FileSystemHandle; }
    async removeEntry(name: string, options?: { recursive?: boolean }): Promise<void> {
        const value = this.children.get(name);
        if (!value) throw new DOMException(`Entry ${name} not found`, "NotFoundError");
        if (value instanceof LocalDirectory && value.children.size && !options?.recursive) throw new DOMException("Directory is non-empty", "InvalidModificationError");
        this.children.delete(name);
    }
    handle(): FileSystemDirectoryHandle { return this as unknown as FileSystemDirectoryHandle; }
}
function zipSource(files: ReadonlyArray<{ name: string; entries: Record<string, string> }>) {
    const archives = new Map(files.map(({ name, entries }) => [name, zipBytes(entries)]));
    let disposed = 0;
    const source: ContentImportSource = {
        kind: "archives", name: "Authored Generic Maps",
        files: [...archives].map(([path, bytes]) => ({ path, size: bytes.byteLength })),
        readFile: async (path) => { const data = archives.get(path); if (!data) throw Error("Unknown authored archive"); return new Blob([data as BlobPart]).stream(); },
        dispose: () => { disposed++; },
    };
    return { source, disposed: () => disposed };
}
const sha = (v: Uint8Array) => createHash("sha256").update(v).digest("hex");
const encode = (v: string) => new TextEncoder().encode(v);
const wasmBinary = () => Bun.file(new URL("../../../public/7zz.wasm", import.meta.url)).arrayBuffer();
const standardName = "Authored Arena";
const validBasic = (header: string, name = standardName) => `${header}\nName=${name}\nOfficial=no\nGameMode=Standard\nMultiplayerOnly=yes\nNewINIFormat=4\n`;
const validWaypoints = (header: string) => `${header}\n0=19019\n1=26026\n`;
const mapData = (basic: string, waypoints: string) => `${basic}[Map]\nSize=0,0,24,24\nLocalSize=2,3,19,18\nTheater=SNOW\n[IsoMapPack5]\n[OverlayPack]\n1=${solidOverlayPack(255)}\n[OverlayDataPack]\n1=${solidOverlayPack(0)}\n${waypoints}`;
interface MapCase { id: string; filename: string; text: string; name: string | null; starts: number; }
const mapCases: MapCase[] = [
    { id: "canonical", filename: "01-Canonical.map", text: mapData(validBasic("[Basic]"), validWaypoints("[Waypoints]")), name: standardName, starts: 2 },
    { id: "lower-basic", filename: "02-Lower-Basic.MAP", text: mapData(validBasic("[basic]"), validWaypoints("[Waypoints]")), name: standardName, starts: 2 },
    { id: "mixed-waypoints", filename: "03-Mixed-Waypoints.MPR", text: mapData(validBasic("[Basic]"), validWaypoints("[wAyPoInTs]")), name: standardName, starts: 2 },
    { id: "padded-and-comment", filename: "04-Padded.map", text: mapData(validBasic(" \t[ Basic ] ; ordinary section comment"), validWaypoints("\t[ Waypoints ] # ordinary comment")).replaceAll("\n", "\r\n"), name: standardName, starts: 2 },
    { id: "comment-decoy", filename: "05-Comment-Decoy.map", text: mapData("[Ignored]\n; [Basic]\nName=Wrong Decoy\n" + validBasic("[bAsIc]"), "[IgnoredWaypoints]\n; [Waypoints]\n0=1010\n" + validWaypoints("[waypoints]")), name: standardName, starts: 2 },
    { id: "repeated-valid-sections", filename: "06-Repeated.map", text: mapData(validBasic("[Basic]", "First Title") + "[Basic]\nName=Authored Arena\n", "[Waypoints]\n0=19019\n[Waypoints]\n1=26026\n"), name: standardName, starts: 2 },
    { id: "missing-basic", filename: "07-Missing-Basic.map", text: mapData("[Other]\nName=Not a Basic section\n", validWaypoints("[Waypoints]")), name: null, starts: 2 },
    { id: "comment-only-basic", filename: "08-Comment-Only-Basic.map", text: mapData("[Other]\n; [Basic]\nName=Not a Basic section\n", validWaypoints("[Waypoints]")), name: null, starts: 2 },
    { id: "missing-waypoints", filename: "09-No-Starts.map", text: mapData(validBasic("[Basic]"), "[Other]\n0=19019\n1=26026\n"), name: standardName, starts: 0 },
];
const mapPath = (c: MapCase) => `Maps/Standard/${c.filename}`;
const root = new LocalDirectory("authored-opfs");
const savedNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const originalEngine = Engine.getActiveEngine();
const originalProfile = Engine.getActiveProfile();
const originalResSource = (Engine as any).gameResSource;
const logger = { info() {}, warn() {}, error() {} };
interface DiscoveryRow {
    id: string; file: string; rawDigest: string; loadedDigest: string;
    parsed: { basic: string | null; slots: Array<{ number: number; rx: number; ry: number }>; mode: string | null; mapTiles: number };
    manifest: { path: string; title: string; uiName: string; slots: number; modes: string[]; official: boolean } | null;
}
const rows = new Map<string, DiscoveryRow>();
let setupReceipt: any;
beforeAll(async () => {
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { storage: { getDirectory: async () => root.handle() } } });
    const wrapped = "Authored Release/";
    const archive = zipSource([{ name: "GenericRelease.zip", entries: {
        [wrapped + "MODCD.INI"]: "[General]\nID=authored-generic-maps\nName=Authored Generic Maps\nVersion=1.0\nBaseProfile=yr\nRuntimeProfile=yr\n",
        ...Object.fromEntries(mapCases.map(c => [wrapped + mapPath(c), c.text])),
    } }]);
    const extracted = await extractArchiveContentSource(archive.source, undefined, { wasmBinary: await wasmBinary() });
    const extractedNames = extracted.files.map(f => f.path).sort();
    let installed;
    try { installed = await importContentSourceToOpfs(extracted); } finally { await extracted.dispose(); }
    const listed = (await new ContentRegistry().listLibrary()).find(item => item.id === `mod:${installed.id}`);
    const mods = await root.getDirectoryHandle("mods");
    const installedDir = await mods.getDirectoryHandle(installed.id);
    const rfs = await Engine.initRfs(root.handle());
    rfs.addDirectoryHandle(installedDir.handle());
    Engine.setActiveEngine(EngineType.YurisRevenge);
    Engine.setActiveMod(installed.id, installed.extensions);
    Engine.initGameResSource(GameResSource.Local);
    const vfs = await Engine.initVfs(rfs, logger, GAME_PROFILES[installed.runtimeProfile]);
    // The stock map-list/modes fixture substitutes only base resources, which
    // are independent of the newly imported ordinary maps and do not require retail files.
    const base = new MemArchive();
    const catalogPath = "CatalogControl.map";
    for (const [name, text] of Object.entries({
        "mpmodescd.ini": "[Battle]\n0=Battle,Standard,authored-mode.ini,standard,yes\n",
        "authored-mode.ini": "[MultiplayerDialogSettings]\n",
        "missionsmd.pkt": `[MultiMaps]\n0=CatalogControl\n[CatalogControl]\nFile=${catalogPath}\nDescription=Catalog Control\nMaxPlayers=2\nGameModes=Standard\n`,
        [catalogPath]: mapCases[0].text,
    })) base.addFile(VirtualFile.fromBytes(encode(text), name));
    vfs.addArchive(base, "authored-base", { layer: ResourceLayer.BaseGame });
    const discovered = await Engine.loadMapList();
    const route = new MapFileLoader({ loadBinary: () => { throw Error("CDN is forbidden in this authored baseline"); } }, vfs);
    for (const c of mapCases) {
        const path = mapPath(c);
        const requested = path.toUpperCase().replaceAll("/", "\\");
        const loaded = await route.load(requested);
        const direct = new MapFile().fromVirtualFile(loaded);
        const basic = direct.getSection("Basic");
        const manifest = discovered.getByName(requested);
        rows.set(c.id, { id: c.id, file: path, rawDigest: sha(encode(c.text)), loadedDigest: sha(loaded.getBytes()),
            parsed: { basic: basic?.getString("Name") ?? null, slots: direct.waypoints, mode: basic?.getString("GameMode") ?? null, mapTiles: direct.tiles.length },
            manifest: manifest ? { path: manifest.fileName, title: manifest.getFullMapTitle({ get: (s: string) => s.replace(/^NOSTR:/i, "") } as any), uiName: manifest.uiName, slots: manifest.maxSlots, modes: manifest.gameModes.map(g => g.mapFilter), official: manifest.official } : null,
        });
    }
    setupReceipt = { imported: installed, listed: listed && { id: listed.id, profileId: listed.profileId, status: listed.status }, sourceDisposed: archive.disposed(), extractedNames, installedRootEntries: [...mods.children.keys()], rfsEntries: (await vfs.listRfsFileEntries()).map(r => ({ path: r.path, effectivePath: r.effectivePath, layer: r.directoryIndex })), catalog: discovered.getByName(catalogPath) && { title: discovered.getByName(catalogPath)!.uiName, slots: discovered.getByName(catalogPath)!.maxSlots }, discovered: discovered.getAll().map(m => ({ path: m.fileName, slots: m.maxSlots })) };
    console.log("B50_MAP_SETUP", JSON.stringify(setupReceipt));
    for (const row of rows.values()) console.log("B50_MAP_DISCOVERY", JSON.stringify(row));
}, 30000);
afterAll(() => {
    Engine.destroy(); Engine.setActiveEngine(originalEngine);
    (Engine as any).activeProfile = originalProfile; (Engine as any).gameResSource = originalResSource;
    if (savedNav) Object.defineProperty(globalThis, "navigator", savedNav);
    else delete (globalThis as any).navigator;
});

test("actual wrapped generic ZIP commits one selected YR package, preserves all nested paths and leaves ordinary catalog unchanged", () => {
    expect(setupReceipt.imported).toMatchObject({ id: "authored-generic-maps", baseProfile: "yr", runtimeProfile: "yr", extensions: [] });
    expect(setupReceipt.listed).toEqual({ id: "mod:authored-generic-maps", profileId: "yr", status: "needs-base" });
    expect(setupReceipt.sourceDisposed).toBe(1);
    expect(setupReceipt.installedRootEntries).toEqual(["authored-generic-maps"]);
    expect(setupReceipt.extractedNames.map(gamePathKey).sort()).toEqual(["modcd.ini", ...mapCases.map(c => gamePathKey(mapPath(c)))].sort());
    expect(setupReceipt.catalog).toEqual({ title: "NOSTR:Catalog Control", slots: 2 });
    expect(setupReceipt.rfsEntries.filter((r: any) => /\.(map|mpr)$/i.test(r.path)).map((r: any) => gamePathKey(r.effectivePath)).sort()).toEqual(mapCases.map(c => gamePathKey(mapPath(c))).sort());
});
for (const c of mapCases) test(`installed generic map: ${c.id} follows actual INI/map parser and lobby metadata`, () => {
    const row = rows.get(c.id)!;
    expect(row.loadedDigest).toBe(row.rawDigest);
    expect(row.parsed.basic).toBe(c.name);
    expect(row.parsed.mapTiles).toBe(47 * 24);
    expect(row.parsed.slots).toEqual(c.starts === 2 ? [{ number: 0, rx: 19, ry: 19 }, { number: 1, rx: 26, ry: 26 }] : []);
    if (c.name === null) expect(row.manifest).toBeNull();
    else {
        expect(row.manifest).not.toBeNull();
        expect(gamePathKey(row.manifest!.path)).toBe(gamePathKey(mapPath(c)));
        expect(row.manifest).toMatchObject({ uiName: `NOSTR:${c.name}`, title: `${c.name} (2)`, slots: c.starts, modes: ["standard"], official: false });
    }
});

test("actual duplicate game-relative map path across wrapped archives still fails closed before import", async () => {
    const input = zipSource([{ name: "A.zip", entries: { "ReleaseA/Maps/Standard/Arena.map": mapCases[0].text } }, { name: "B.zip", entries: { "ReleaseB/maps/standard/ARENA.MAP": mapCases[0].text } }]);
    await expect(extractArchiveContentSource(input.source, undefined, { wasmBinary: await wasmBinary() })).rejects.toThrow(/collision/i);
    expect(input.disposed()).toBe(1);
    expect([...(await root.getDirectoryHandle("mods")).children.keys()]).toEqual(["authored-generic-maps"]);
}, 30000);
