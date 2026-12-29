import { expect, test } from "bun:test";
import { Crc32 } from "@/data/Crc32";
import { GameRes } from "@/engine/gameRes/GameRes";

const windowBytes = 1024 * 1024;

function fixture(size: number, inject?: { index: number, error?: Error, short?: boolean }) {
    const bytes = Uint8Array.from({ length: size }, (_, i) => (i * 37 + (i >>> 9)) & 255);
    const slices: number[][] = [], returnedLengths: number[] = [], opened: string[] = [];
    const file = new class extends File {
        override arrayBuffer(): Promise<ArrayBuffer> { throw Error("whole-file checksum read"); }
        override stream(): ReturnType<File["stream"]> { throw Error("unbounded whole-file stream"); }
        override slice(start: number, end: number): Blob {
            expect(returnedLengths).toHaveLength(slices.length);
            const index = slices.length;
            slices.push([start, end]);
            const blob = super.slice(start, end);
            const arrayBuffer = blob.arrayBuffer.bind(blob);
            blob.arrayBuffer = async () => {
                if (index === inject?.index && inject.error) throw inject.error;
                const buffer = index === inject?.index && inject.short ? new ArrayBuffer(0) : await arrayBuffer();
                returnedLengths.push(buffer.byteLength);
                return buffer;
            };
            return blob;
        }
    }([bytes], "ra2.mix");
    const origin = { async getRawFile(name: string, skipCaseFix: boolean) {
        expect(skipCaseFix).toBe(true);
        opened.push(name);
        return file;
    }};
    // Call the real startup check. Replacements are disabled so the computed
    // checksum is observable through its existing corrupt-input diagnostic.
    const g = Object.create(GameRes.prototype);
    g.servedGameFiles = [];
    return { run: () => g.checkMixesIntegrity(origin), bytes, slices, returnedLengths, opened };
}

for (const size of [0, windowBytes - 1, windowBytes, windowBytes + 1, 2 * windowBytes + 37]) {
    test("retail startup checksum reads exactly each bounded window: " + size, async () => {
        const f = fixture(size);
        const crc = Crc32.calculateCrc(f.bytes).toString(16).toUpperCase();
        await expect(f.run()).rejects.toThrow(`Checksum mismatch for "ra2.mix" (size: ${size}). Checksum "${crc}"`);
        const expected = Array.from({ length: Math.max(1, Math.ceil(size / windowBytes)) },
            (_, i) => [i * windowBytes, Math.min(size, (i + 1) * windowBytes)]);
        expect(f.slices).toEqual(expected);
        expect(f.returnedLengths).toEqual(expected.map(([start, end]) => end - start));
        expect(f.opened).toEqual(["ra2.mix"]);
    });
}

for (const error of [new DOMException("inert read failure", "NotReadableError"), new Error("inert read failure")]) {
    test("failed second window stops and preserves error mapping: " + error.name, async () => {
        const f = fixture(2 * windowBytes + 9, { index: 1, error });
        const failure = await f.run().then(() => { throw Error("expected rejection"); }, (e: Error) => e);
        if (error instanceof DOMException) {
            expect(failure.name).toBe("IOError");
            expect(failure.message).toBe("Failed to read file (NotReadableError) for CRC check");
            expect(failure.cause).toBe(error);
        } else {
            expect(failure).toBe(error);
        }
        expect(f.slices).toEqual([[0, windowBytes], [windowBytes, 2 * windowBytes]]);
        expect(f.returnedLengths).toEqual([windowBytes]);
        expect(f.opened).toEqual(["ra2.mix"]);
    });
}

test("a short slice read cannot produce an accepted partial checksum", async () => {
    const f = fixture(2 * windowBytes + 19, { index: 1, short: true });
    await expect(f.run()).rejects.toThrow("Failed to read file (NotReadableError) for CRC check");
    expect(f.slices).toEqual([[0, windowBytes], [windowBytes, 2 * windowBytes]]);
    expect(f.returnedLengths).toEqual([windowBytes, 0]);
    expect(f.opened).toEqual(["ra2.mix"]);
});
