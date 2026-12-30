import { Replay } from "../network/gamestate/Replay";
import { ReplayExistsError } from "./replay/ReplayExistsError";
import { ReplayStorageError } from "./replay/ReplayStorageError";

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
    getManifest(forceRefresh?: boolean): Promise<ReplayManifestEntry[]>;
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
            let counter = 1;
            while (await this.storage.hasReplayData(entry)) {
                if (counter > 1) {
                    entry.name = entry.name.replace(/ \(\d+\)$/, "");
                }
                entry.name += ` (${++counter})`;
            }
            let manifest = await this.loadList();
            const temporaryReplays = manifest.filter((entry) => !entry.keep);
            if (temporaryReplays.length > 50) {
                for (const oldReplay of temporaryReplays.slice(50)) {
                    await this.storage.deleteReplayData(oldReplay);
                    manifest.splice(manifest.indexOf(oldReplay), 1);
                }
            }
            manifest.unshift(entry);
            await this.storage.saveReplayData(entry, serializedData);
            await this.storage.saveManifest(manifest);
            return id;
        });
    }
    async keepReplay(replayId: string, newName: string): Promise<void> {
        return this.mutate(async () => {
            const manifest = await this.loadList();
            const existingEntry = manifest.find((entry) => entry.id === replayId);
            if (existingEntry) {
                const updatedEntry: ReplayManifestEntry = {
                    ...existingEntry,
                    name: Replay.sanitizeFileName(newName),
                    keep: true,
                };
                if (await this.storage.hasReplayData(updatedEntry)) {
                    throw new ReplayExistsError(`A replay with name "${updatedEntry.name}" already exists`);
                }
                const replayData = await this.storage.getReplayData(existingEntry);
                const dataString = typeof replayData === "string"
                    ? replayData
                    : await replayData.text();
                const nextManifest = manifest.map(entry => entry === existingEntry ? updatedEntry : entry);
                const sameManifest = (current: ReplayManifestEntry[], expected: ReplayManifestEntry[]) =>
                    JSON.stringify(current) === JSON.stringify(expected);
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
                    if (!sameManifest(await this.loadList(), nextManifest)) {
                        throw new ReplayStorageError("The updated replay index could not be verified.");
                    }
                }
                catch (error) {
                    try {
                        // The filesystem can fail after replacing the index.
                        // Restore the original index before removing a copy,
                        // and never remove anything if restoration is uncertain.
                        if (manifestWriteStarted && !sameManifest(await this.loadList(), manifest)) {
                            await this.storage.saveManifest(manifest);
                        }
                        if (!sameManifest(await this.loadList(), manifest)) {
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
                        throw new ReplayStorageError(
                            "The original replay file was kept, but the rename could not be fully rolled back. Refresh the replay list before trying again.",
                            { cause: error as Error });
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
                    throw new ReplayStorageError(
                        "The replay was saved under its new name, but removal of the old copy could not be confirmed. Refresh the replay list.",
                        { cause: error as Error });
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
            const manifest = await this.loadList();
            const matching = manifest.filter(candidate => candidate.id === requested.id);
            const current = matching[0];
            if (matching.length !== 1 || !current || current.name !== requested.name ||
                current.keep !== requested.keep || current.timestamp !== requested.timestamp) {
                throw new ReplayStorageError("Replay changed or no longer exists; refresh the replay list before deleting.");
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
