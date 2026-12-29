import { describe, expect, test } from "bun:test";
import { DataStream } from "@/data/DataStream";
import { MixEntry } from "@/data/MixEntry";
import { MixFile } from "@/data/MixFile";

function mixEntries(entries: Array<[string, Uint8Array]>): Uint8Array {
    const indexSize = 6 + entries.length * 12;
    const bytes = new Uint8Array(indexSize + entries.reduce((sum, [, data]) => sum + data.length, 0));
    const header = new DataView(bytes.buffer);
    header.setUint16(0, entries.length, true);
    let offset = 0;
    entries.forEach(([name, data], i) => {
        header.setUint32(6 + 12 * i, MixEntry.hashFilename(name), true);
        header.setUint32(10 + 12 * i, offset, true);
        header.setUint32(14 + 12 * i, data.length, true);
        bytes.set(data, indexSize + offset);
        offset += data.length;
    });
    return bytes;
}
describe("bounded nested MIX backing storage", () => {
    test("nested reads retain one parent backing, independent cursors and bounded exported bytes", () => {
        const parentBytes = mixEntries([
            ["inner.mix", mixEntries([["first.dat", new Uint8Array([1, 2, 3, 4])], ["second.dat", new Uint8Array([8, 9])]])],
            ["tail.dat", new Uint8Array([99])],
        ]);
        // Capture original backing before parse so the test catches trims of
        // the internal range (not merely a new view pointing at a later copy).
        const parent = new MixFile(new DataStream(parentBytes));
        const innerStream = parent.openFile("inner.mix").stream;
        const originalOffset = innerStream.byteOffset;
        const child = new MixFile(innerStream, { strictIndex: true });
        const first = child.openFile("first.dat");
        const other = child.openFileByHash(MixEntry.hashFilename("first.dat"), "alias.dat");
        expect(originalOffset).toBeGreaterThan(0);
        expect(innerStream.byteOffset).toBe(originalOffset);
        expect(innerStream.dataView.buffer).toBe(parentBytes.buffer);
        expect(first.stream.dataView.buffer).toBe(parentBytes.buffer);
        expect(other.stream.position).toBe(0);
        expect(first.stream.readUint8()).toBe(1);
        expect(first.stream.readUint8Array(3)).toEqual(new Uint8Array([2, 3, 4]));
        expect(first.stream.dataView.buffer).toBe(parentBytes.buffer);
        expect(other.stream.position).toBe(0);
        expect(() => first.stream.readUint8()).toThrow();
        expect(() => first.stream.readUint8Array(1)).toThrow();
        expect(() => first.stream.mapUint8Array(1)).toThrow();
        // Explicit getBytes retains the old detached export semantics.
        const exported = other.getBytes();
        expect(exported.byteLength).toBe(4);
        expect(exported.buffer).not.toBe(parentBytes.buffer);
        exported[0] = 42;
        expect(child.openFile("first.dat").getBytes()).toEqual(new Uint8Array([1, 2, 3, 4]));
        expect(child.openFile("second.dat").getBytes()).toEqual(new Uint8Array([8, 9]));
        expect(parent.openFile("tail.dat").getBytes()).toEqual(new Uint8Array([99]));
    });
    test("array reads use logical member offsets without trimming or mutating the enclosing archive", () => {
        const backing = new Uint8Array([99, 1, 2, 3, 4, 98]);
        const stream = DataStream.fromArchiveView(new DataView(backing.buffer, 1, 4));
        expect(stream.readUint16Array(1, DataStream.BIG_ENDIAN)).toEqual(new Uint16Array([0x0102]));
        expect(stream.readUint16Array(1, DataStream.LITTLE_ENDIAN)).toEqual(new Uint16Array([0x0403]));
        expect(stream.dataView.buffer).toBe(backing.buffer);
        expect(backing).toEqual(new Uint8Array([99, 1, 2, 3, 4, 98]));
        expect(() => stream.archiveView(3, 2)).toThrow();
        expect(() => stream.archiveView(-1, 1)).toThrow();
        expect(() => stream.readUint16Array(1)).toThrow();
    });
    test("corrupt nested entry cannot address adjacent parent files", () => {
        const nested = mixEntries([["child.dat", new Uint8Array([1])]]);
        new DataView(nested.buffer).setUint32(14, 2, true);
        const outer = new MixFile(new DataStream(mixEntries([["inner.mix", nested], ["tail.dat", new Uint8Array([9])]])));
        const inner = new MixFile(outer.openFile("inner.mix").stream);
        expect(() => inner.openFile("child.dat")).toThrow();
        expect(() => inner.openFileByHash(MixEntry.hashFilename("child.dat"), "alias")).toThrow();
    });
});
