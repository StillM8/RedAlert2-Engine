// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Independently expressed offline, strictly partial retail YR1.001 native
 * compressed queue-payload reference. Source provenance and limits:
 * docs/CnCNetYuri1001CompressedEvents.md. No packet writer, transport,
 * reliability/session state, replay projection or game integration.
 */
export const YURI1001_COMPRESSED_EVENTS_PIN = Object.freeze({
    format: 'yr-retail-1001-cd-inbound-compressed-queue-payload-1',
    sourceCommit: 'c2166a428ebb1393ed1ec78b404eecdb1d9e803d',
    executableMd5: '937b14db32f07ee47e92a8114ebdbdde',
    executableSize: 4_813_072,
    transportBoundary: 'already-extracted-private-queue-data-payload',
    direction: 'inbound',
} as const);
export type Yuri1001CompressedEventsProfile = typeof YURI1001_COMPRESSED_EVENTS_PIN & {
    readonly protocol: 1 | 2;
};

// Conservative reference to the retail default private queue payload cap,
// distinct from the 640-byte raw socket datagram and its 622-byte body limit.
export const YURI1001_QUEUE_PAYLOAD_MAX_BYTES = 558;
// Reference-specific narrower resource budget, NOT a native packet invariant.
export const YURI1001_QUEUE_PAYLOAD_MAX_RECORDS = 32;
const FRAME_HEADER_BYTES = 14;
const FRAMEINFO = 0x1c;
const FRAMESYNC = 0x19;
const MEGAMISSION = 0x04;
const MEGAMISSION_SINGLE_BYTES = 25;
const SPECIFIC_BYTES = 13;
const PLACE_BYTES = 17;
const RTTI_NONE = 0;
const RTTI_CELL = 11;
const RTTI_ABSTRACT = 52;

export interface Yuri1001QueueHeader {
    readonly rawFlagByte: number;
    readonly houseId: number;
    readonly scheduledFrame: number;
    /** The source advertises a cumulative count (including prior batches).
     * It is not the number of compact records in this packet. */
    readonly advertisedCumulativeCommandCount: number;
    readonly delayByte: number;
}
export interface Yuri1001RawQueueTarget {
    readonly id: number;
    readonly rttiByte: number;
}
interface Yuri1001QueueRecordBase {
    readonly wireOffset: number;
    /** Copy of the exact complete compact record bytes, including raw unused fields. */
    readonly raw: Uint8Array;
}
export interface Yuri1001DirectMissionRecord extends Yuri1001QueueRecordBase {
    readonly kind: 'direct-single-megamission-shape';
    readonly code: 0x04;
    readonly missionCode: 1 | 2 | 13;
    readonly shape: 'object-target-attack' | 'cell-destination-move' | 'stop';
    readonly unitCountByte: 1;
    readonly whom: Yuri1001RawQueueTarget;
    /** For a single-whom record the sender need not initialize the slot.
     * Retain the raw byte; never infer a cache entry from it. */
    readonly rawSlotByte: number;
    readonly target: Yuri1001RawQueueTarget;
    readonly destination: Yuri1001RawQueueTarget;
    readonly follow: Yuri1001RawQueueTarget;
    readonly planningByte: 0;
    /** Arithmetic reading of the explicitly encoded cell ID, not a valid
     * or visible cell witness, path, role or mapping. */
    readonly destinationCell?: { readonly x: number; readonly y: number };
}
type ProductionEventCode = 0x0e | 0x0f | 0x10 | 0x2e;
type GroundLikeProductionType = 7 | 16 | 40;
export interface Yuri1001SpecificRecord extends Yuri1001QueueRecordBase {
    readonly kind: 'ground-like-production-shape';
    readonly code: ProductionEventCode;
    readonly operation: 'produce' | 'suspend' | 'abandon' | 'abandon-all';
    readonly nativeType: GroundLikeProductionType;
    readonly nativeTypeIndex: number;
    readonly nativeIsNaval: 0;
}
export interface Yuri1001PlaceRecord extends Yuri1001QueueRecordBase {
    readonly kind: 'building-place-shape';
    readonly code: 0x0b;
    readonly nativeType: 7;
    readonly nativeTypeIndex: number;
    readonly nativeIsNaval: 0;
    /** Raw signed xCell components, not a legal foundation/placement witness. */
    readonly where: { readonly x: number; readonly y: number };
}
export type Yuri1001CompactQueueRecord = Yuri1001DirectMissionRecord | Yuri1001SpecificRecord | Yuri1001PlaceRecord;
interface Yuri1001QueuePayloadBase {
    readonly profile: Yuri1001CompressedEventsProfile;
    readonly header: Yuri1001QueueHeader;
    /** Copy of the complete already-extracted private queue payload. */
    readonly raw: Uint8Array;
}
export interface Yuri1001FrameInfoPayload extends Yuri1001QueuePayloadBase {
    readonly kind: 'offline-frameinfo-compressed-payload';
    readonly code: 0x1c;
    readonly gameCrcBits: number;
    /** Inherited header frame/house applies to every record. */
    readonly records: readonly Yuri1001CompactQueueRecord[];
    readonly decodedRecordCount: number;
}
export interface Yuri1001FrameSyncPayload extends Yuri1001QueuePayloadBase {
    readonly kind: 'offline-framesync-payload';
    readonly code: 0x19;
    /** FRAMESYNC carries ScenarioCRC, not FRAMEINFO's GameCRC. */
    readonly scenarioCrcBits: number;
}
export type Yuri1001QueuePayload = Yuri1001FrameInfoPayload | Yuri1001FrameSyncPayload;

function requireProfile(value: unknown): Yuri1001CompressedEventsProfile {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Require an explicit pinned YR1.001 compressed queue profile.');
    const v = value as Record<string, unknown>;
    for (const [name, expected] of Object.entries(YURI1001_COMPRESSED_EVENTS_PIN)) {
        if (!Object.prototype.hasOwnProperty.call(v, name) || v[name] !== expected)
            throw new Error('Require an explicit pinned YR1.001 compressed queue profile.');
    }
    if (!Object.prototype.hasOwnProperty.call(v, 'protocol') || (v.protocol !== 1 && v.protocol !== 2))
        throw new Error('Require explicit retail compressed protocol 1 or 2; no protocol sniffing or uncompressed mode.');
    return Object.freeze({ ...YURI1001_COMPRESSED_EVENTS_PIN, protocol: v.protocol });
}

function requireAvailable(bytes: Uint8Array, at: number, amount: number): void {
    if (amount > bytes.length - at)
        throw new Error('Truncated YR1.001 compact event record.');
}
function rawTarget(view: DataView, at: number): Yuri1001RawQueueTarget {
    return { id: view.getInt32(at, true), rttiByte: view.getUint8(at + 4) };
}
// Native invalidation may leave stale ID bits. Only the RTTI byte says this
// raw target is invalid in the source; retain the ID exactly as observed.
const absent = (t: Yuri1001RawQueueTarget) => t.rttiByte === RTTI_NONE;
const genericObject = (t: Yuri1001RawQueueTarget) => t.rttiByte === RTTI_ABSTRACT && t.id > 0;

function readSingleMission(bytes: Uint8Array, view: DataView, at: number): Yuri1001DirectMissionRecord {
    requireAvailable(bytes, at, 2);
    if (bytes[at + 1] !== 1)
        throw new Error('YR1.001 MegaMission multi-whom/cache install or reuse is out of scope.');
    requireAvailable(bytes, at, MEGAMISSION_SINGLE_BYTES);
    const whom = rawTarget(view, at + 2);
    const mission = bytes[at + 7];
    const rawSlotByte = bytes[at + 8];
    const target = rawTarget(view, at + 9);
    const destination = rawTarget(view, at + 14);
    const follow = rawTarget(view, at + 19);
    const planning = bytes[at + 24];
    if (!genericObject(whom) || planning !== 0 || !absent(follow))
        throw new Error('Unsupported YR1.001 singleton mission actor/planning/follow shape.');
    let shape: Yuri1001DirectMissionRecord['shape'];
    let destinationCell: Yuri1001DirectMissionRecord['destinationCell'];
    let missionCode: Yuri1001DirectMissionRecord['missionCode'];
    if (mission === 2 && absent(target) && destination.rttiByte === RTTI_CELL && destination.id >= 0) {
        shape = 'cell-destination-move';
        destinationCell = { x: destination.id % 1000, y: Math.trunc(destination.id / 1000) };
        missionCode = 2;
    } else if (mission === 13 && absent(target) && absent(destination)) {
        shape = 'stop';
        missionCode = 13;
    } else if (mission === 1 && genericObject(target) && absent(destination)) {
        shape = 'object-target-attack';
        missionCode = 1;
    } else {
        throw new Error('Unsupported YR1.001 singleton direct move/stop/object-target attack shape.');
    }
    return {
        kind: 'direct-single-megamission-shape', code: MEGAMISSION,
        missionCode, shape, unitCountByte: 1,
        whom, rawSlotByte, target, destination, follow, planningByte: 0,
        ...(destinationCell === undefined ? {} : { destinationCell }),
        wireOffset: at, raw: bytes.slice(at, at + MEGAMISSION_SINGLE_BYTES),
    };
}
function readSpecific(bytes: Uint8Array, view: DataView, at: number, code: ProductionEventCode | 0x0b):
    Yuri1001SpecificRecord | Yuri1001PlaceRecord {
    const size = code === 0x0b ? PLACE_BYTES : SPECIFIC_BYTES;
    requireAvailable(bytes, at, size);
    const nativeType = view.getInt32(at + 1, true);
    const nativeTypeIndex = view.getInt32(at + 5, true);
    const nativeIsNaval = view.getInt32(at + 9, true);
    // Narrow ground-like ordinary structure/infantry/vehicle subset only.
    // A type number does not prove a unit is actually ground or producible.
    if (nativeTypeIndex < 0 || nativeIsNaval !== 0 ||
        (nativeType !== 7 && nativeType !== 16 && nativeType !== 40))
        throw new Error('Unsupported YR1.001 ground-like specific production shape.');
    const raw = bytes.slice(at, at + size);
    if (code === 0x0b) {
        if (nativeType !== 7) throw new Error('Require the narrow YR1.001 building-place shape.');
        return {
            kind: 'building-place-shape', code, nativeType, nativeTypeIndex, nativeIsNaval,
            where: { x: view.getInt16(at + 13, true), y: view.getInt16(at + 15, true) },
            wireOffset: at, raw,
        };
    }
    const operation = code === 0x0e ? 'produce' : code === 0x0f ? 'suspend' :
        code === 0x10 ? 'abandon' : 'abandon-all';
    return {
        kind: 'ground-like-production-shape', code, operation, nativeType,
        nativeTypeIndex, nativeIsNaval, wireOffset: at, raw,
    };
}

/**
 * Inspect one already-extracted private queue data payload. This is a bounded
 * stateless structural reference to the writer/reader source, not the native
 * parser itself. A successful result cannot establish real native origin,
 * reliable delivery, command admission, actual order semantics or game parity.
 * Uncompressed protocol0, cache use/install, variable ADDPLAYER, and every
 * unimplemented/patched event are deliberately rejected rather than skipped.
 */
export function inspectYuri1001CompressedEvents(profile: unknown, payload: unknown): Yuri1001QueuePayload {
    const pinned = requireProfile(profile);
    if (!(payload instanceof Uint8Array) || payload.byteLength < FRAME_HEADER_BYTES ||
        payload.byteLength > YURI1001_QUEUE_PAYLOAD_MAX_BYTES)
        throw new Error('Invalid complete YR1.001 private queue payload size or byte type.');
    const bytes = new Uint8Array(payload);
    const view = new DataView(bytes.buffer);
    const code = bytes[0];
    if (code !== FRAMEINFO && code !== FRAMESYNC)
        throw new Error('Require initial YR1.001 FRAMEINFO or separate FRAMESYNC.');
    const houseId = view.getInt8(2);
    const scheduledFrame = view.getInt32(3, true);
    if (houseId < 0 || scheduledFrame < 0)
        throw new Error('Unsupported negative YR1.001 house or scheduled frame.');
    const header: Yuri1001QueueHeader = {
        rawFlagByte: bytes[1], houseId, scheduledFrame,
        advertisedCumulativeCommandCount: view.getUint16(11, true),
        delayByte: bytes[13],
    };
    const crcBits = view.getUint32(7, true);
    if (code === FRAMESYNC) {
        if (bytes.length !== FRAME_HEADER_BYTES)
            throw new Error('YR1.001 FRAMESYNC is header-only in this reference.');
        return { kind: 'offline-framesync-payload', code, profile: pinned, header, scenarioCrcBits: crcBits, raw: bytes };
    }
    const records: Yuri1001CompactQueueRecord[] = [];
    for (let at = FRAME_HEADER_BYTES; at < bytes.length;) {
        if (records.length >= YURI1001_QUEUE_PAYLOAD_MAX_RECORDS)
            throw new Error('YR1.001 compact queue reference record budget exceeded.');
        const eventCode = bytes[at];
        let record: Yuri1001CompactQueueRecord;
        switch (eventCode) {
            case 0x04:
                record = readSingleMission(bytes, view, at);
                break;
            case 0x0b:
            case 0x0e:
            case 0x0f:
            case 0x10:
            case 0x2e:
                record = readSpecific(bytes, view, at, eventCode);
                break;
            default:
                throw new Error('Unsupported compact YR1.001 event type; no unknown-event skipping.');
        }
        records.push(record);
        at += record.raw.length;
    }
    return {
        kind: 'offline-frameinfo-compressed-payload', code, profile: pinned, header,
        gameCrcBits: crcBits, raw: bytes, records, decodedRecordCount: records.length,
    };
}
