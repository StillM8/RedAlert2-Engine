import { expect, test } from "bun:test";
import { ReplayManager } from "@/gui/ReplayManager";
import { ReplayStorageFileSystem } from "@/gui/replay/ReplayStorageFileSystem";
import { ReplaySaveRecoveryError, ReplayStorageError } from "@/gui/replay/ReplayStorageError";
import { ReplayExistsError } from "@/gui/replay/ReplayExistsError";
import { StorageQuotaError } from "@/data/vfs/StorageQuotaError";
import { RealFileSystemDir } from "@/data/vfs/RealFileSystemDir";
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
    async writeFilePreservingPrevious(file: VirtualFile) { return this.writeFile(file); }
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

async function retentionFixture(count = 51) {
    const f = await fixture();
    const temporary = [];
    for (let i = 0; i < count; ++i) {
        const replay = authoredReplay(`Temporary ${i}`, i + 10);
        const row = { id: `temporary-${i}`, name: replay.name!, keep: false, timestamp: replay.timestamp };
        await f.storage.saveReplayData(row, replay.serialize());
        temporary.unshift(row);
    }
    const rows = [...temporary, f.entry];
    await f.storage.saveManifest(rows);
    return { ...f, temporary, rows };
}
const newSaveName = "[SAVE] New mission";

test("a quota-refused new manual save never prunes old temporary recordings or changes existing IDs", async () => {
    const f = await retentionFixture(), files = [...f.dir.files].map(([name, bytes]) => [name, bytes.slice()] as const);
    f.dir.failWrite = { name: f.storage.getReplayFileName({ ...f.entry, name: newSaveName }),
        error: new StorageQuotaError("Authored recording quota"), effect: "none", remaining: 1 };
    await expect(f.manager.saveReplay(authoredReplay(newSaveName, 90), true)).rejects.toBeInstanceOf(StorageQuotaError);
    expect(await f.manager.loadList()).toEqual(f.rows);
    expect([...f.dir.files]).toEqual(files);
    expect(f.dir.deleted).toEqual([]);
});

test("failed new-save manifest commit restores all old IDs and removes only the verified new recording", async () => {
    for (const effect of ["none", "complete", "remove"] as const) {
        const f = await retentionFixture(), previous = [...f.dir.files].map(([name, bytes]) => [name, bytes.slice()] as const);
        const newFile = f.storage.getReplayFileName({ ...f.entry, name: newSaveName });
        f.dir.failWrite = { name: ReplayStorageFileSystem.manifestFileName,
            error: new StorageQuotaError("Authored manifest quota"), effect, remaining: 1 };
        await expect(f.manager.saveReplay(authoredReplay(newSaveName, 90), true)).rejects.toBeInstanceOf(StorageQuotaError);
        expect(await f.manager.loadList()).toEqual(f.rows);
        for (const [name, bytes] of previous) expect(f.dir.files.get(name)).toEqual(bytes);
        expect(f.dir.files.has(newFile)).toBe(false);
        expect(f.dir.deleted).toEqual([newFile]);
    }
});

test("unverifiable new-save rollback retains every original recording and the committed new bytes", async () => {
    const f = await retentionFixture(), previous = [...f.dir.files].filter(([name]) =>
        name !== ReplayStorageFileSystem.manifestFileName).map(([name, bytes]) => [name, bytes.slice()] as const);
    const recording = authoredReplay(newSaveName, 90);
    const newFile = f.storage.getReplayFileName({ ...f.entry, name: newSaveName });
    f.dir.failWrite = { name: ReplayStorageFileSystem.manifestFileName,
        error: new StorageQuotaError("Persistent authored index failure"), effect: "remove", remaining: 2 };
    await expect(f.manager.saveReplay(recording, true)).rejects.toBeInstanceOf(ReplaySaveRecoveryError);
    for (const [name, bytes] of previous) expect(f.dir.files.get(name)).toEqual(bytes);
    expect(await f.dir.getRawFile(newFile)).toBe(recording.serialize());
    expect(f.dir.deleted).toEqual([]);
});

test("successful new save commits all old identities before deterministic newest50 retention", async () => {
    const f = await retentionFixture(), before = f.rows;
    const oldest = f.temporary.at(-1)!, oldestFile = f.storage.getReplayFileName(oldest);
    const originalDelete = f.dir.deleteFile.bind(f.dir);
    let atFirstPrune: Awaited<ReturnType<ReplayManager["loadList"]>> | undefined;
    f.dir.deleteFile = async name => {
        atFirstPrune = await f.manager.loadList();
        return originalDelete(name);
    };
    const id = await f.manager.saveReplay(authoredReplay(newSaveName, 90), true);
    const after = await f.manager.loadList(), saved = after[0];
    expect(saved.id).toBe(id);
    expect(atFirstPrune).toEqual([saved, ...before]);
    expect(after).toEqual([saved, ...before.filter(row => row !== oldest)]);
    expect(after.filter(row => !row.keep)).toHaveLength(50);
    expect(f.dir.deleted).toEqual([oldestFile]);
    expect((await f.manager.loadReplay(saved)).finishedTick).toBe(90);
    expect((await f.manager.loadReplay(f.entry)).finishedTick).toBe(1);
});

test("partial temporary retention preserves surviving old row IDs and the newly saved recording", async () => {
    const f = await retentionFixture(52), oldest = f.temporary.at(-1)!, nextOldest = f.temporary.at(-2)!;
    const oldestFile = f.storage.getReplayFileName(oldest), nextFile = f.storage.getReplayFileName(nextOldest);
    const originalDelete = f.dir.deleteFile.bind(f.dir);
    f.dir.deleteFile = async name => {
        if (name === nextFile) throw new Error("Authored retention delete refusal");
        await originalDelete(name);
    };
    const id = await f.manager.saveReplay(authoredReplay(newSaveName, 90), true);
    const rows = await f.manager.loadList(), saved = rows[0];
    expect(saved.id).toBe(id);
    expect(rows).toEqual([saved, ...f.rows.filter(row => row !== oldest)]);
    expect(f.dir.deleted).toEqual([oldestFile]);
    expect(f.dir.files.has(nextFile)).toBe(true);
    expect((await f.manager.loadReplay(nextOldest)).finishedTick).toBe(11);
    expect((await f.manager.loadReplay(saved)).finishedTick).toBe(90);
});

test("secondary preserving index failure cannot turn the committed save into a failure or lose surviving IDs", async () => {
    const f = await retentionFixture(), oldest = f.temporary.at(-1)!;
    let indexWrites = 0;
    const write = f.dir.writeFilePreservingPrevious.bind(f.dir);
    f.dir.writeFilePreservingPrevious = async file => {
        if (++indexWrites === 2) throw new StorageQuotaError("Authored secondary index quota");
        return write(file);
    };
    const id = await f.manager.saveReplay(authoredReplay(newSaveName, 90), true);
    const committed = await f.manager.loadList(), saved = committed[0];
    expect(indexWrites).toBe(2);
    expect(saved.id).toBe(id);
    expect(committed).toEqual([saved, ...f.rows]); // prior preserving manifest stays intact
    expect(f.dir.deleted).toEqual([f.storage.getReplayFileName(oldest)]);
    // A normal force refresh drops only the now missing temporary row,
    // retaining every surviving ID and the actual committed new recording.
    const recovered = await f.manager.loadList(true);
    expect(recovered).toEqual([saved, ...f.rows.filter(row => row !== oldest)]);
    expect((await f.manager.loadReplay(saved)).finishedTick).toBe(90);
    expect((await f.manager.loadReplay(f.entry)).finishedTick).toBe(1);
});

test("retention leaves aliased kept recording intact and skips unsafe or ambiguous deletion", async () => {
    const f = await retentionFixture(), oldest = f.temporary.at(-1)!;
    const alias = { ...f.entry, id: "alias-kept", name: "Unsaved_" + oldest.name };
    expect(f.storage.getReplayStorageKey(alias)).toBe(f.storage.getReplayStorageKey(oldest));
    const withAlias = [...f.rows, alias];
    await f.storage.saveManifest(withAlias);
    const id = await f.manager.saveReplay(authoredReplay(newSaveName, 90), true);
    const rows = await f.manager.loadList();
    expect(rows[0].id).toBe(id);
    expect(rows.slice(1)).toEqual(withAlias);
    expect(f.dir.deleted).toEqual([]);
    expect(f.dir.files.has(f.storage.getReplayFileName(alias))).toBe(true);
});

test("unadvertised preserving capability defers temporary retention without blocking a new save", async () => {
    const f = await retentionFixture();
    const manager = new ReplayManager({
        getManifest: f.storage.getManifest.bind(f.storage),
        getManifestExact: f.storage.getManifestExact.bind(f.storage),
        getReplayStorageKey: f.storage.getReplayStorageKey.bind(f.storage),
        saveManifest: f.storage.saveManifest.bind(f.storage),
        getReplayData: f.storage.getReplayData.bind(f.storage),
        hasReplayData: f.storage.hasReplayData.bind(f.storage),
        saveReplayData: f.storage.saveReplayData.bind(f.storage),
        deleteReplayData: f.storage.deleteReplayData.bind(f.storage),
    });
    const id = await manager.saveReplay(authoredReplay(newSaveName, 90), true);
    const rows = await manager.loadList();
    expect(rows[0].id).toBe(id);
    expect(rows.slice(1)).toEqual(f.rows);
    expect(f.dir.deleted).toEqual([]);
});

// Actual RealFileSystemDir + ReplayStorageFileSystem, with an authored
// directory/file handle that follows the staged-write/close contract.
class StagedNativeFile {
    readonly kind = "file";
    bytes: Uint8Array;
    fail?: "write" | "close";
    observations: Uint8Array[] = [];
    aborts = 0;
    constructor(readonly name: string, content: string) { this.bytes = new TextEncoder().encode(content); }
    async getFile() { return new File([this.bytes.slice() as any], this.name); }
    async createWritable() {
        let pending = new Uint8Array();
        return {
            write: async (bytes: Uint8Array) => {
                pending = new Uint8Array(bytes);
                this.observations.push(this.bytes.slice());
                if (this.fail === "write") throw new DOMException("Authored write quota", "QuotaExceededError");
            },
            close: async () => {
                this.observations.push(this.bytes.slice());
                if (this.fail === "close") throw new DOMException("Authored close quota", "QuotaExceededError");
                this.bytes = pending;
            },
            abort: async () => { this.aborts++; pending = new Uint8Array(); },
        };
    }
}
class StagedNativeDirectory {
    readonly kind = "directory";
    readonly name = "authored-replay-directory";
    readonly files = new Map<string, StagedNativeFile>();
    readonly removed: string[] = [];
    async *entries() { yield* this.files.entries(); }
    async getFileHandle(name: string, options?: { create?: boolean }) {
        const found = this.files.get(name);
        if (found) return found;
        if (!options?.create) throw new DOMException("Missing file", "NotFoundError");
        const file = new StagedNativeFile(name, "");
        this.files.set(name, file);
        return file;
    }
    async removeEntry(name: string) { this.removed.push(name); this.files.delete(name); }
}

test("actual preserving replay index uses the existing mixed-case native file and stages data until close", async () => {
    const native = new StagedNativeDirectory();
    const prior = [{ id: "old-id", name: "Old", keep: true, timestamp: 42 }];
    const next = [{ id: "new-id", name: "New", keep: true, timestamp: 43 }, ...prior];
    const file = new StagedNativeFile("_INDEX.JSON", JSON.stringify(prior));
    native.files.set(file.name, file);
    const dir = new RealFileSystemDir(native as unknown as FileSystemDirectoryHandle);
    const storage = new ReplayStorageFileSystem(dir as any);
    const originalBytes = file.bytes.slice();
    expect(await storage.getManifest()).toEqual(prior);
    await storage.saveManifest(next);
    expect(file.observations).toEqual([originalBytes, originalBytes]);
    expect(await storage.getManifest()).toEqual(next);
    expect([...native.files.keys()]).toEqual(["_INDEX.JSON"]);
    expect(native.files.get(file.name)).toBe(file);
    expect(native.removed).toEqual([]);
    expect(file.aborts).toBe(0);
});

test("actual preserving native replay index write or close failure retains original exact file and bytes", async () => {
    for (const failure of ["write", "close"] as const) {
        const native = new StagedNativeDirectory();
        const prior = [{ id: "old-id", name: "Old", keep: true, timestamp: 42 }];
        const file = new StagedNativeFile("_INDEX.JSON", JSON.stringify(prior));
        native.files.set(file.name, file);
        const dir = new RealFileSystemDir(native as unknown as FileSystemDirectoryHandle);
        const storage = new ReplayStorageFileSystem(dir as any), bytes = file.bytes.slice();
        file.fail = failure;
        await expect(storage.saveManifest([])).rejects.toBeInstanceOf(StorageQuotaError);
        expect(await storage.getManifest()).toEqual(prior);
        expect(file.bytes).toEqual(bytes);
        expect(native.files.get(file.name)).toBe(file);
        expect([...native.files.keys()]).toEqual(["_INDEX.JSON"]);
        expect(native.removed).toEqual([]);
        expect(file.aborts).toBe(1);
    }
});

test("replay index provider without preserving writer refuses serialization instead of falling back destructively", async () => {
    const f = await fixture(), bytes = f.dir.files.get(ReplayStorageFileSystem.manifestFileName)!.slice();
    Object.defineProperty(f.dir, "writeFilePreservingPrevious", { value: undefined });
    await expect(f.storage.saveManifest([])).rejects.toBeInstanceOf(ReplayStorageError);
    expect(f.dir.files.get(ReplayStorageFileSystem.manifestFileName)).toEqual(bytes);
    expect(f.dir.deleted).toEqual([]);
});

test("malformed or unreadable initial replay index refuses Save and Keep without implicit destructive repair", async () => {
    for (const content of ["{not json", "[]", "{\"unexpected\":true}"]) {
        const f = await fixture();
        const index = ReplayStorageFileSystem.manifestFileName;
        if (content === "[]") {
            // Simulate provider read failure without changing the stored bytes.
            const open = f.dir.openFile.bind(f.dir);
            f.dir.openFile = async name => { if (name === index) throw Error("Authored index read refusal"); return open(name); };
        } else f.dir.files.set(index, new TextEncoder().encode(content));
        const before = [...f.dir.files].map(([name, bytes]) => [name, bytes.slice()] as const);
        await expect(f.manager.saveReplay(authoredReplay("New", 10), true)).rejects.toBeInstanceOf(Error);
        await expect(f.manager.keepReplay(f.id, "Renamed")).rejects.toBeInstanceOf(Error);
        expect([...f.dir.files]).toEqual(before);
        expect(f.dir.deleted).toEqual([]);
    }
});

test("malformed postwrite verification restores the exact old index before cleaning only the new save", async () => {
    const f = await fixture(), index = ReplayStorageFileSystem.manifestFileName;
    const previous = f.dir.files.get(index)!.slice(), old = f.dir.files.get(f.storage.getReplayFileName(f.entry))!.slice();
    const write = f.dir.writeFilePreservingPrevious.bind(f.dir);
    let attempt = 0;
    f.dir.writeFilePreservingPrevious = async file => {
        if (++attempt === 1) { f.dir.files.set(index, new TextEncoder().encode("{malformed")); return; }
        return write(file);
    };
    await expect(f.manager.saveReplay(authoredReplay("New", 10), true)).rejects.toBeInstanceOf(ReplayStorageError);
    expect(f.dir.files.get(index)).toEqual(previous);
    expect(f.dir.files.get(f.storage.getReplayFileName(f.entry))).toEqual(old);
    expect(f.dir.deleted).toEqual([f.storage.getReplayFileName({ ...f.entry, name: "New" })]);
    expect(await f.storage.getManifestExact()).toEqual([f.entry]);
});

test("persistent malformed Keep verification retains original and copied files without deleting or regenerating index", async () => {
    const f = await fixture(), index = ReplayStorageFileSystem.manifestFileName;
    const source = f.storage.getReplayFileName(f.entry);
    const dest = f.storage.getReplayFileName({ ...f.entry, name: "Renamed" });
    const old = f.dir.files.get(source)!.slice();
    f.dir.writeFilePreservingPrevious = async () => { f.dir.files.set(index, new TextEncoder().encode("{malformed")); };
    await expect(f.manager.keepReplay(f.id, "Renamed")).rejects.toMatchObject({ outcome: "rollback-uncertain" });
    expect(f.dir.files.get(source)).toEqual(old);
    expect(f.dir.files.get(dest)).toEqual(old);
    expect(f.dir.deleted).toEqual([]);
    expect(new TextDecoder().decode(f.dir.files.get(index)!)).toBe("{malformed");
});

test("missing prior replay row reserves its filename and identity before a new save", async () => {
    const f = await fixture();
    const oldRow = { ...f.entry, id: "stale-reservation", name: "New" };
    await f.storage.saveManifest([f.entry, oldRow]);
    const id = await f.manager.saveReplay(authoredReplay("New", 10), true);
    const rows = await f.storage.getManifestExact();
    expect(rows[0].id).toBe(id);
    expect(rows[0].name).toBe("New (2)");
    expect(rows.slice(1)).toEqual([f.entry, oldRow]);
    expect(await f.storage.hasReplayData(oldRow)).toBe(false);
    expect(await f.storage.hasReplayData(rows[0])).toBe(true);
});

test("Keep refuses aliased source rows and reserves missing destination rows", async () => {
    const f = await fixture();
    const alias = { ...f.entry, id: "alias" };
    await f.storage.saveManifest([f.entry, alias]);
    await expect(f.manager.keepReplay(f.id, "Renamed")).rejects.toBeInstanceOf(ReplayStorageError);
    expect(f.dir.deleted).toEqual([]);
    const reserved = { ...f.entry, id: "reserved", name: "Renamed" };
    await f.storage.saveManifest([f.entry, reserved]);
    await expect(f.manager.keepReplay(f.id, "Renamed")).rejects.toBeInstanceOf(ReplayExistsError);
    expect(await f.storage.getManifestExact()).toEqual([f.entry, reserved]);
    expect(f.dir.deleted).toEqual([]);
});

test("anomalous malformed retention index restores committed primary identities and stops further deletions", async () => {
    const f = await retentionFixture(), index = ReplayStorageFileSystem.manifestFileName;
    const write = f.dir.writeFilePreservingPrevious.bind(f.dir);
    let writes = 0;
    f.dir.writeFilePreservingPrevious = async file => {
        if (++writes === 2) { f.dir.files.set(index, new TextEncoder().encode("{malformed")); return; }
        return write(file);
    };
    // The malformed survivor write is anomalous. The subsequent
    // preserving write must restore the verified primary index.
    const id = await f.manager.saveReplay(authoredReplay(newSaveName, 90), true);
    const rows = await f.storage.getManifestExact();
    expect(rows[0].id).toBe(id);
    expect(rows.slice(1)).toEqual(f.rows);
    expect(f.dir.deleted).toEqual([f.storage.getReplayFileName(f.temporary.at(-1)!)]);
    expect(await f.storage.hasReplayData(f.entry)).toBe(true);
    expect(writes).toBe(3);
});

test("provider without exact reads or canonical keys refuses save before writing any bytes", async () => {
    for (const missing of ["read", "key"]) {
        const f = await fixture();
        const before = [...f.dir.files].map(([name, bytes]) => [name, bytes.slice()] as const);
        const storage = {
            getManifest: f.storage.getManifest.bind(f.storage),
            getManifestExact: missing === "read" ? undefined : f.storage.getManifestExact.bind(f.storage),
            getReplayStorageKey: missing === "key" ? undefined : f.storage.getReplayStorageKey.bind(f.storage),
            saveManifest: f.storage.saveManifest.bind(f.storage),
            getReplayData: f.storage.getReplayData.bind(f.storage),
            hasReplayData: f.storage.hasReplayData.bind(f.storage),
            saveReplayData: f.storage.saveReplayData.bind(f.storage),
            deleteReplayData: f.storage.deleteReplayData.bind(f.storage),
        };
        await expect(new ReplayManager(storage).saveReplay(authoredReplay("New", 10), true)).rejects.toBeInstanceOf(ReplayStorageError);
        expect([...f.dir.files]).toEqual(before);
        expect(f.dir.deleted).toEqual([]);
    }
});

test("persistent malformed secondary index and failed primary restore report uncertainty without further deletion", async () => {
    const f = await retentionFixture(), index = ReplayStorageFileSystem.manifestFileName;
    const oldest = f.temporary.at(-1)!, oldestFile = f.storage.getReplayFileName(oldest);
    const surviving = [...f.dir.files].filter(([name]) => name !== index && name !== oldestFile)
        .map(([name, bytes]) => [name, bytes.slice()] as const);
    const write = f.dir.writeFilePreservingPrevious.bind(f.dir);
    let writes = 0;
    f.dir.writeFilePreservingPrevious = async file => {
        if (++writes === 1) return write(file);
        f.dir.files.set(index, new TextEncoder().encode("{malformed"));
        throw new StorageQuotaError("Authored persistent secondary index failure");
    };
    const newRecording = authoredReplay(newSaveName, 90);
    const newFile = f.storage.getReplayFileName({ ...f.entry, name: newSaveName });
    await expect(f.manager.saveReplay(newRecording, true)).rejects.toBeInstanceOf(ReplaySaveRecoveryError);
    for (const [name, bytes] of surviving) expect(f.dir.files.get(name)).toEqual(bytes);
    expect(await f.dir.getRawFile(newFile)).toBe(newRecording.serialize());
    expect(f.dir.deleted).toEqual([oldestFile]);
    expect(new TextDecoder().decode(f.dir.files.get(index)!)).toBe("{malformed");
    expect(writes).toBe(3);
});

test("explicit Delete refuses either cross-keep alias ID without removing recording bytes or index rows", async () => {
    const f = await fixture();
    const id = await f.manager.saveReplay(authoredReplay("Collision", 10), false);
    const temporary = (await f.storage.getManifestExact()).find(row => row.id === id)!;
    const alias = { ...temporary, id: "kept-alias", name: "Unsaved_" + temporary.name, keep: true };
    expect(f.storage.getReplayStorageKey(temporary)).toBe(f.storage.getReplayStorageKey(alias));
    const rows = [temporary, alias, f.entry];
    await f.storage.saveManifest(rows);
    const before = [...f.dir.files].map(([name, bytes]) => [name, bytes.slice()] as const);
    expect(await f.storage.getReplayData(temporary)).toBe(await f.storage.getReplayData(alias));
    for (const row of [temporary, alias]) {
        await expect(f.manager.deleteReplay(row)).rejects.toBeInstanceOf(ReplayStorageError);
        expect([...f.dir.files]).toEqual(before);
        expect(await f.storage.getManifestExact()).toEqual(rows);
        expect(f.dir.deleted).toEqual([]);
    }
    expect((await f.manager.loadReplay(temporary)).finishedTick).toBe(10);
    expect((await f.manager.loadReplay(alias)).finishedTick).toBe(10);
});

test("explicit Delete refuses case-only alias IDs in the real case-insensitive filesystem path", async () => {
    const native = new StagedNativeDirectory();
    const original = { id: "original", name: "Original", keep: true, timestamp: 42 };
    const alias = { ...original, id: "alias", name: "original" };
    const rows = [original, alias];
    const index = new StagedNativeFile("_INDEX.JSON", JSON.stringify(rows));
    const storage = new ReplayStorageFileSystem(new RealFileSystemDir(native as unknown as FileSystemDirectoryHandle) as any);
    const record = new StagedNativeFile(storage.getReplayFileName(original), authoredReplay("Original", 1).serialize());
    // A stable timestamp on this one authored record, like a native file that has not changed.
    record.getFile = async () => new File([record.bytes.slice() as any], record.name, { lastModified: original.timestamp });
    native.files.set(index.name, index);
    native.files.set(record.name, record);
    const manager = new ReplayManager(storage);
    const originalIndex = index.bytes.slice(), originalRecord = record.bytes.slice();
    expect(storage.getReplayStorageKey(original)).toBe(storage.getReplayStorageKey(alias));
    // Native getFile returns a fresh File snapshot on each read; compare
    // stable metadata and the exact bytes rather than object identity.
    for (const row of rows) {
        const data: unknown = await storage.getReplayData(row);
        if (!(data instanceof File)) throw new Error("Expected native replay File snapshot");
        expect(data.name).toBe(record.name);
        expect(data.size).toBe(originalRecord.byteLength);
        expect(data.lastModified).toBe(original.timestamp);
        expect(new Uint8Array(await data.arrayBuffer())).toEqual(originalRecord);
    }
    for (const row of rows) {
        await expect(manager.deleteReplay(row)).rejects.toBeInstanceOf(ReplayStorageError);
        expect(native.removed).toEqual([]);
        expect(index.bytes).toEqual(originalIndex);
        expect(record.bytes).toEqual(originalRecord);
        expect(await storage.getManifestExact()).toEqual(rows);
    }
});

test("explicit Delete refuses malformed index without implicit repair or touching any recording", async () => {
    const f = await fixture(), index = ReplayStorageFileSystem.manifestFileName;
    f.dir.files.set(index, new TextEncoder().encode("{corrupt"));
    const before = [...f.dir.files].map(([name, bytes]) => [name, bytes.slice()] as const);
    await expect(f.manager.deleteReplay(f.entry)).rejects.toBeInstanceOf(Error);
    expect([...f.dir.files]).toEqual(before);
    expect(f.dir.deleted).toEqual([]);
});

test("explicit Delete without a canonical storage key refuses before any byte or index mutation", async () => {
    const f = await fixture(), before = [...f.dir.files].map(([name, bytes]) => [name, bytes.slice()] as const);
    const manager = new ReplayManager({
        getManifest: f.storage.getManifest.bind(f.storage),
        getManifestExact: f.storage.getManifestExact.bind(f.storage),
        saveManifest: f.storage.saveManifest.bind(f.storage),
        getReplayData: f.storage.getReplayData.bind(f.storage),
        hasReplayData: f.storage.hasReplayData.bind(f.storage),
        saveReplayData: f.storage.saveReplayData.bind(f.storage),
        deleteReplayData: f.storage.deleteReplayData.bind(f.storage),
    });
    await expect(manager.deleteReplay(f.entry)).rejects.toBeInstanceOf(ReplayStorageError);
    expect([...f.dir.files]).toEqual(before);
    expect(f.dir.deleted).toEqual([]);
});
