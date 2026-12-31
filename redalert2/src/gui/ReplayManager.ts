import { Replay } from "../network/gamestate/Replay";
import { ReplayExistsError } from "./replay/ReplayExistsError";
import { ReplayKeepRecoveryError, ReplaySaveRecoveryError, ReplayStorageError } from "./replay/ReplayStorageError";

function generateId(): string {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}
interface ReplayManifestEntry {
    id: string;
    name: string;
    keep: boolean;
    timestamp: number;
}
interface ReplayStorage {
    readonly supportsSafeManifestReplacement?: boolean;
    getReplayStorageKey?(entry: ReplayManifestEntry): string;
    getManifest(forceRefresh?: boolean): Promise<ReplayManifestEntry[]>;
    getManifestExact?(): Promise<ReplayManifestEntry[]>;
    getReplayData(entry: ReplayManifestEntry): Promise<string | Blob>;
    hasReplayData(entry: ReplayManifestEntry): Promise<boolean>;
    saveReplayData(entry: ReplayManifestEntry, data: string): Promise<void>;
    deleteReplayData(entry: ReplayManifestEntry): Promise<void>;
    saveManifest(manifest: ReplayManifestEntry[]): Promise<void>;
}
export class ReplayManager {
    private storage: ReplayStorage;
    // A mission-start autosave can overlap another save or background cleanup.
    // Serialize manifest mutations, but capture replay bytes at invocation.
    private mutationQueue: Promise<void> = Promise.resolve();
    private mutate<T>(operation: () => Promise<T>): Promise<T> {
        const result = this.mutationQueue.then(operation, operation);
        this.mutationQueue = result.then(() => undefined, () => undefined);
        return result;
    }
    constructor(storage: ReplayStorage) {
        this.storage = storage;
    }
    async loadList(forceRefresh: boolean = false): Promise<ReplayManifestEntry[]> {
        // A force-refresh may rebuild and write the manifest itself.
        return forceRefresh ? this.mutate(() => this.storage.getManifest(true))
            : this.storage.getManifest(false);
    }
    async loadListExact(): Promise<ReplayManifestEntry[]> {
        // Automatic resume must inspect the existing IDs without rebuilding
        // the index or racing a queued manifest mutation.
        return this.mutate(() => this.readManifestExact());
    }
    async loadSerializedReplay(entry: ReplayManifestEntry): Promise<string | Blob> {
        return await this.storage.getReplayData(entry);
    }
    async loadReplay(entry: ReplayManifestEntry): Promise<Replay> {
        const serializedData = await this.loadSerializedReplay(entry);
        const replay = new Replay();
        const dataString = typeof serializedData === "string"
            ? serializedData
            : await serializedData.text();
        replay.unserialize(dataString, entry);
        return replay;
    }
    async saveReplay(replay: Replay, keep: boolean = false): Promise<string> {
        const name = replay.name;
        if (!name) {
            throw new Error("Replay is not initialized");
        }
        const id = generateId();
        const serializedData = replay.serialize();
        let entry: ReplayManifestEntry = {
            id,
            name,
            keep,
            timestamp: replay.timestamp
        };
        return this.mutate(async () => {
            const manifest = await this.readManifestExact();
            const key = this.storage.getReplayStorageKey;
            if (!key) throw new ReplayStorageError("Replay storage does not support safe filename reservations.");
            if (manifest.some(row => row.id === id)) throw new ReplayStorageError("Replay ID already exists.");
            const reserved = new Set(manifest.map(row => key.call(this.storage, row)));
            const attempted = new Set<string>();
            let counter = 1;
            while (reserved.has(key.call(this.storage, entry)) || await this.storage.hasReplayData(entry)) {
                const currentKey = key.call(this.storage, entry);
                if (attempted.has(currentKey)) throw new ReplayStorageError("Replay storage cannot allocate a distinct filename.");
                attempted.add(currentKey);
                if (counter > 1) {
                    entry.name = entry.name.replace(/ \(\d+\)$/, "");
                }
                entry.name += ` (${++counter})`;
            }
            const committedManifest = [entry, ...manifest];
            let manifestWriteStarted = false;
            try {
                // Keep every old recording and ID until both the new bytes
                // and the index containing ALL prior rows are committed.
                await this.storage.saveReplayData(entry, serializedData);
                if (await this.readReplayString(entry) !== serializedData) {
                    throw new ReplayStorageError("The new recording could not be verified.");
                }
                manifestWriteStarted = true;
                await this.storage.saveManifest(committedManifest);
                if (!await this.hasExactManifest(committedManifest)) {
                    throw new ReplayStorageError("The updated replay index could not be verified.");
                }
            }
            catch (error) {
                try {
                    if (manifestWriteStarted) await this.restoreVerifiedManifest(manifest);
                    if (!await this.hasExactManifest(manifest)) {
                        throw new ReplayStorageError("The original replay index could not be verified.");
                    }
                    // Admission proved this destination absent. Do not remove
                    // it unless its exact bytes identify our new recording.
                    if (await this.storage.hasReplayData(entry)) {
                        if (await this.readReplayString(entry) !== serializedData) {
                            throw new ReplayStorageError("The new recording could not be identified safely.");
                        }
                        await this.storage.deleteReplayData(entry);
                    }
                }
                catch {
                    throw new ReplaySaveRecoveryError(error as Error);
                }
                throw error;
            }
            // Retention cannot turn an already-committed save into a failed
            // one. Only opt-in preserving storages can update the index again.
            try {
                await this.pruneTemporaryReplays(committedManifest);
            }
            catch (error) {
                // The primary bytes were committed, but an anomalous retention
                // provider may have made the index unverifiable. Do not report
                // a successful save in that case or attempt any more deletions.
                if (error instanceof ReplaySaveRecoveryError) throw error;
                console.warn("[ReplayManager] Save committed; temporary replay retention needs recovery.", error);
            }
            return id;
        });
    }
    private async readReplayString(entry: ReplayManifestEntry): Promise<string> {
        const data = await this.storage.getReplayData(entry);
        return typeof data === "string" ? data : await data.text();
    }
    private async readManifestExact(): Promise<ReplayManifestEntry[]> {
        if (!this.storage.getManifestExact) throw new ReplayStorageError("Replay storage does not support non-repair index reads.");
        const rows = await this.storage.getManifestExact();
        if (!Array.isArray(rows) || rows.some(row => !row || typeof row.id !== "string" ||
            !row.id || typeof row.name !== "string" || !row.name || typeof row.keep !== "boolean" ||
            typeof row.timestamp !== "number" || !Number.isFinite(row.timestamp)) ||
            new Set(rows.map(row => row.id)).size !== rows.length) {
            throw new ReplayStorageError("The replay index is invalid; recovery is required.");
        }
        return rows;
    }
    private async hasExactManifest(expected: ReplayManifestEntry[]): Promise<boolean> {
        try {
            return JSON.stringify(await this.readManifestExact()) === JSON.stringify(expected);
        }
        catch { return false; }
    }
    private async restoreVerifiedManifest(expected: ReplayManifestEntry[]): Promise<void> {
        if (await this.hasExactManifest(expected)) return;
        try { await this.storage.saveManifest(expected); }
        catch { /* A provider may throw after committing; verify readback. */ }
        if (!await this.hasExactManifest(expected)) {
            throw new ReplayStorageError("The replay index could not be restored and verified.");
        }
    }
    private async pruneTemporaryReplays(committedManifest: ReplayManifestEntry[]): Promise<void> {
        const temporary = committedManifest.filter(row => !row.keep);
        if (temporary.length <= 50 || this.storage.supportsSafeManifestReplacement !== true ||
            !this.storage.getReplayStorageKey) return;
        // Storage paths can alias even under different IDs. Never prune a
        // recording if another row references the same exact storage key.
        const storageKeys = new Map(committedManifest.map(row => [row, this.storage.getReplayStorageKey!(row)]));
        const removed = new Set<ReplayManifestEntry>();
        for (const row of temporary.slice(50)) {
            if (committedManifest.some(other => other !== row &&
                (other.id === row.id || storageKeys.get(other) === storageKeys.get(row)))) continue;
            try {
                await this.storage.deleteReplayData(row);
            }
            catch (error) {
                console.warn("[ReplayManager] Temporary replay removal could not be confirmed.", error);
            }
            // A provider can fail before or after removal. Keep the manifest
            // row unless exact path absence is confirmed.
            try {
                if (!await this.storage.hasReplayData(row)) removed.add(row);
            }
            catch (error) {
                console.warn("[ReplayManager] Temporary replay removal could not be verified.", error);
            }
        }
        if (!removed.size) return;
        const survivors = committedManifest.filter(row => !removed.has(row));
        // Only a preserving index write is admitted here. On a compliant
        // provider an index failure leaves the prior committed index intact,
        // so a later force-refresh can remove missing temporary rows without
        // losing surviving IDs. Never delete any additional files here.
        try {
            await this.restoreVerifiedManifest(survivors);
        }
        catch (error) {
            // A provider that did not preserve the committed index cannot
            // justify any more deletions. Attempt exact primary restoration.
            try {
                await this.restoreVerifiedManifest(committedManifest);
            }
            catch (restoreError) {
                throw new ReplaySaveRecoveryError(restoreError as Error);
            }
            throw error;
        }
    }
    async keepReplay(replayId: string, newName: string): Promise<void> {
        return this.mutate(async () => {
            const manifest = await this.readManifestExact();
            const existingEntry = manifest.find((entry) => entry.id === replayId);
            if (existingEntry) {
                const key = this.storage.getReplayStorageKey;
                if (!key) throw new ReplayStorageError("Replay storage does not support safe filename reservations.");
                const existingKey = key.call(this.storage, existingEntry);
                if (manifest.some(row => row !== existingEntry && key.call(this.storage, row) === existingKey)) {
                    throw new ReplayStorageError("The replay shares its storage filename with another index entry.");
                }
                const updatedEntry: ReplayManifestEntry = {
                    ...existingEntry,
                    name: Replay.sanitizeFileName(newName),
                    keep: true,
                };
                if (manifest.some(row => key.call(this.storage, row) === key.call(this.storage, updatedEntry)) ||
                    await this.storage.hasReplayData(updatedEntry)) {
                    throw new ReplayExistsError(`A replay with name "${updatedEntry.name}" already exists`);
                }
                const replayData = await this.storage.getReplayData(existingEntry);
                const dataString = typeof replayData === "string"
                    ? replayData
                    : await replayData.text();
                const nextManifest = manifest.map(entry => entry === existingEntry ? updatedEntry : entry);
                const readDestination = async () => {
                    const data = await this.storage.getReplayData(updatedEntry);
                    return typeof data === "string" ? data : await data.text();
                };
                let manifestWriteStarted = false;
                try {
                    // Keep the only existing recording until both the new
                    // bytes and their index entry have been verified.
                    await this.storage.saveReplayData(updatedEntry, dataString);
                    if (await readDestination() !== dataString) {
                        throw new ReplayStorageError("The copied replay could not be verified.");
                    }
                    manifestWriteStarted = true;
                    await this.storage.saveManifest(nextManifest);
                    if (!await this.hasExactManifest(nextManifest)) {
                        throw new ReplayStorageError("The updated replay index could not be verified.");
                    }
                }
                catch (error) {
                    try {
                        // The filesystem can fail after replacing the index.
                        // Restore the original index before removing a copy,
                        // and never remove anything if restoration is uncertain.
                        if (manifestWriteStarted) await this.restoreVerifiedManifest(manifest);
                        if (!await this.hasExactManifest(manifest)) {
                            throw new ReplayStorageError("The original replay index could not be verified.");
                        }
                        // The destination was absent on admission. Only remove
                        // a byte-identical copy made by this serialized mutation.
                        if (await this.storage.hasReplayData(updatedEntry)) {
                            if (await readDestination() !== dataString) {
                                throw new ReplayStorageError("The destination replay could not be identified safely.");
                            }
                            await this.storage.deleteReplayData(updatedEntry);
                        }
                    }
                    catch {
                        throw new ReplayKeepRecoveryError("rollback-uncertain", error as Error);
                    }
                    throw error;
                }
                try {
                    await this.storage.deleteReplayData(existingEntry);
                }
                catch (error) {
                    // The new index and recording are already verified. Do
                    // not undo them when removing the old copy fails (the
                    // removal itself may even have succeeded before throwing).
                    throw new ReplayKeepRecoveryError("saved-cleanup-uncertain", error as Error);
                }
            }
        });
    }
    async deleteReplay(entry: ReplayManifestEntry): Promise<void> {
        // The filesystem storage derives its path from name and keep. Capture
        // the requested row before queueing, and verify it against the actual
        // manifest inside the serialized mutation, before touching any bytes.
        const requested = { ...entry };
        return this.mutate(async () => {
            const manifest = await this.readManifestExact();
            const matching = manifest.filter(candidate => candidate.id === requested.id);
            const current = matching[0];
            if (matching.length !== 1 || !current || current.name !== requested.name ||
                current.keep !== requested.keep || current.timestamp !== requested.timestamp) {
                throw new ReplayStorageError("Replay changed or no longer exists; refresh the replay list before deleting.");
            }
            const key = this.storage.getReplayStorageKey;
            if (!key) throw new ReplayStorageError("Replay storage does not support safe filename reservations.");
            const currentKey = key.call(this.storage, current);
            if (manifest.some(other => other.id !== current.id &&
                key.call(this.storage, other) === currentKey)) {
                // Distinct legacy index IDs can name the same recording.
                // Neither deleting shared bytes nor silently deleting one
                // index row is the explicitly requested recording deletion.
                throw new ReplayStorageError("The replay shares its storage filename with another index entry.");
            }
            await this.storage.deleteReplayData(current);
            manifest.splice(manifest.indexOf(current), 1);
            await this.storage.saveManifest(manifest);
        });
    }
    async importReplay(file: File): Promise<Replay> {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const fileName = file.name.replace(Replay.extension, "");
                    const replay = new Replay();
                    replay.unserialize(event.target?.result as string, {
                        name: fileName,
                        timestamp: file.lastModified,
                    });
                    await this.saveReplay(replay, true);
                    resolve(replay);
                }
                catch (error) {
                    reject(error);
                }
            };
            reader.onerror = () => {
                reject(reader.error);
            };
            reader.readAsText(file, "utf-8");
        });
    }
}
