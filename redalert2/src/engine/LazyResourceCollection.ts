import type { VirtualFileSystem } from "../data/vfs/VirtualFileSystem";
import type { VirtualFile } from "../data/vfs/VirtualFile";

interface Decoded<T> {
    resource: T;
    sourceId: number;
    generation: number;
}

export class LazyResourceCollection<T> {
    private injected = new Map<string, T>();
    private decoded = new Map<string, Decoded<T>>();
    private vfs?: VirtualFileSystem;

    constructor(private resourceFactory: (file: VirtualFile) => T) {}

    setVfs(vfs: VirtualFileSystem): void {
        // Mount IDs and generation numbers are local to one file system.
        if (vfs !== this.vfs) this.decoded.clear();
        this.vfs = vfs;
    }

    set(key: string, resource: T): void {
        this.decoded.delete(key);
        this.injected.set(key, resource);
    }

    has(key: string): boolean {
        if (this.injected.has(key)) return true;
        const previous = this.decoded.get(key);
        if (previous && previous.generation === this.vfs?.getContentGeneration()) return true;
        return this.vfs?.fileExists(key) ?? false;
    }

    get(key: string): T | undefined {
        if (this.injected.has(key)) return this.injected.get(key);
        const vfs = this.vfs;
        if (!vfs) return undefined;
        const generation = vfs.getContentGeneration();
        const previous = this.decoded.get(key);
        if (previous?.generation === generation) return previous.resource;
        const source = vfs.findFileSource(key);
        if (!source) {
            this.decoded.delete(key);
            return undefined;
        }
        if (previous && source.id === previous.sourceId) {
            // Unrelated archive change: this exact member and its decoded object are unchanged.
            previous.generation = generation;
            return previous.resource;
        }
        const file = source.archive.openFile(source.path);
        // MemArchive can return the same file after A -> B -> A. Give each decoder its
        // own stream position, over the original bounded bytes, without copying the asset.
        const resource = this.resourceFactory(file.freshReader());
        this.decoded.set(key, { resource, sourceId: source.id, generation });
        return resource;
    }

    clear(key?: string): void {
        if (key === undefined) {
            this.clearAll();
        } else {
            this.injected.delete(key);
            this.decoded.delete(key);
        }
    }

    clearAll(): void {
        this.injected.clear();
        this.decoded.clear();
    }
}
