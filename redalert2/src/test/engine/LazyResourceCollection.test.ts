import { describe, expect, test } from "bun:test";
import { DataStream } from "../../data/DataStream";
import { Palette } from "../../data/Palette";
import { ShpFile } from "../../data/ShpFile";
import { MemArchive } from "../../data/vfs/MemArchive";
import { VirtualFile } from "../../data/vfs/VirtualFile";
import { VirtualFileSystem, type Archive } from "../../data/vfs/VirtualFileSystem";
import { LazyResourceCollection } from "../../engine/LazyResourceCollection";

const quiet = { info() {}, warn() {}, error() {} };
const img = "mnscrnl.shp";
const pal = "sdbtnanm.pal";

// Authored one-pixel SHP/PAL fixtures (no game or mod redistribution).
function shell(index: number, rgb: [number, number, number]): MemArchive {
    const bytes = new Uint8Array(33);
    const header = new DataView(bytes.buffer);
    for (const pos of [2, 4, 6, 12, 14]) header.setUint16(pos, 1, true);
    header.setUint32(28, 32, true);
    bytes[32] = index;
    const colors = new Uint8Array(768);
    colors.set(rgb, index * 3);
    const archive = new MemArchive();
    archive.addFile(VirtualFile.fromBytes(bytes, img));
    archive.addFile(VirtualFile.fromBytes(colors, pal));
    return archive;
}

describe("lazy decoded resources honor changes in archive precedence", () => {
    test("early-decoded stock image plus late-loaded palette both use the winning overlay; uninstall restores stock", () => {
        const vfs = new VirtualFileSystem(undefined, quiet);
        vfs.addArchive(shell(1, [1, 2, 3]), "base.mix");
        const images = new LazyResourceCollection(file => new ShpFile(file));
        const palettes = new LazyResourceCollection(file => new Palette(file));
        images.setVfs(vfs);
        palettes.setVfs(vfs);
        function pixel(): number[] {
            const index = images.get(img)!.getImage(0).imageData[0];
            const { r, g, b } = palettes.get(pal)!.colors[index];
            return [index, r, g, b];
        }
        expect(images.get(img)!.getImage(0).imageData[0]).toBe(1);
        vfs.addArchive(shell(4, [6, 9, 15]), "expansion.mix", { priority: 100 });
        expect(pixel()).toEqual([4, 24, 36, 60]);
        vfs.removeArchive("expansion.mix");
        expect(pixel()).toEqual([1, 4, 8, 12]);
    });

    test("revisiting a previously decoded palette never reuses a consumed stream cursor", () => {
        const vfs = new VirtualFileSystem(undefined, quiet);
        const base = shell(1, [1, 2, 3]);
        vfs.addArchive(base, "base.mix");
        const palettes = new LazyResourceCollection(file => new Palette(file));
        palettes.setVfs(vfs);
        const value = () => palettes.get(pal)!.colors[1].g;
        expect(value()).toBe(8);
        vfs.addArchive(shell(1, [0, 0, 0]), "other.mix", { priority: 50 });
        expect(value()).toBe(0);
        vfs.removeArchive("other.mix");
        expect(value()).toBe(8);
        expect(base.openFile(pal).stream.position).toBe(0);
    });

    test("unrelated archive changes preserve object identity, without reopening or listing a hash-only archive", () => {
        const vfs = new VirtualFileSystem(undefined, quiet);
        const base = shell(1, [1, 2, 3]);
        let opens = 0;
        const archive: Archive = {
            containsFile: key => base.containsFile(key),
            openFile: key => { opens++; return base.openFile(key); },
            listFiles: () => { throw Error("Must not enumerate MIX members"); },
        };
        vfs.addArchive(archive, "base.mix");
        const images = new LazyResourceCollection(file => new ShpFile(file));
        images.setVfs(vfs);
        const before = images.get(img);
        vfs.addArchive(new MemArchive(), "empty.mix", { priority: 200 });
        expect(images.get(img)).toBe(before);
        expect(images.get(img)).toBe(before);
        expect(opens).toBe(1);
    });

    test("fresh readers share only a bounded member view without trimming a large MIX or changing the original cursor", () => {
        const storage = new Uint8Array([99, 98, 2, 3, 97]);
        const member = new VirtualFile(DataStream.fromArchiveView(new DataView(storage.buffer, 2, 2)), "member");
        member.stream.bigEndian();
        member.stream.seek(1);
        const fresh = member.freshReader();
        expect(fresh.stream.archiveView(0, 2).buffer).toBe(storage.buffer);
        expect(fresh.stream.readUint16()).toBe(0x0203);
        expect(() => fresh.stream.readUint8()).toThrow();
        expect(member.stream.position).toBe(1);
        expect(member.stream.archiveView(0, 2).buffer).toBe(storage.buffer);
    });

    test("unmount drops a missing resource; changing VFS handles equal generation numbers", () => {
        const left = new VirtualFileSystem(undefined, quiet), right = new VirtualFileSystem(undefined, quiet);
        left.addArchive(shell(1, [1, 2, 3]), "same.mix");
        right.addArchive(shell(2, [2, 2, 2]), "same.mix");
        expect(left.getContentGeneration()).toBe(right.getContentGeneration());
        const images = new LazyResourceCollection(file => new ShpFile(file));
        images.setVfs(left);
        expect(images.get(img)!.getImage(0).imageData[0]).toBe(1);
        images.setVfs(right);
        expect(images.get(img)!.getImage(0).imageData[0]).toBe(2);
        right.removeArchive("same.mix");
        expect(images.has(img)).toBe(false);
        expect(images.get(img)).toBeUndefined();
    });

    test("explicit injections survive unrelated mounts and are cleared normally", () => {
        const vfs = new VirtualFileSystem(undefined, quiet);
        const images = new LazyResourceCollection(file => new ShpFile(file));
        images.setVfs(vfs);
        const custom = new ShpFile(shell(9, [2, 2, 3]).openFile(img));
        images.set(img, custom);
        vfs.addArchive(shell(1, [1, 2, 3]), "base.mix");
        expect(images.get(img)).toBe(custom);
        images.clear(img);
        expect(images.get(img)!.getImage(0).imageData[0]).toBe(1);
    });
});
