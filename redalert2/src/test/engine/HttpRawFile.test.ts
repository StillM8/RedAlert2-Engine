import { expect, test } from "bun:test";
import { HttpDirectory } from "@/data/vfs/HttpDirectory";

// Retain a real Response, File and browser-compatible binary semantics. Only
// the HTTP transport is synthetic, and the mounted MIX path must still use
// its random-access backing instead of a File snapshot.
test("served raw files use Blob parts without changing path, MIME or mounted reads", async () => {
    const originalFetch = globalThis.fetch;
    const requests: string[] = [];
    const reads: string[] = [];
    const body = Uint8Array.of(9, 3, 212);
    let mountedBuffer: ArrayBuffer | undefined;
    try {
        globalThis.fetch = (async (url: string) => {
            requests.push(url);
            const response = new Response(body, { headers: { "Content-Type": "application/x-test" } });
            const blob = response.blob.bind(response);
            const arrayBuffer = response.arrayBuffer.bind(response);
            response.blob = async () => { reads.push("blob"); return blob(); };
            response.arrayBuffer = async () => {
                reads.push("arrayBuffer");
                return mountedBuffer = await arrayBuffer();
            };
            return response;
        }) as typeof fetch;
        const dir = new HttpDirectory("https://fixture.invalid", ["My Dir/File.MIX"]);
        const file = await dir.getRawFile("my dir\\fIlE.mix");
        expect(file.name).toBe("fIlE.mix");
        expect(file.type).toBe("");
        expect(file.size).toBe(body.length);
        const copy = new Uint8Array(await file.arrayBuffer());
        expect(copy).toEqual(body);
        copy.fill(0);
        expect(new Uint8Array(await file.arrayBuffer())).toEqual(body);
        expect(reads).toEqual(["blob"]);

        const mounted = await dir.openFile("file.mix");
        expect(reads).toEqual(["blob", "arrayBuffer"]);
        expect(mounted.filename).toBe("File.MIX");
        expect(mounted.stream.dataView.buffer).toBe(mountedBuffer!);
        expect(mounted.freshReader().stream.dataView.buffer).toBe(mountedBuffer!);
        expect(requests).toEqual(Array(2).fill("https://fixture.invalid/My%20Dir/File.MIX"));
        await expect(dir.getRawFile("missing/file.mix")).rejects.toThrow("absent or ambiguous");
        expect(requests).toHaveLength(2);
    } finally {
        globalThis.fetch = originalFetch;
    }
});
