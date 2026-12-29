// Original synthetic state only. A real map has hundreds of objects; a single
// snapshot need not fit within the legacy uint16 UTF-8 byte count.
import { expect, test } from "bun:test";
import { Replay } from "@/network/gamestate/Replay";

function source(extensionState?: unknown, worldState?: unknown): Replay {
    const r = new Replay();
    Object.assign(r, {gameId: "one", gameTimestamp: 13, gameOpts: { mapName: "synthetic.map" },
        timestamp: 42, name: "[SAVE] length probe", engineVersion: "test", modHash: "test-id",
        extensionState, worldState});
    r.actionRecords.push({ tick: 1, playerId: 0, actionType: 8, data: Uint8Array.of(1, 2, 3) });
    r.eventRecords.push({ tick: 2, playerId: 0, type: 1, payload: "fixture" });
    r.hashCheckpoints.push({ tick: 9, hash: 1234 });
    r.finish(11);
    return r;
}
function encode(bytes: Uint8Array): string {
    let str = ""; for (const b of bytes) str += String.fromCharCode(b); return btoa(str);
}
function bytes(data: string): Uint8Array { return Uint8Array.from(atob(data), c => c.charCodeAt(0)); }
function uint16(value: number): Uint8Array { const a = new Uint8Array(2); new DataView(a.buffer).setUint16(0, value, true); return a; }
function uint32(value: number): Uint8Array { const a = new Uint8Array(4); new DataView(a.buffer).setUint32(0, value, true); return a; }
function append(...values: Uint8Array[]): Uint8Array {
    const out = new Uint8Array(values.reduce((n, b) => n + b.length, 0));
    let offset = 0; for (const value of values) { out.set(value, offset); offset += value.length; } return out;
}
function version(s: string): number { return new DataView(bytes(s).buffer).getUint16(4, true); }
function load(data: string): Replay { const r = new Replay(); r.unserialize(data); return r; }
const text = new TextEncoder();
function field(value: unknown): Uint8Array { const s = text.encode(JSON.stringify(value)); return append(uint16(s.length),s); }
function fromBase(ver: number, ...tail: Uint8Array[]): string {
    // Hand-append the original, documented trailing block(s) to an action-only body.
    // This decoder fixture doesn't call the current snapshot writer.
    const prefix = bytes(source().serialize()); prefix.set(uint16(ver), 4);
    return encode(append(prefix, ...tail));
}
function asciiJsonBytes(n: number): string { return "r".repeat(n - 2); }
function utf8JsonBytes(n: number): string {
    const body = n - 2;
    return "é".repeat(Math.floor(body / 2)) + (body % 2 ? "x" : "");
}

for (const n of [65535, 65536, 70000]) {
    test(`world JSON of exactly ${n} UTF-8 bytes survives a complete serialize/unserialize`, async () => {
        const world = utf8JsonBytes(n), ext = { before: "yes" };
        expect(text.encode(JSON.stringify(world))).toHaveLength(n);
        const original = source(ext, world), packed = original.serialize(), restored = load(packed);
        expect(version(packed)).toBe(n <= 65535 ? 3 : 4);
        expect(restored.extensionState).toEqual(ext);
        expect(restored.worldState === world).toBe(true);
        expect(restored.actionRecords).toEqual(original.actionRecords);
        expect(restored.eventRecords).toEqual(original.eventRecords);
        expect(restored.hashCheckpoints).toEqual(original.hashCheckpoints);
        expect(restored.finishedTick).toBe(11);
        expect((await restored.parseHeader(packed)).modHash).toBe("test-id");
    });
}
test("wide extension payload does not consume the following world (or need a dummy world)", () => {
    const ext = asciiJsonBytes(70000), world = { sector: "next field" };
    const both = load(source(ext, world).serialize());
    expect(both.extensionState === ext).toBe(true);
    expect(both.worldState).toEqual(world);
    const noWorld = source(ext).serialize();
    expect(version(noWorld)).toBe(4);
    expect(load(noWorld).extensionState === ext).toBe(true);
    expect(load(noWorld).worldState).toBeUndefined();
});
test("a world-only snapshot retains its identity rather than masquerading as extension data", () => {
    const world = { only: 1 };
    const packed = source(undefined, world).serialize();
    const restored = load(packed);
    expect(restored.extensionState).toBeUndefined();
    expect(restored.worldState).toEqual(world);
});
test("original v1 action-only, v2 small extension and v3 paired layouts and old reads are unchanged", () => {
    const extension = { e: "ok" }, world = { w: "fine" };
    for (const [v, tail, ext, w] of [
        [1, [], undefined, undefined], [2, [field(extension)], extension, undefined], [3, [field(extension), field(world)], extension, world],
    ] as const) {
        const legacy = fromBase(v, ...tail);
        const restored = load(legacy);
        expect(restored.extensionState).toEqual(ext);
        expect(restored.worldState).toEqual(w);
        expect(source(ext, w).serialize()).toEqual(legacy);
    }
});
test("a valid world-only file from the v3 writer is restored to the right slot", () => {
    const world = { version: 1, tick: 11, players: [], objects: [] };
    const restored = load(fromBase(3, field(world)));
    expect(restored.worldState).toEqual(world);
    expect(restored.extensionState).toBeUndefined();
});
test("v4 validates declared block lengths against actual remaining bytes before slicing", () => {
    const z = uint32(0), json = text.encode("{}");
    for (const tail of [new Uint8Array(3), append(z, new Uint8Array(3)), append(uint32(7), json), append(z, uint32(10), json), append(z, uint32(0xffffffff), json)]) {
        expect(() => load(fromBase(4, tail))).toThrow(/truncated|length|remaining/i);
    }
    expect(() => load(fromBase(4, z, z, Uint8Array.of(0x20)))).toThrow(/trailing/i);
});
