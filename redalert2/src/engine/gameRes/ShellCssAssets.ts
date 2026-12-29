import type { VirtualFileSystem } from "../../data/vfs/VirtualFileSystem";

type CssTarget = { style: Pick<CSSStyleDeclaration, "setProperty" | "removeProperty"> };
type Applied = { vfs: VirtualFileSystem; sources: string; urls: Map<string, string> };
type Cache = { applied?: Applied; revision: number };
const cacheForRoot = new WeakMap<CssTarget, Cache>();

/**
 * A rendered CSS blob is a cache of both the image and its palette. Do not
 * regenerate it for unrelated mounts, leave an old URL when an asset disappears,
 * or let late asynchronous work from a superseded profile override its successor.
 */
export async function refreshShellCssAssets(
    root: CssTarget,
    vfs: VirtualFileSystem,
    dependencies: readonly string[],
    bindings: Readonly<Record<string, string>>,
    decode: () => Promise<Map<string, Blob>>,
): Promise<void> {
    const cache: Cache = cacheForRoot.get(root) ?? { revision: 0 };
    cacheForRoot.set(root, cache);
    const revision = ++cache.revision;
    const sources = dependencies.map(name => `${name}:${vfs.findFileSource(name)?.id ?? "-"}`).join("|");
    const previous = cache.applied;
    if (previous?.vfs === vfs && previous.sources === sources) return;

    const blobs = await decode();
    if (revision !== cache.revision) return;
    const urls = new Map<string, string>();
    for (const [property, filename] of Object.entries(bindings)) {
        const image = blobs.get(filename);
        if (image) {
            const url = URL.createObjectURL(image);
            urls.set(property, url);
            root.style.setProperty(property, `url("${url}")`);
        } else {
            root.style.removeProperty(property);
        }
    }
    for (const [property, url] of previous?.urls ?? []) {
        if (!(property in bindings)) root.style.removeProperty(property);
        URL.revokeObjectURL(url);
    }
    cache.applied = { vfs, sources, urls };
}
