import { expect, test } from "bun:test";
import { ReplayManager } from "@/gui/ReplayManager";
import { ReplayStorageFileSystem } from "@/gui/replay/ReplayStorageFileSystem";
import { ReplayStorageError } from "@/gui/replay/ReplayStorageError";
import { ReplayExistsError } from "@/gui/replay/ReplayExistsError";
import { StorageQuotaError } from "@/data/vfs/StorageQuotaError";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { Replay } from "@/network/gamestate/Replay";

// Real filesystem replay storage uses name/keep for its filename. Only the
// physical directory is authored in-memory so stale metadata can be tested
// against exact replacement bytes without touching any personal replay.
class AuthoredDirectory {
    readonly files = new Map<string, Uint8Array>();
    readonly deleted: string[] = [];
    failDelete = false;
    failWrite?: { name: string; error: Error; effect: "none" | "complete" | "remove"; remaining: number };
    corruptWrite?: string;
    async containsEntry(name: string) { return this.files.has(name); }
    async openFile(name: string) {
        const bytes = this.files.get(name);
        if (!bytes) throw Error("Missing authored file: " + name);
        return VirtualFile.fromBytes(bytes.slice(), name);
    }
    async writeFile(file: VirtualFile) {
        const failure = this.failWrite;
        if (failure?.name === file.filename && failure.remaining > 0) {
            failure.remaining--;
            if (failure.effect === "complete") this.files.set(file.filename, new Uint8Array(file.getBytes()));
            if (failure.effect === "remove") this.files.delete(file.filename);
            throw failure.error;
        }
        this.files.set(file.filename, this.corruptWrite === file.filename
            ? new TextEncoder().encode("unverified destination")
            : new Uint8Array(file.getBytes()));
    }
    async deleteFile(name: string) {
        if (this.failDelete) throw Error("Authored deletion failure");
        if (!this.files.delete(name)) throw Error("Missing authored file: " + name);
        this.deleted.push(name);
    }
    async *getEntries() { yield* this.files.keys(); }
    async *getRawFiles() { for (const name of this.files.keys()) yield { name, lastModified: 0 }; }
    async getRawFile(name: string) { return (await this.openFile(name)).readAsString("utf-8"); }
}

function authoredReplay(name: string, tick: number) {
    const replay = new Replay();
    Object.assign(replay, { name, timestamp: 100 + tick, gameId: name, gameTimestamp: 42,
        engineVersion: "fixture-version", modHash: "fixture-content", gameOpts: { mapName: "authored.map" } });
    replay.finish(tick);
    return replay;
}

async function fixture() {
    const dir = new AuthoredDirectory(), storage = new ReplayStorageFileSystem(dir), manager = new ReplayManager(storage);
    const id = await manager.saveReplay(authoredReplay("Original", 1), true);
    const entry = (await manager.loadList()).find(row => row.id === id)!;
    return { dir, storage, manager, id, entry };
}

test("queued rename and reused old filename cannot let stale metadata delete the replacement replay", async () => {
    const f = await fixture(), old = { ...f.entry };
    const rename = f.manager.keepReplay(f.id, "Renamed");
    const replacement = f.manager.saveReplay(authoredReplay("Original", 8), true);
    // This delete is queued before either earlier mutation has returned.
    const stale = f.manager.deleteReplay(old);
    const rejected = expect(stale).rejects.toBeInstanceOf(ReplayStorageError);
    await rename;
    const replacementId = await replacement;
    await rejected;
    const rows = await f.manager.loadList();
    const renamed = rows.find(row => row.id === f.id)!, next = rows.find(row => row.id === replacementId)!;
    expect(renamed.name).toBe("Renamed");
    expect(next.name).toBe("Original");
    expect((await f.manager.loadReplay(renamed)).finishedTick).toBe(1);
    expect((await f.manager.loadReplay(next)).finishedTick).toBe(8);
    // The one removal was the legitimate rename of the old file; the later
    // stale deletion must not touch the new recording at that same filename.
    expect(f.dir.deleted).toEqual([f.storage.getReplayFileName(old)]);
    expect(f.dir.files.has(f.storage.getReplayFileName(next))).toBe(true);
    expect(f.dir.files.has(f.storage.getReplayFileName(renamed))).toBe(true);
});

test("missing ID or changed keep, timestamp, or name fails before any filesystem deletion", async () => {
    const f = await fixture(), original = { ...f.entry };
    for (const stale of [
        { ...original, id: "missing-id" },
        { ...original, keep: false },
        { ...original, timestamp: original.timestamp + 1 },
        { ...original, name: "Replacement" },
    ]) await expect(f.manager.deleteReplay(stale)).rejects.toBeInstanceOf(ReplayStorageError);
    expect(f.dir.deleted).toEqual([]);
    expect(f.dir.files.has(f.storage.getReplayFileName(original))).toBe(true);
    expect(await f.manager.loadList()).toEqual([original]);
    expect((await f.manager.loadReplay(original)).finishedTick).toBe(1);
});

test("a genuine current deletion removes only its exact file and manifest ID after storage succeeds", async () => {
    const f = await fixture(), secondId = await f.manager.saveReplay(authoredReplay("Temporary", 9), false);
    const second = (await f.manager.loadList()).find(row => row.id === secondId)!;
    f.dir.failDelete = true;
    await expect(f.manager.deleteReplay(f.entry)).rejects.toThrow("Authored deletion failure");
    expect(f.dir.deleted).toEqual([]);
    expect((await f.manager.loadList()).map(row => row.id)).toEqual([secondId, f.id]);
    f.dir.failDelete = false;
    await f.manager.deleteReplay(f.entry);
    expect(f.dir.deleted).toEqual([f.storage.getReplayFileName(f.entry)]);
    expect(f.dir.files.has(f.storage.getReplayFileName(f.entry))).toBe(false);
    expect(await f.manager.loadList()).toEqual([second]);
    expect((await f.manager.loadReplay(second)).finishedTick).toBe(9);
    await f.manager.deleteReplay(second);
    expect(await f.manager.loadList()).toEqual([]);
    expect(f.dir.deleted).toEqual([f.storage.getReplayFileName(f.entry), f.storage.getReplayFileName(second)]);
});

test("queued deletion captures caller metadata at invocation instead of a later object mutation", async () => {
    const f = await fixture(), otherId = await f.manager.saveReplay(authoredReplay("Other", 6), true);
    const other = (await f.manager.loadList()).find(row => row.id === otherId)!;
    const requested = { ...f.entry };
    const pending = f.manager.deleteReplay(requested);
    Object.assign(requested, other);
    await pending;
    expect((await f.manager.loadList()).map(row => row.id)).toEqual([otherId]);
    expect(f.dir.deleted).toEqual([f.storage.getReplayFileName(f.entry)]);
    expect((await f.manager.loadReplay(other)).finishedTick).toBe(6);
});

test("Keep stores identical recording bytes at the saved filename before removing the temporary copy", async () => {
    const f = await fixture();
    const id = await f.manager.saveReplay(authoredReplay("Temporary", 7), false);
    const old = (await f.manager.loadList()).find(row => row.id === id)!;
    const oldName = f.storage.getReplayFileName(old), originalBytes = f.dir.files.get(oldName)!.slice();
    await f.manager.keepReplay(id, old.name);
    const kept = (await f.manager.loadList()).find(row => row.id === id)!;
    expect(kept).toEqual({ ...old, keep: true });
    expect(f.dir.files.get(f.storage.getReplayFileName(kept))).toEqual(originalBytes);
    expect(f.dir.files.has(oldName)).toBe(false);
    expect(f.dir.deleted).toEqual([oldName]);
    expect((await f.manager.loadReplay(kept)).finishedTick).toBe(7);
});

test("Rename collision preserves both existing replay files and index identities", async () => {
    const f = await fixture();
    await f.manager.saveReplay(authoredReplay("Occupied", 8), true);
    const before = await f.manager.loadList(), files = [...f.dir.files];
    await expect(f.manager.keepReplay(f.id, "Occupied")).rejects.toBeInstanceOf(ReplayExistsError);
    expect(await f.manager.loadList()).toEqual(before);
    expect([...f.dir.files]).toEqual(files);
    expect(f.dir.deleted).toEqual([]);
});

test("destination quota failure and write-after-success error preserve the original replay and row", async () => {
    for (const [error, effect] of [
        [new StorageQuotaError("Authored quota"), "none"],
        [new TypeError("Authored write failure"), "complete"],
    ] as const) {
        const f = await fixture(), oldName = f.storage.getReplayFileName(f.entry);
        const newName = f.storage.getReplayFileName({ ...f.entry, name: "Renamed" });
        const bytes = f.dir.files.get(oldName)!.slice();
        f.dir.failWrite = { name: newName, error, effect, remaining: 1 };
        await expect(f.manager.keepReplay(f.id, "Renamed")).rejects.toBeInstanceOf(
            error instanceof StorageQuotaError ? StorageQuotaError : ReplayStorageError);
        expect(await f.manager.loadList()).toEqual([f.entry]);
        expect(f.dir.files.get(oldName)).toEqual(bytes);
        expect(f.dir.files.has(newName)).toBe(false);
        expect(f.dir.deleted).toEqual(effect === "complete" ? [newName] : []);
        expect((await f.manager.loadReplay(f.entry)).finishedTick).toBe(1);
    }
});

test("unverified destination bytes never authorize old removal or uncertain destination cleanup", async () => {
    const f = await fixture(), oldName = f.storage.getReplayFileName(f.entry);
    const newName = f.storage.getReplayFileName({ ...f.entry, name: "Renamed" });
    const bytes = f.dir.files.get(oldName)!.slice();
    f.dir.corruptWrite = newName;
    await expect(f.manager.keepReplay(f.id, "Renamed")).rejects.toThrow("original replay file was kept");
    expect(await f.manager.loadList()).toEqual([f.entry]);
    expect(f.dir.files.get(oldName)).toEqual(bytes);
    expect(f.dir.files.has(newName)).toBe(true);
    expect(f.dir.deleted).toEqual([]);
});

test("manifest write failure restores the original index before removing only the verified destination", async () => {
    for (const effect of ["none", "complete", "remove"] as const) {
        const f = await fixture(), oldName = f.storage.getReplayFileName(f.entry);
        const newName = f.storage.getReplayFileName({ ...f.entry, name: "Renamed" });
        const bytes = f.dir.files.get(oldName)!.slice();
        f.dir.failWrite = { name: ReplayStorageFileSystem.manifestFileName,
            error: new StorageQuotaError("Authored manifest quota"), effect, remaining: 1 };
        await expect(f.manager.keepReplay(f.id, "Renamed")).rejects.toBeInstanceOf(StorageQuotaError);
        expect(await f.manager.loadList()).toEqual([f.entry]);
        expect(f.dir.files.get(oldName)).toEqual(bytes);
        expect(f.dir.files.has(newName)).toBe(false);
        expect(f.dir.deleted).toEqual([newName]);
        expect((await f.manager.loadReplay(f.entry)).finishedTick).toBe(1);
    }
});

test("unrecoverable manifest rollback keeps both exact replay copies and reports incomplete rollback", async () => {
    const f = await fixture(), oldName = f.storage.getReplayFileName(f.entry);
    const newName = f.storage.getReplayFileName({ ...f.entry, name: "Renamed" });
    const bytes = f.dir.files.get(oldName)!.slice();
    f.dir.failWrite = { name: ReplayStorageFileSystem.manifestFileName,
        error: new StorageQuotaError("Persistent authored quota"), effect: "remove", remaining: 2 };
    await expect(f.manager.keepReplay(f.id, "Renamed")).rejects.toThrow("could not be fully rolled back");
    expect(f.dir.files.get(oldName)).toEqual(bytes);
    expect(f.dir.files.get(newName)).toEqual(bytes);
    expect(f.dir.deleted).toEqual([]);
});

test("old-file removal failure preserves the committed destination and reports the partial outcome", async () => {
    const f = await fixture(), oldName = f.storage.getReplayFileName(f.entry);
    const newName = f.storage.getReplayFileName({ ...f.entry, name: "Renamed" });
    const bytes = f.dir.files.get(oldName)!.slice();
    f.dir.failDelete = true;
    await expect(f.manager.keepReplay(f.id, "Renamed")).rejects.toThrow("saved under its new name");
    const updated = { ...f.entry, name: "Renamed" };
    expect(await f.manager.loadList()).toEqual([updated]);
    expect(f.dir.files.get(oldName)).toEqual(bytes);
    expect(f.dir.files.get(newName)).toEqual(bytes);
    expect((await f.manager.loadReplay(updated)).finishedTick).toBe(1);
    expect(f.dir.deleted).toEqual([]);
});
