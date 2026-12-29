import { describe, expect, test } from "bun:test";
import { MemArchive } from "../../data/vfs/MemArchive";
import { VirtualFile } from "../../data/vfs/VirtualFile";
import { VirtualFileSystem } from "../../data/vfs/VirtualFileSystem";
import { refreshShellCssAssets } from "../../engine/gameRes/ShellCssAssets";

const quiet = {info() {}, warn() {}, error() {}};
const img = "shape.shp", pal = "colors.pal";
const bindings = {"--art": img};
const deps = [img, pal];
const urlOf = (css: string) => css.slice(5, -2);
function target() {
    const props = new Map<string, string>();
    return {
        props,
        style: {
            setProperty(k: string, v: string | null) { props.set(k, v ?? ""); },
            removeProperty(k: string) { const old = props.get(k); props.delete(k); return old ?? ""; },
        },
    };
}
function files(entries: Array<[string, number]>) {
    const archive = new MemArchive();
    for (const [name, byte] of entries)
        archive.addFile(VirtualFile.fromBytes(Uint8Array.of(byte), name));
    return archive;
}

describe("shell CSS tracks image and palette sources together", () => {
    test("palette-only overlay updates the blob, unrelated mount reuses it, removal restores and stale URLs disappear", async () => {
        const vfs = new VirtualFileSystem(undefined, quiet);
        const root = target();
        let renders = 0;
        const draw = () => refreshShellCssAssets(root, vfs, deps, bindings, async () => {
            renders++;
            if (!deps.every(path => vfs.fileExists(path))) return new Map();
            const pair = deps.map(key => vfs.openFile(key).getBytes()[0]).join(":");
            return new Map([[img, new Blob([pair])]]);
        });
        const read = () => fetch(urlOf(root.props.get("--art")!)).then(r => r.text());
        vfs.addArchive(files([[img, 1], [pal, 9]]), "retail.mix");
        await draw();
        const initial = root.props.get("--art")!;
        expect(await read()).toBe("1:9");
        vfs.addArchive(new MemArchive(), "unrelated.mix", {priority: 200});
        await draw();
        expect(root.props.get("--art")).toBe(initial);
        expect(renders).toBe(1);
        vfs.addArchive(files([[pal, 7]]), "overlay.mix", {priority: 100});
        await draw();
        expect(await read()).toBe("1:7");
        expect(root.props.get("--art")).not.toBe(initial);
        await expect(fetch(urlOf(initial))).rejects.toThrow();
        vfs.removeArchive("overlay.mix");
        await draw();
        expect(await read()).toBe("1:9");
        const restored = root.props.get("--art")!;
        vfs.removeArchive("retail.mix");
        await draw();
        expect(root.props.has("--art")).toBe(false);
        await expect(fetch(urlOf(restored))).rejects.toThrow();
        expect(renders).toBe(4);
    });

    test("equal per-VFS mount IDs do not cross profiles; a late render cannot override a newer request", async () => {
        const a = new VirtualFileSystem(undefined, quiet), b = new VirtualFileSystem(undefined, quiet);
        const root = target();
        a.addArchive(files([[img, 1]]), "base.mix");
        b.addArchive(files([[img, 2]]), "base.mix");
        let start!: () => void, finish!: () => void;
        const ready = new Promise<void>(r => start = r), release = new Promise<void>(r => finish = r);
        const left = () => refreshShellCssAssets(root, a, deps, bindings, async () => new Map([[img, new Blob(["A"])]]));
        await left();
        const leftUrl = root.props.get("--art");
        const pending = refreshShellCssAssets(root, b, deps, bindings, async () => {
            start(); await release; return new Map([[img, new Blob(["B"])]]);
        });
        await ready; await left(); finish(); await pending;
        expect(root.props.get("--art")).toBe(leftUrl);
        await refreshShellCssAssets(root, b, deps, bindings, async () => new Map([[img, new Blob(["B"])]]));
        expect(await fetch(urlOf(root.props.get("--art")!)).then(r => r.text())).toBe("B");
    });
});
