import {expect, test} from 'bun:test';
import {
    inspectYuri1001InboundPeerEnvelope as inspect,
    yuri1001PacketChecksumReference as checksum,
    YURI_1001_INBOUND_ENVELOPE as profile,
    YURI_1001_MAX_INBOUND_DATAGRAM_BYTES as maxDatagram,
    YURI_1001_MAX_INBOUND_OPAQUE_PAYLOAD_BYTES as maxPayload,
} from '@/network/cncnet/CnCNetYuri1001DatagramEnvelope';

// Authored literal wire bytes, not a native capture, emitter or round trip.
const data = () => Uint8Array.of(
    0x14, 0x26, 0x2e, 0x86, 0x04, 0xaa, 0, 0xa5, 0x78, 0x56, 0x34, 0x12,
    10, 20, 30, 40, 0xef, 0xbe, 1, 2, 3, 4, 5,
);
const ack = () => Uint8Array.of(
    0x52, 0x62, 0x15, 0xd0, 0x04, 0xaa, 2, 0x5a, 0xff, 0xff, 0xff, 0xff,
    0, 0, 0, 0, 0x34, 0x12,
);
const noAck = () => Uint8Array.of(
    0x20, 0x50, 0x0d, 0, 0x04, 0xaa, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
);
/** For structural invalid-input controls, make a new checksum over the
 * synthetic changed body so the field-specific guards are exercised. */
function repairFixtureChecksum(bytes: Uint8Array): Uint8Array {
    new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
        .setUint32(0, checksum(bytes.subarray(4)), true);
    return bytes;
}

test('retail UDP fold uses literal LE words, masked tail and rotate carry, not standard CRC32', () => {
    expect(checksum(Uint8Array.of(1, 2, 3, 4, 5))).toBe(0x08060407);
    expect(checksum(Uint8Array.of(0, 0, 0, 0x80, 2, 0, 0, 0))).toBe(3);
    expect(checksum(Uint8Array.of())).toBe(0);
    expect(checksum(Uint8Array.of(0xab, 0xcd))).toBe(0xcdab);
    expect(checksum(Uint8Array.of(0x12, 0x34, 0x56))).toBe(0x563412);
    expect(checksum(Uint8Array.of(0xff, 0xff, 0xff, 0xff, 2, 0, 0, 0))).toBe(1);
    const surround = Uint8Array.of(99, 1, 2, 3, 4, 5, 88);
    expect(checksum(surround.subarray(1, 6))).toBe(0x08060407);
    expect(checksum(new Uint8Array(639))).toBe(0);
    expect(() => checksum(new Uint8Array(640))).toThrow(/body length/);
});

test('literal private reliable-data envelope: exact offsets and uninterpreted conditional bytes', () => {
    expect(inspect(profile, data())).toEqual({
        kind: 'offline-structural-envelope',
        profile,
        transmittedChecksum: 0x862e2614,
        magic: 0xaa04,
        code: 0,
        packetKind: 'data-ack-requested',
        packetId: 0x12345678,
        destinationByte: 0xa5,
        forwardAddressBytes: [10, 20, 30, 40],
        forwardPortBytes: [0xef, 0xbe],
        forwardPortU16: 0xbeef,
        payload: Uint8Array.of(1, 2, 3, 4, 5),
    });
});

test('literal acknowledgments and no-ack data keep provenance without inferring delivery', () => {
    const got = inspect(profile, ack());
    expect(got.packetKind).toBe('ack');
    expect(got.code).toBe(2);
    expect(got.packetId).toBe(0xffffffff);
    expect(got.destinationByte).toBe(0x5a);
    expect(got.forwardAddressBytes).toEqual([0, 0, 0, 0]);
    expect(got.forwardPortBytes).toEqual([0x34, 0x12]);
    expect(got.forwardPortU16).toBe(0x1234);
    expect(got.payload).toEqual(new Uint8Array());
    const unacked = inspect(profile, noAck());
    expect(unacked.packetKind).toBe('data-no-ack');
    expect(unacked.code).toBe(1);
    expect(unacked.packetId).toBe(0);
    expect(unacked.payload).toEqual(new Uint8Array());
});

test('complete datagram view can be offset; result owns payload even with a Buffer input', () => {
    const original = Buffer.alloc(31, 0xcc);
    original.set(data(), 3);
    const input = original.subarray(3, 3 + data().length);
    const parsed = inspect(profile, input);
    input.fill(0xff);
    expect(parsed.payload).toEqual(Uint8Array.of(1, 2, 3, 4, 5));
    expect(parsed.forwardAddressBytes).toEqual([10, 20, 30, 40]);
    parsed.payload[0] = 200;
    expect(input[18]).toBe(0xff);
});

test('explicit source edition, direction, transport and channel admission only', () => {
    for (const key of Object.keys(profile)) {
        const wrong: Record<string, unknown> = {...profile};
        delete wrong[key];
        expect(() => inspect(wrong, data())).toThrow(/exact declared/);
        wrong[key] = 'different';
        expect(() => inspect(wrong, data())).toThrow(/exact declared/);
    }
    for (const wrong of [undefined, null, [], {}, 'auto', Object.create(profile)]) {
        expect(() => inspect(wrong, data())).toThrow(/exact declared/);
    }
});

test('all unsupported magic values and packet codes reject even with correct checksum', () => {
    for (const magic of [0x1234, 0x1235, 0x1236, 0xcdef, 0xaa03, 0x04aa, 0, 0xffff]) {
        const changed = data();
        new DataView(changed.buffer).setUint16(4, magic, true);
        expect(() => inspect(profile, repairFixtureChecksum(changed))).toThrow(/channel magic/);
    }
    for (const code of [3, 7, 255]) {
        const changed = data();
        changed[6] = code;
        expect(() => inspect(profile, repairFixtureChecksum(changed))).toThrow(/packet code/);
    }
});

test('checksum rejects corruption of prefix, retained fields, payload or endianness', () => {
    for (const offset of [0, 3, 4, 6, 7, 8, 12, 16, 18, 22]) {
        const changed = data();
        changed[offset] ^= 1;
        expect(() => inspect(profile, changed)).toThrow(/checksum mismatch/);
    }
    const changed = data();
    changed.set(changed.subarray(0, 4).reverse(), 0);
    expect(() => inspect(profile, changed)).toThrow(/checksum mismatch/);
});

test('complete inbound length guards distinguish socket capacity from CRC-only bounds', () => {
    expect(maxDatagram).toBe(640);
    expect(maxPayload).toBe(622);
    for (let size = 0; size < 18; size++) {
        expect(() => inspect(profile, new Uint8Array(size))).toThrow(/length or type/);
    }
    for (const malformed of [null, {}, [], data().buffer, new DataView(data().buffer)]) {
        expect(() => inspect(profile, malformed)).toThrow(/length or type/);
    }
    const maximum = new Uint8Array(maxDatagram);
    maximum.set(noAck());
    maximum[639] = 0x7f;
    expect(inspect(profile, repairFixtureChecksum(maximum)).payload.length).toBe(maxPayload);
    for (const size of [641, 642, 643]) {
        const tooBig = new Uint8Array(size);
        tooBig.set(noAck());
        expect(() => inspect(profile, repairFixtureChecksum(tooBig))).toThrow(/length or type/);
    }
    const tooBigForFold = new Uint8Array(644);
    expect(() => inspect(profile, tooBigForFold)).toThrow(/length or type/);
    const withPayload = new Uint8Array(19);
    withPayload.set(ack());
    expect(() => inspect(profile, repairFixtureChecksum(withPayload))).toThrow(/header-only/);
});
