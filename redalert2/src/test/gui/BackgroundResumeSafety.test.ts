import { expect, spyOn, test } from "bun:test";
import * as THREE from "three";
import { Engine } from "@/engine/Engine";
import { LocalPrefs, StorageKey } from "@/LocalPrefs";
import { ReplayManager } from "@/gui/ReplayManager";
import { ReplayStorageFileSystem } from "@/gui/replay/ReplayStorageFileSystem";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { Replay } from "@/network/gamestate/Replay";
import { MainMenuScreenType } from "@/gui/screen/ScreenType";

// Same temporary browser globals as the existing Application viewport fixture.
// Only the physical directory and browser prefs are authored; the actual Gui,
// replay manager, file-system storage and serialization handle admission.
const { Gui } = await (async () => {
    const keys = ["window", "THREE"];
    const before = keys.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
    try {
        Object.defineProperty(globalThis, "window", { configurable: true, writable: true, value: globalThis });
        Object.defineProperty(globalThis, "THREE", { configurable: true, writable: true, value: THREE });
        return await import("@/Gui");
    } finally {
        for (const [i, key] of keys.entries()) {
            if (before[i]) Object.defineProperty(globalThis, key, before[i]!);
            else Reflect.deleteProperty(globalThis, key);
        }
    }
})();
const index = ReplayStorageFileSystem.manifestFileName;
const version = "fixture-version", identity = "fixture-content";
class AuthoredDirectory {
    readonly files = new Map<string, Uint8Array>();
    readonly calls: string[] = [];
    unreadableIndex = false;
    async containsEntry(name: string) { this.calls.push("contains:" + name); return this.files.has(name); }
    async openFile(name: string) {
        this.calls.push("read:" + name);
        if (name === index && this.unreadableIndex) throw Error("Authored unreadable index");
        const bytes = this.files.get(name);
        if (!bytes) throw Error("Missing authored file: " + name);
        return VirtualFile.fromBytes(bytes.slice(), name);
    }
    async writeFile(file: VirtualFile) {
        this.calls.push("write:" + file.filename);
        this.files.set(file.filename, new Uint8Array(file.getBytes()));
    }
    async writeFilePreservingPrevious(file: VirtualFile) { return this.writeFile(file); }
    async deleteFile(name: string) { this.calls.push("delete:" + name); this.files.delete(name); }
    async *getEntries() { this.calls.push("entries"); yield* this.files.keys(); }
    async *getRawFiles() {
        this.calls.push("rawFiles");
        for (const name of this.files.keys()) yield { name, lastModified: 0 };
    }
    async getRawFile(name: string) { return (await this.openFile(name)).readAsString("utf-8"); }
    snapshot() { return [...this.files].map(([name, bytes]) => [name, bytes.slice()]); }
}
async function fixture(name = "[AUTO] Interrupted") {
    const dir = new AuthoredDirectory(), manager = new ReplayManager(new ReplayStorageFileSystem(dir));
    const replay = new Replay();
    Object.assign(replay, { name, timestamp: 101, gameId: "interrupted", gameTimestamp: 42,
        engineVersion: version, modHash: identity,
        gameOpts: { mapName: "authored.map", humanPlayers: [{ name: "Player", countryId: 0 }] } });
    replay.finish(7);
    const id = await manager.saveReplay(replay, true);
    const prefs = new Map<string, string>();
    const localPrefs = new LocalPrefs({
        getItem: (key: string) => prefs.get(key) ?? null,
        setItem: (key: string, value: string) => { prefs.set(key, value); },
        removeItem: (key: string) => { prefs.delete(key); },
    } as Storage);
    const marker = { replayId: id, engineVersion: version, modHash: identity,
        profileId: Engine.getActiveProfile().id, modId: Engine.getActiveMod() ?? null };
    const gui = Object.create(Gui.prototype) as any;
    Object.assign(gui, { appVersion: version, localPrefs });
    const setMarker = (raw = JSON.stringify(marker)) => localPrefs.setItem(StorageKey.BackgroundResume, raw);
    const readMarker = () => localPrefs.getItem(StorageKey.BackgroundResume);
    setMarker();
    dir.calls.length = 0;
    return { dir, manager, marker, replay, setMarker, readMarker, resume: () => gui.loadBackgroundResumeParams(manager) };
}
function expectNoRepair(dir: AuthoredDirectory, before: ReturnType<AuthoredDirectory["snapshot"]>) {
    expect(dir.snapshot()).toEqual(before);
    expect(dir.calls.filter(call => call.startsWith("write:") || call.startsWith("delete:") || call === "rawFiles")).toEqual([]);
}
test("background resume clears non-object parsed markers without reading replay storage", async () => {
    const f = await fixture(), before = f.dir.snapshot();
    for (const raw of ["null", "[]", "[{}]", "true", "42", '"marker"', "{"]) {
        f.setMarker(raw);
        expect(await f.resume()).toBeUndefined();
        expect(f.readMarker()).toBeUndefined();
        expect(f.dir.calls).toEqual([]);
        expect(f.dir.snapshot()).toEqual(before);
    }
});
test("background resume retains marker and original bytes for a malformed or invalid exact index", async () => {
    const f = await fixture();
    for (const raw of ["{", "null", "[{}]"]) {
        f.dir.files.set(index, new TextEncoder().encode(raw));
        f.dir.calls.length = 0;
        const before = f.dir.snapshot(), marker = f.readMarker();
        expect(await f.resume()).toBeUndefined();
        expect(f.readMarker()).toBe(marker);
        expect(f.dir.calls).toEqual(["contains:" + index, "read:" + index]);
        expectNoRepair(f.dir, before);
    }
});
test("background resume retains marker and replay bytes when the exact index is unavailable", async () => {
    const f = await fixture(), marker = f.readMarker();
    f.dir.unreadableIndex = true;
    const before = f.dir.snapshot();
    expect(await f.resume()).toBeUndefined();
    expect(f.readMarker()).toBe(marker);
    expect(f.dir.calls).toEqual(["contains:" + index, "read:" + index]);
    expectNoRepair(f.dir, before);
    f.dir.unreadableIndex = false;
    f.dir.files.delete(index);
    f.dir.calls.length = 0;
    const missing = f.dir.snapshot();
    expect(await f.resume()).toBeUndefined();
    expect(f.readMarker()).toBe(marker);
    expect(f.dir.calls).toEqual(["contains:" + index, "entries"]);
    expectNoRepair(f.dir, missing);
});
test("background resume clears a verified missing or nonautomatic recording without writing the index", async () => {
    const f = await fixture("Manual"), before = f.dir.snapshot();
    expect(await f.resume()).toBeUndefined();
    expect(f.readMarker()).toBeUndefined();
    expect(f.dir.calls).toEqual(["contains:" + index, "read:" + index]);
    expectNoRepair(f.dir, before);
    f.setMarker(JSON.stringify({ ...f.marker, replayId: "genuine-absent" }));
    f.dir.calls.length = 0;
    expect(await f.resume()).toBeUndefined();
    expect(f.readMarker()).toBeUndefined();
    expect(f.dir.calls).toEqual(["contains:" + index, "read:" + index]);
    expectNoRepair(f.dir, before);
});
test("background resume admits a genuine automatic checkpoint with its existing ID and route", async () => {
    const f = await fixture(), before = f.dir.snapshot(), marker = f.readMarker();
    const content = spyOn(Engine, "getContentIdentity").mockImplementation(() => identity);
    try {
        const params = await f.resume();
        expect(params).toMatchObject({ create: true, gameId: "interrupted", timestamp: 42000,
            playerName: "Player", singlePlayer: true, backgroundResume: true,
            backgroundResumeReplayId: f.marker.replayId, gameOpts: f.replay.gameOpts,
            returnTo: { screenType: MainMenuScreenType.Home, params: {} } });
        expect(params.resumeReplay).toBeInstanceOf(Replay);
        expect(params.resumeReplay.finishedTick).toBe(7);
        expect(params.resumeReplay.serialize()).toBe(f.replay.serialize());
        expect(f.readMarker()).toBe(marker);
        expect(f.dir.calls[0]).toBe("contains:" + index);
        expect(f.dir.calls[1]).toBe("read:" + index);
        expectNoRepair(f.dir, before);
    } finally { content.mockRestore(); }
});
