import { Buffer } from 'node:buffer';
import { expect, test } from 'bun:test';
import {
    inspectYuri1001CompressedEvents,
    YURI1001_COMPRESSED_EVENTS_PIN,
    YURI1001_QUEUE_PAYLOAD_MAX_BYTES,
    YURI1001_QUEUE_PAYLOAD_MAX_RECORDS,
} from '../../network/cncnet/CnCNetYuri1001CompressedEvents';

// Independent literal byte fixtures from the pinned writer/reader layout.
// These are authored vectors, NOT native-observed packets. No production
// encoder, replay fixture, live UDP/WS or native runtime is involved.
function hex(s: string): Uint8Array {
    return Uint8Array.from(s.trim().split(/\s+/), byte => Number.parseInt(byte, 16));
}
function join(...parts: readonly Uint8Array[]): Uint8Array {
    return Uint8Array.from(parts.flatMap(p => [...p]));
}
function changed(bytes: Uint8Array, at: number, value: number): Uint8Array {
    const next = new Uint8Array(bytes);
    next[at] = value;
    return next;
}
const P1 = { ...YURI1001_COMPRESSED_EVENTS_PIN, protocol: 1 };
const P2 = { ...YURI1001_COMPRESSED_EVENTS_PIN, protocol: 2 };
// scheduled frame100, house3, full CRC 0x12345678, advertised count254,
// delay8; arbitrary raw header byte A0 retained.
const HEADER = hex('1c a0 03 64 00 00 00 78 56 34 12 fe 00 08');
const MOVE = hex(`
    04 01
    78 56 34 12 34
    02 a5
    ff ff ff ff 00
    2a 4e 00 00 0b
    01 00 00 80 00
    00
`);
const STOP = hex(`
    04 01
    11 00 00 00 34
    0d ff
    de ad be ef 00
    00 00 00 00 00
    01 00 00 00 00
    00
`);
const ATTACK = hex(`
    04 01
    11 00 00 00 34
    01 80
    05 00 00 00 34
    aa bb cc dd 00
    00 00 00 00 00
    00
`);
const PRODUCE = hex('0e 28 00 00 00 07 00 00 00 00 00 00 00');
const PLACE = hex('0b 07 00 00 00 04 00 00 00 00 00 00 00 0a 00 14 00');
const SUSPEND = hex('0f 07 00 00 00 34 12 00 00 00 00 00 00');
const ABANDON = hex('10 10 00 00 00 08 00 00 00 00 00 00 00');
const ABANDON_ALL = hex('2e 28 00 00 00 09 00 00 00 00 00 00 00');
const PLACE_SIGNED = hex('0b 07 00 00 00 04 00 00 00 00 00 00 00 fe ff 2c 01');

function frame(profile: unknown, bytes: Uint8Array) {
    const result = inspectYuri1001CompressedEvents(profile, bytes);
    if (result.kind !== 'offline-frameinfo-compressed-payload') throw new Error('Expected FRAMEINFO.');
    return result;
}
test('literal mixed compact payload, inherited house/frame, full CRC and cumulative count independent of three records', () => {
    expect(HEADER.length).toBe(14);
    expect(MOVE.length).toBe(25);
    expect(PRODUCE.length).toBe(13);
    expect(PLACE.length).toBe(17);
    const payload = join(HEADER, MOVE, PRODUCE, PLACE);
    expect(payload.length).toBe(69);
    for (const profile of [P1, P2]) {
        const got = frame(profile, payload);
        expect(got.profile.protocol).toBe(profile.protocol);
        expect(got.code).toBe(0x1c);
        expect(got.header).toEqual({
            rawFlagByte: 0xa0, houseId: 3, scheduledFrame: 100,
            advertisedCumulativeCommandCount: 254, delayByte: 8,
        });
        expect(got.gameCrcBits).toBe(0x12345678);
        expect(got.decodedRecordCount).toBe(3);
        expect(got.raw).toEqual(payload);
        expect(got.records).toEqual([
            {
                kind: 'direct-single-megamission-shape', code: 4,
                missionCode: 2, shape: 'cell-destination-move', unitCountByte: 1,
                whom: { id: 0x12345678, rttiByte: 52 }, rawSlotByte: 0xa5,
                target: { id: -1, rttiByte: 0 },
                destination: { id: 20010, rttiByte: 11 },
                follow: { id: -2147483647, rttiByte: 0 }, planningByte: 0,
                destinationCell: { x: 10, y: 20 }, wireOffset: 14, raw: MOVE,
            },
            {
                kind: 'ground-like-production-shape', code: 0x0e, operation: 'produce',
                nativeType: 40, nativeTypeIndex: 7, nativeIsNaval: 0, wireOffset: 39, raw: PRODUCE,
            },
            {
                kind: 'building-place-shape', code: 0x0b, nativeType: 7,
                nativeTypeIndex: 4, nativeIsNaval: 0, where: { x: 10, y: 20 },
                wireOffset: 52, raw: PLACE,
            },
        ]);
    }
});
test('literal direct stop and object-target attack keep invalid target IDs; zero advertised count does not imply zero records', () => {
    const header = hex('1c 01 7f ff ff ff 7f fe dc ba 98 00 00 ff');
    const got = frame(P2, join(header, STOP, ATTACK));
    expect(got.header).toEqual({
        rawFlagByte: 1, houseId: 127, scheduledFrame: 0x7fffffff,
        advertisedCumulativeCommandCount: 0, delayByte: 255,
    });
    expect(got.gameCrcBits).toBe(0x98badcfe);
    expect(got.decodedRecordCount).toBe(2);
    expect(got.records[0]).toEqual({
        kind: 'direct-single-megamission-shape', code: 4, missionCode: 13,
        shape: 'stop', unitCountByte: 1, whom: { id: 17, rttiByte: 52 }, rawSlotByte: 255,
        target: { id: -272716322, rttiByte: 0 },
        destination: { id: 0, rttiByte: 0 }, follow: { id: 1, rttiByte: 0 },
        planningByte: 0, wireOffset: 14, raw: STOP,
    });
    expect(got.records[1]).toEqual({
        kind: 'direct-single-megamission-shape', code: 4, missionCode: 1,
        shape: 'object-target-attack', unitCountByte: 1, whom: { id: 17, rttiByte: 52 }, rawSlotByte: 128,
        target: { id: 5, rttiByte: 52 },
        destination: { id: -573785174, rttiByte: 0 }, follow: { id: 0, rttiByte: 0 },
        planningByte: 0, wireOffset: 39, raw: ATTACK,
    });
});
test('literal production operation and signed place components remain raw, not authoritative type mappings or legal placement', () => {
    const got = frame(P1, join(HEADER, SUSPEND, ABANDON, ABANDON_ALL, PLACE_SIGNED));
    expect(got.records).toEqual([
        { kind: 'ground-like-production-shape', code: 0x0f, operation: 'suspend',
            nativeType: 7, nativeTypeIndex: 0x1234, nativeIsNaval: 0, wireOffset: 14, raw: SUSPEND },
        { kind: 'ground-like-production-shape', code: 0x10, operation: 'abandon',
            nativeType: 16, nativeTypeIndex: 8, nativeIsNaval: 0, wireOffset: 27, raw: ABANDON },
        { kind: 'ground-like-production-shape', code: 0x2e, operation: 'abandon-all',
            nativeType: 40, nativeTypeIndex: 9, nativeIsNaval: 0, wireOffset: 40, raw: ABANDON_ALL },
        { kind: 'building-place-shape', code: 0x0b, nativeType: 7,
            nativeTypeIndex: 4, nativeIsNaval: 0, where: { x: -2, y: 300 },
            wireOffset: 53, raw: PLACE_SIGNED },
    ]);
});
test('header-only FRAMEINFO is possible; separate FRAMESYNC uses ScenarioCRC, not GameCRC nor readiness', () => {
    const ordinary = frame(P2, HEADER);
    expect(ordinary.decodedRecordCount).toBe(0);
    expect(ordinary.header.advertisedCumulativeCommandCount).toBe(254);
    const sync = hex('19 00 02 00 00 00 00 ff ff ff ff ff ff 04');
    for (const profile of [P1, P2]) {
        const got = inspectYuri1001CompressedEvents(profile, sync);
        expect(got).toEqual({
            kind: 'offline-framesync-payload', code: 0x19,
            profile, header: { rawFlagByte: 0, houseId: 2, scheduledFrame: 0,
                advertisedCumulativeCommandCount: 65535, delayByte: 4 },
            scenarioCrcBits: 0xffffffff, raw: sync,
        });
        expect('gameCrcBits' in got).toBe(false);
        expect('records' in got).toBe(false);
        expect('ready' in got).toBe(false);
    }
    expect(() => inspectYuri1001CompressedEvents(P2, join(sync, MOVE))).toThrow(/header-only/);
});
test('mode is explicit, exact pin and boundary required; no uncompressed mode, foreign edition, router, or guessed payload', () => {
    const wrong = [
        undefined, null, [], {}, { ...P2, format: 'YRRP-v1' },
        { ...P2, sourceCommit: 'different' }, { ...P2, executableMd5: 'different' },
        { ...P2, executableSize: 4_813_071 }, { ...P2, transportBoundary: 'full-udp-datagram' },
        { ...P2, direction: 'outbound' }, { ...P2, protocol: 0 }, { ...P2, protocol: 3 },
        { ...P2, protocol: '2' }, { ...P2, protocol: undefined },
        Object.create(P2), Object.assign(Object.create({ protocol: 2 }), YURI1001_COMPRESSED_EVENTS_PIN),
    ];
    for (const profile of wrong) expect(() => inspectYuri1001CompressedEvents(profile, HEADER)).toThrow(/profile|protocol/);
    for (const initial of [0x00, 0x04, 0x25, 0x26, 0xaa, 0xff])
        expect(() => inspectYuri1001CompressedEvents(P2, changed(HEADER, 0, initial))).toThrow(/initial/);
    expect(() => inspectYuri1001CompressedEvents(P2, changed(HEADER, 2, 0xff))).toThrow(/negative/);
    expect(() => inspectYuri1001CompressedEvents(P2, changed(HEADER, 6, 0x80))).toThrow(/negative/);
    expect(() => inspectYuri1001CompressedEvents({ ...P2, protocol: 0 }, new Uint8Array(111))).toThrow(/protocol/);
});
test('cross-packet cache reuse/install, formation, variable ADDPLAYER, nested headers, unknown and truncated tails are refused', () => {
    for (const count of [0, 2, 3, 255])
        expect(() => frame(P2, join(HEADER, changed(MOVE, 1, count)))).toThrow(/cache/);
    // Includes MEGAMISSION_F, IDLE (not Stop), response-time, variable
    // ADDPLAYER, router-special, patched event and embedded headers.
    for (const code of [0x00, 0x05, 0x06, 0x19, 0x1b, 0x1c, 0x1f, 0x25, 0x26, 0x30, 0xff])
        expect(() => frame(P2, join(HEADER, Uint8Array.of(code)))).toThrow(/Unsupported/);
    for (const record of [MOVE, STOP, ATTACK, PRODUCE, PLACE, SUSPEND, ABANDON, ABANDON_ALL])
        for (let n = 1; n < record.length; n++)
            expect(() => frame(P2, join(HEADER, record.slice(0, n)))).toThrow(/Truncated/);
    expect(() => frame(P2, join(HEADER, MOVE, Uint8Array.of(0xff)))).toThrow(/Unsupported/);
});
test('narrow direct shape rejects planned/follow/unsupported actors, non-cell move, cell-target attack and nonempty stop', () => {
    for (const [record, index, value] of [
        [MOVE, 6, 1], [MOVE, 5, 0x80], [MOVE, 24, 1], [MOVE, 24, 2],
        [MOVE, 23, 52], [MOVE, 7, 29], [MOVE, 13, 52], [MOVE, 18, 52],
        [MOVE, 17, 0x80], [STOP, 13, 52], [STOP, 18, 11],
        [ATTACK, 13, 11], [ATTACK, 18, 11], [ATTACK, 9, 0],
    ] as const) {
        expect(() => frame(P2, join(HEADER, changed(record, index, value)))).toThrow(/shape/);
    }
    // Invalid RTTI0 intentionally preserved even with stale/nonzero ID,
    // demonstrated positively in literal MOVE/STOP/ATTACK above.
});
test('ground-like specific shape requires allowed RTTI/index and full four-byte non-naval BOOL; narrow place building only', () => {
    for (const [record, index, value] of [
        [PRODUCE, 1, 3], [PRODUCE, 4, 1], [PRODUCE, 8, 0x80],
        [PRODUCE, 9, 1], [PRODUCE, 10, 1], [PRODUCE, 12, 0xff], [PLACE, 1, 40],
    ] as const)
        expect(() => frame(P1, join(HEADER, changed(record, index, value)))).toThrow(/shape/);
});
test('bounded complete whole payload and narrower reference record budget; exact 558 bytes and 32 records admitted', () => {
    expect(YURI1001_QUEUE_PAYLOAD_MAX_BYTES).toBe(558);
    expect(YURI1001_QUEUE_PAYLOAD_MAX_RECORDS).toBe(32);
    for (let n = 0; n < 14; n++) expect(() => frame(P1, HEADER.slice(0, n))).toThrow(/size/);
    for (const invalid of [Array.from(HEADER), HEADER.buffer, '1c', null])
        expect(() => inspectYuri1001CompressedEvents(P1, invalid)).toThrow(/size/);
    const full = join(HEADER, ...Array.from({ length: 32 }, () => PLACE));
    expect(full.length).toBe(558);
    expect(frame(P2, full).decodedRecordCount).toBe(32);
    expect(() => frame(P2, join(full, Uint8Array.of(0)))).toThrow(/size/);
    const tooMany = join(HEADER, ...Array.from({ length: 33 }, () => PRODUCE));
    expect(tooMany.length).toBe(443);
    expect(() => frame(P2, tooMany)).toThrow(/budget/);
});
test('buffer and nonzero-offset view copied independently; profile and record fields do not borrow caller bytes', () => {
    const original = join(HEADER, MOVE);
    const buffer = Buffer.from(join(Uint8Array.of(1, 2, 3), original, Uint8Array.of(9)));
    const view = buffer.subarray(3, buffer.length - 1);
    const profile = { ...P1 };
    const got = frame(profile, view);
    view.fill(0);
    profile.protocol = 2;
    expect(got.raw).toEqual(original);
    expect(got.profile.protocol).toBe(1);
    expect(got.records[0].raw).toEqual(MOVE);
    got.raw.fill(0);
    expect(got.records[0].raw).toEqual(MOVE);
});
