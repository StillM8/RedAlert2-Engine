import { expect, test } from "bun:test";
import { verifyOwnedMapEvidence } from "../helpers/OwnedMapEvidence";
import { MapDigest } from "@/engine/MapDigest";

const name = "mapsmo/standard/test.map";
const bytes = new TextEncoder().encode("authored independent map fixture");
const file = {getBytes: () => bytes};
const crc = MapDigest.compute(file);
const size = bytes.byteLength;
test("official map qualification uses the precise installed path if no loaded handle exists", async () => {
    const requested: string[] = [];
    const evidence = await verifyOwnedMapEvidence(name, crc, size, undefined, async path => {
        requested.push(path);
        return file;
    });
    expect(requested).toEqual([name]);
    expect(evidence.source).toBe("exact-installed-source-verified-against-match-crc");
    expect(evidence.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(evidence.bytes).toBe(size);
    expect(evidence.crc).toBe(crc);
});
test("retained loaded bytes take precedence over an independently re-read source", async () => {
    const evidence = await verifyOwnedMapEvidence(name, crc, size, file, async () => {
        throw new Error("Must not access another source when a live handle is available");
    });
    expect(evidence.source).toBe("loaded-map-handle");
    expect(evidence.crc).toBe(crc);
});
test("missing, changed, and ambiguous live map evidence fails instead of passing", async () => {
    await expect(verifyOwnedMapEvidence(name, crc, size, undefined, async () => undefined)).rejects.toThrow("No exact");
    await expect(verifyOwnedMapEvidence(name, "badcrc", size, file, async () => file)).rejects.toThrow("CRC and byte length");
    await expect(verifyOwnedMapEvidence(name, crc, size + 1, file, async () => file)).rejects.toThrow("CRC and byte length");
    await expect(verifyOwnedMapEvidence(name, "", size, file, async () => file)).rejects.toThrow("no exact");
});
