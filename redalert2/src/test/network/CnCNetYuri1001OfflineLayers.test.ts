import { expect, test } from 'bun:test';
import {
    inspectYuri1001InboundPeerEnvelope,
    YURI_1001_INBOUND_ENVELOPE,
} from '../../network/cncnet/CnCNetYuri1001DatagramEnvelope';
import {
    reduceYuri1001PrivateQueueReference,
    YURI_1001_PRIVATE_QUEUE_PROFILE,
} from '../../network/cncnet/CnCNetYuri1001PrivateQueueReference';
import {
    inspectYuri1001CompressedEvents,
    YURI1001_COMPRESSED_EVENTS_PIN,
} from '../../network/cncnet/CnCNetYuri1001CompressedEvents';

const bytes = (layout: string) => Uint8Array.from(layout.trim().split(/\s+/), v => Number.parseInt(v, 16));
const EVENT_PROFILE = { ...YURI1001_COMPRESSED_EVENTS_PIN, protocol: 2 };

// Two fully literal offline authored private data envelopes. No packet
// generator, no live send/receive, and no claim of native-observed dispatch.
// For packet 0 the LE body words are AA04,0,0,A01C0000,6403,34567800,
// 0800FE12,280E,0700,0 and a final zero partial byte: the independent
// modular rotate/add arithmetic gives 1BA14EA7. Packet 1 changes the
// packet identifier +1 and production index +1 (folded contribution
// changes +0x200 and +0x400 respectively); checksum 1BA154A7.
const ZERO = bytes(`
    a7 4e a1 1b
    04 aa 00 00 00 00 00 00 00 00 00 00 00 00
    1c a0 03 64 00 00 00 78 56 34 12 fe 00 08
    0e 28 00 00 00 07 00 00 00 00 00 00 00
`);
const ONE = bytes(`
    a7 54 a1 1b
    04 aa 00 00 01 00 00 00 00 00 00 00 00 00
    1c a0 03 64 00 00 00 78 56 34 12 fe 00 08
    0e 28 00 00 00 08 00 00 00 00 00 00 00
`);

test('offline authored layer boundaries: literal envelopes, separate declared dispatch observations, bounded ordered reads, then raw compact descriptors', () => {
    expect(ZERO.length).toBe(45);
    expect(ONE.length).toBe(45);
    const zero = inspectYuri1001InboundPeerEnvelope(YURI_1001_INBOUND_ENVELOPE, ZERO);
    const one = inspectYuri1001InboundPeerEnvelope(YURI_1001_INBOUND_ENVELOPE, ONE);
    expect([zero.transmittedChecksum, one.transmittedChecksum]).toEqual([0x1ba14ea7, 0x1ba154a7]);
    expect([zero.packetId, one.packetId]).toEqual([0, 1]);
    expect([zero.code, one.code]).toEqual([0, 0]);
    expect([zero.payload.length, one.payload.length]).toEqual([27, 27]);

    // This fixture author explicitly supplies an independent hypothetical
    // native method-observation boundary. Envelope-parser success does NOT
    // establish that native dispatcher ran or verified a peer.
    const queue = reduceYuri1001PrivateQueueReference(YURI_1001_PRIVATE_QUEUE_PROFILE, [
        { kind: 'receive', alreadyDispatched: true, code: 0, packetId: 1, payloadLength: 27 },
        { kind: 'get' },
        { kind: 'receive', alreadyDispatched: true, code: 0, packetId: 0, payloadLength: 27 },
        { kind: 'get' },
        { kind: 'get' },
    ]);
    expect(queue.steps[0].state.lastContiguousReceived).toBe(null);
    expect(queue.steps[1].effect).toEqual({ kind: 'get', record: null });
    expect(queue.steps[2].state.lastContiguousReceived).toBe(1);
    const sourceByObservation = new Map([[0, one], [2, zero]]);
    const payloads = [queue.steps[3].effect, queue.steps[4].effect].map(effect => {
        if (effect.kind !== 'get' || effect.record === null) throw new Error('Expected authored get witness.');
        const envelope = sourceByObservation.get(effect.record.observationIndex);
        if (!envelope) throw new Error('Missing explicitly associated authored payload.');
        expect(effect.record.packetId).toBe(envelope.packetId);
        expect(effect.record.code).toBe(envelope.code);
        expect(effect.record.payloadLength).toBe(envelope.payload.length);
        const decoded = inspectYuri1001CompressedEvents(EVENT_PROFILE, envelope.payload);
        if (decoded.kind !== 'offline-frameinfo-compressed-payload') throw new Error('Expected authored FRAMEINFO.');
        expect(decoded.header.advertisedCumulativeCommandCount).toBe(254);
        expect(decoded.decodedRecordCount).toBe(1);
        const record = decoded.records[0];
        if (record.kind !== 'ground-like-production-shape') throw new Error('Expected authored production shape.');
        expect(record.operation).toBe('produce');
        expect(record.nativeType).toBe(40);
        return { packetId: effect.record.packetId, index: record.nativeTypeIndex };
    });
    expect(payloads).toEqual([{ packetId: 0, index: 7 }, { packetId: 1, index: 8 }]);
    expect(queue.final.lastReliableRead).toBe(1);

    // No layer grants or guesses another layer's input boundary.
    expect(() => inspectYuri1001CompressedEvents(EVENT_PROFILE, ZERO)).toThrow(/initial/);
    expect(() => reduceYuri1001PrivateQueueReference(YURI_1001_PRIVATE_QUEUE_PROFILE, [zero])).toThrow();
    const corrupted = new Uint8Array(ZERO);
    corrupted[corrupted.length - 1] ^= 1;
    expect(() => inspectYuri1001InboundPeerEnvelope(YURI_1001_INBOUND_ENVELOPE, corrupted)).toThrow(/checksum/);
});
