import { gamePathKey, normalizeGamePath } from "@/engine/GamePath";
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

    has(name: string): boolean {
        const leaf = name.slice(name.lastIndexOf("/") + 1);
        return this.fileNames.some((candidate) =>
            gamePathKey(candidate.slice(candidate.lastIndexOf("/") + 1)) === gamePathKey(leaf));
    }

    /**
     * The address a file is served from.
     *
     * A served installation keeps its own layout, so the path of the file
     * inside it is used.
     */
    urlFor(name: string): string {
        const leaf = name.slice(name.lastIndexOf("/") + 1);
        const match = this.fileNames.find((candidate) =>
            gamePathKey(candidate.slice(candidate.lastIndexOf("/") + 1)) === gamePathKey(leaf));
        const relative = match ?? leaf;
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
        const virtualFile = await this.openFile(name);
        return new File(
            [virtualFile.getBytes() as unknown as BlobPart],
            name.slice(name.lastIndexOf("/") + 1),
        );
    }

    /**
     * Open a file.
     *
     * This is the name the file system layer uses.
     */
    async openFile(name: string): Promise<VirtualFile> {
        if (!this.has(name)) {
            const error = new Error(`"${name}" is not served from ${this.baseUrl}`);
            error.name = "HttpFileNotFoundError";
            throw error;
        }
        return this.readFile(name);
    }

    /**
     * Read a file.
     *
     * The bytes are read whole, because the archive parser needs random
     * access to them.
     */
    async readFile(name: string): Promise<VirtualFile> {
        const leaf = name.slice(name.lastIndexOf("/") + 1);
        const response = await fetch(this.urlFor(leaf));
        if (!response.ok) {
            throw new Error(`Could not read "${leaf}" from ${this.baseUrl}: ${response.status}`);
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        return VirtualFile.fromBytes(bytes, leaf);
    }

    /** The path of a file inside this directory. */
    static normalize(name: string): string {
        return normalizeGamePath(name);
    }
}
