import { gamePathKey, gamePathLeaf, normalizeGamePath, tryNormalizeGamePath } from "@/engine/GamePath";
import { VirtualFile } from "@/data/vfs/VirtualFile";

/**
 * A game directory that is served over HTTP rather than stored locally.
 *
 * A browser's origin private file system holds roughly a gigabyte, which is
 * well short of a real Red Alert 2 or Yuri's Revenge installation: Mental
 * Omega's archives alone are several gigabytes. The archives therefore have
 * to stay where they are and be read over the network.
 *
 * The reader fetches a file whole, so the archive is read into memory before
 * it is parsed, exactly as it would be from the local file system.
 */
export class HttpDirectory {
    private readonly baseUrl: string;
    private readonly fileNames: readonly string[];
    /** The name this directory is mounted under. */
    readonly name: string;

    constructor(baseUrl: string, fileNames: readonly string[], name = "http") {
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
        this.fileNames = fileNames;
        this.name = name;
    }

    /**
     * The names this directory holds.
     *
     * The file system layer works with the leaf name, because a directory is
     * flat as far as the archive search is concerned. A served installation
     * may hold the files in subdirectories, so the leaf is what is reported.
     */
    getEntries(): string[] {
        return this.fileNames.map((name) => name.slice(name.lastIndexOf("/") + 1));
    }

    /** The names this directory holds, as the file system layer expects. */
    async listEntries(): Promise<string[]> {
        return this.getEntries();
    }

    /**
     * The paths of the files this directory holds.
     *
     * A served installation keeps its own layout, and a loose file may live
     * in a subdirectory, so the path inside it is reported.
     */
    getEntryPaths(): string[] {
        return [...this.fileNames];
    }

    /** Whether the directory holds an entry with this name. */
    async containsEntry(entryName: string): Promise<boolean> {
        return this.has(entryName);
    }

    private resolveEntry(name: string): string | undefined {
        const normalized = tryNormalizeGamePath(name);
        if (!normalized) return undefined;
        const key = gamePathKey(normalized);
        const exact = this.fileNames.filter(candidate => {
            const path = tryNormalizeGamePath(candidate);
            return path !== undefined && gamePathKey(path) === key;
        });
        if (exact.length) return exact.length === 1 ? exact[0] : undefined;
        // A catalog specifies the complete path. Never turn a missing or
        // misspelled catalog path into another map that happens to share a
        // filename. Old root MIX lookups can still use an unambiguous leaf.
        if (normalized.includes("/")) return undefined;
        const leaves = this.fileNames.filter(candidate => {
            const path = tryNormalizeGamePath(candidate);
            return path !== undefined && gamePathKey(gamePathLeaf(path)) === key;
        });
        return leaves.length === 1 ? leaves[0] : undefined;
    }

    has(name: string): boolean {
        return this.resolveEntry(name) !== undefined;
    }

    private requireEntry(name: string): string {
        const match = this.resolveEntry(name);
        if (match === undefined) {
            const error = new Error(`"${name}" is absent or ambiguous in the served directory`);
            error.name = "HttpFileNotFoundError";
            throw error;
        }
        return match;
    }

    /**
     * The address a file is served from.
     *
     * A served installation keeps its own layout, so the path of the file
     * inside it is used.
     */
    urlFor(name: string): string {
        const relative = normalizeGamePath(this.requireEntry(name));
        const encoded = relative.split("/").map(encodeURIComponent).join("/");
        return `${this.baseUrl}/${encoded}`;
    }

    /**
     * Read a file as the browser's own file object.
     *
     * The integrity check needs the bytes of the file, which the served
     * copy has just as much as the local one.
     */
    async getRawFile(name: string): Promise<File> {
        const response = await this.fetchEntry(this.requireEntry(name));
        // Keep this as a Blob part: a BufferSource part takes a byte snapshot.
        // Preserve the requested leaf and default File type, not HTTP MIME.
        // Bun forwards a single Response Blob's HTTP type even with type: "".
        // The empty part avoids that single-part shortcut without exporting bytes.
        return new File([await response.blob(), ""], gamePathLeaf(name), { type: "" });
    }

    /**
     * Open a file.
     *
     * This is the name the file system layer uses.
     */
    async openFile(name: string): Promise<VirtualFile> {
        return this.readFile(name);
    }

    /**
     * Read a file.
     *
     * The bytes are read whole, because the archive parser needs random
     * access to them.
     */
    async readFile(name: string): Promise<VirtualFile> {
        const entry = this.requireEntry(name);
        const response = await this.fetchEntry(entry);
        const bytes = new Uint8Array(await response.arrayBuffer());
        return VirtualFile.fromBytes(bytes, gamePathLeaf(entry));
    }

    private async fetchEntry(entry: string): Promise<Response> {
        const response = await fetch(this.urlFor(entry));
        if (!response.ok) {
            throw new Error(`Could not read "${entry}" from ${this.baseUrl}: ${response.status}`);
        }
        return response;
    }

    /** The path of a file inside this directory. */
    static normalize(name: string): string {
        return normalizeGamePath(name);
    }
}
