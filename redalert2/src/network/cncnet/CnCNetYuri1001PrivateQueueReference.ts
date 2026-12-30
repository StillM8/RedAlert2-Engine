// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Pure, bounded source reference for a single freshly initialized retail
 * YR CD 1.001 private connection's already-observed queue method calls.
 * Independent expression of community ra2-decomp facts. See
 * docs/CnCNetYuri1001PrivateQueueReference.md for pinned source and provenance.
 * Not a connection, transport, clock, packet encoder or event decoder.
 */
export const YURI_1001_PRIVATE_QUEUE_PROFILE = Object.freeze({
    format: 'yr-retail-1001-cd-observed-private-queue-1',
    sourceCommit: 'c2166a428ebb1393ed1ec78b404eecdb1d9e803d',
    executableMd5: '937b14db32f07ee47e92a8114ebdbdde',
    executableSize: 4_813_072,
    session: 'GAME_INTERNET',
    viaPacketRouter: false,
    freshSinglePrivateConnection: true,
    noReentrantQueueActivity: true,
    observationBoundary: 'native-connection-methods',
} as const);

export const YURI_1001_PRIVATE_QUEUE_CAPACITY = 32;
export const YURI_1001_PRIVATE_DATA_LIMIT = 558;
export const YURI_1001_PRIVATE_OBSERVATION_LIMIT = 4096;
const INBOUND_DATA_LIMIT = 622;
// The native initial predecessor is uint32 all-ones. Do not project actual
// sequence wrap, sentinel collisions or that value as a received packet ID.
const MAX_NONWRAP_ID = 0xfffffffe;

type DataCode = 0 | 1;
type PacketCode = DataCode | 2;
export type Yuri1001QueueObservation =
    | { readonly kind: 'local-enqueue'; readonly code: DataCode; readonly payloadLength: number }
    | { readonly kind: 'receive'; readonly alreadyDispatched: true; readonly code: PacketCode;
        readonly packetId: number; readonly payloadLength: number }
    | { readonly kind: 'get' }
    | { readonly kind: 'receive-service' }
    | { readonly kind: 'send-service'; readonly completedFirstNoAckAttempts: readonly number[] };

interface QueueRecord {
    readonly observationIndex: number;
    readonly packetId: number;
    readonly code: DataCode;
    readonly payloadLength: number;
}
export interface Yuri1001SendEntry extends QueueRecord {
    /** Native flag, not authenticated peer delivery. Set for noACK after its first attempt. */
    readonly ackFlag: boolean;
}
export interface Yuri1001ReceiveEntry extends QueueRecord {
    readonly read: boolean;
}
export interface Yuri1001PrivateQueueState {
    /** null maps the native all-ones initial predecessor, not a real packet ID. */
    readonly lastContiguousReceived: number | null;
    readonly lastReliableRead: number | null;
    readonly nextReliableSendId: number;
    readonly nextNoAckSendId: number;
    readonly acceptedReliableReceives: number;
    readonly acceptedNoAckReceives: number;
    readonly sendQueue: readonly Yuri1001SendEntry[];
    readonly receiveQueue: readonly Yuri1001ReceiveEntry[];
}
type ReliableAdmission = 'new-reliable' | 'old-reliable' | 'queued-duplicate';
export interface Yuri1001AckIntent {
    readonly kind: 'descriptive-ack-intent';
    readonly packetId: number;
    readonly destinationByte: 0;
    readonly reason: ReliableAdmission;
}
type ReceiveReason = ReliableAdmission | 'new-noack' | 'reserve' | 'full' | 'queue-size' | 'ack-matched' | 'ack-unmatched';
type QueueEffect =
    | { readonly kind: 'local-enqueue'; readonly admitted: boolean; readonly packetId: number | null }
    | { readonly kind: 'receive'; readonly returnedSuccess: boolean; readonly reason: ReceiveReason;
        readonly ackIntent: Yuri1001AckIntent | null; readonly matchedSendObservation: number | null }
    | { readonly kind: 'get'; readonly record: QueueRecord | null }
    | { readonly kind: 'receive-service'; readonly removed: readonly number[] }
    | { readonly kind: 'send-service'; readonly retired: readonly number[];
        readonly markedAfterObservedFirstAttempts: readonly number[] };

export interface Yuri1001PrivateQueueStep {
    readonly observationIndex: number;
    readonly effect: QueueEffect;
    readonly state: Yuri1001PrivateQueueState;
}
export interface Yuri1001PrivateQueueResult {
    readonly kind: 'offline-observed-private-queue-reference';
    readonly initial: Yuri1001PrivateQueueState;
    readonly steps: readonly Yuri1001PrivateQueueStep[];
    readonly final: Yuri1001PrivateQueueState;
}

function record(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Invalid private queue observation record.');
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null)
        throw new Error('Invalid private queue observation record.');
    return value as Record<string, unknown>;
}
function keys(input: Record<string, unknown>, names: readonly string[]): void {
    const actual = Object.keys(input);
    if (actual.length !== names.length || names.some(k => !Object.prototype.hasOwnProperty.call(input, k)))
        throw new Error('Unsupported private queue observation fields.');
}
function integer(raw: unknown, min: number, max: number, label: string): number {
    if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < min || raw > max)
        throw new Error('Invalid private queue ' + label + '.');
    return raw;
}
function requireProfile(value: unknown): void {
    const profile = record(value);
    const expected = YURI_1001_PRIVATE_QUEUE_PROFILE;
    keys(profile, Object.keys(expected));
    if (Object.entries(expected).some(([key, v]) => profile[key] !== v))
        throw new Error('Require exact fresh direct retail 1.001 private queue profile.');
}
const next = (previous: number | null): number => previous === null ? 0 : previous + 1;

/** Trace reducer, not command execution. No data bytes, address selection,
 * clock observations or packet scheduling are accepted or produced. Each
 * invocation starts from a fresh single connection; unsupported trace
 * structure throws instead of returning a partially interpreted trace. */
export function reduceYuri1001PrivateQueueReference(profile: unknown, observations: unknown): Yuri1001PrivateQueueResult {
    requireProfile(profile);
    if (!Array.isArray(observations) || observations.length > YURI_1001_PRIVATE_OBSERVATION_LIMIT)
        throw new Error('Invalid private queue observation count.');
    let lastContiguousReceived: number | null = null;
    let lastReliableRead: number | null = null;
    let nextReliableSendId = 0, nextNoAckSendId = 0;
    let acceptedReliableReceives = 0, acceptedNoAckReceives = 0;
    let sendQueue: Yuri1001SendEntry[] = [];
    let receiveQueue: Yuri1001ReceiveEntry[] = [];
    const snapshot = (): Yuri1001PrivateQueueState => ({
        lastContiguousReceived, lastReliableRead, nextReliableSendId, nextNoAckSendId,
        acceptedReliableReceives, acceptedNoAckReceives,
        sendQueue: sendQueue.map(item => ({...item})),
        receiveQueue: receiveQueue.map(item => ({...item})),
    });
    const initial = snapshot(), steps: Yuri1001PrivateQueueStep[] = [];

    for (let index = 0; index < observations.length; index++) {
        const input = record(observations[index]);
        let effect: QueueEffect;
        if (input.kind === 'local-enqueue') {
            keys(input, ['kind', 'code', 'payloadLength']);
            const code = integer(input.code, 0, 1, 'local data code') as DataCode;
            // Hold oversized local copies; the source copies before the
            // queue's later length guard. This reference accepts safe input.
            const payloadLength = integer(input.payloadLength, 0, YURI_1001_PRIVATE_DATA_LIMIT, 'local payload length');
            const admitted = sendQueue.length < YURI_1001_PRIVATE_QUEUE_CAPACITY;
            let packetId: number | null = null;
            if (admitted) {
                if (code === 0) packetId = nextReliableSendId++;
                else packetId = nextNoAckSendId++;
                sendQueue.push({observationIndex: index, packetId, code, payloadLength, ackFlag: false});
            }
            effect = {kind: 'local-enqueue', admitted, packetId};
        } else if (input.kind === 'receive') {
            keys(input, ['kind', 'alreadyDispatched', 'code', 'packetId', 'payloadLength']);
            if (input.alreadyDispatched !== true) throw new Error('Require already-dispatched private receive observation.');
            const code = integer(input.code, 0, 2, 'inbound packet code') as PacketCode;
            const packetId = integer(input.packetId, 0, MAX_NONWRAP_ID, 'nonwrapping packet ID');
            const payloadLength = integer(input.payloadLength, 0, INBOUND_DATA_LIMIT, 'inbound payload length');
            if (code === 2 && payloadLength !== 0) throw new Error('Private ACK observation must be header-only.');

            const receiveEffect = (success: boolean, reason: ReceiveReason, ackIntent: Yuri1001AckIntent | null = null,
                matchedSendObservation: number | null = null): QueueEffect => ({
                    kind: 'receive', returnedSuccess: success, reason, ackIntent, matchedSendObservation,
                });
            const ack = (reason: ReliableAdmission): QueueEffect => receiveEffect(true, reason, {
                kind: 'descriptive-ack-intent', packetId, destinationByte: 0, reason,
            });

            if (code === 2) {
                const match = sendQueue.findIndex(item => item.code === 0 && item.packetId === packetId);
                if (match === -1) {
                    effect = receiveEffect(true, 'ack-unmatched');
                } else {
                    sendQueue[match] = {...sendQueue[match], ackFlag: true};
                    effect = receiveEffect(true, 'ack-matched', null, sendQueue[match].observationIndex);
                }
            } else if (code === 0 && lastContiguousReceived !== null && packetId <= lastContiguousReceived) {
                effect = ack('old-reliable');
            } else if (code === 0 && receiveQueue.some(item => item.code === 0 && item.packetId === packetId)) {
                effect = ack('queued-duplicate');
            } else {
                const free = YURI_1001_PRIVATE_QUEUE_CAPACITY - receiveQueue.length;
                // Reserve the last slot for the next missing reliable ID;
                // repeated noACK data are ordinary separate arrivals.
                if (free <= 1 && (code === 1 || packetId !== next(lastContiguousReceived))) {
                    effect = receiveEffect(false, 'reserve');
                } else if (free === 0) {
                    effect = receiveEffect(false, 'full');
                } else if (payloadLength > YURI_1001_PRIVATE_DATA_LIMIT) {
                    effect = receiveEffect(false, 'queue-size');
                } else {
                    receiveQueue.push({observationIndex: index, packetId, code, payloadLength, read: false});
                    if (code === 1) {
                        acceptedNoAckReceives++;
                        effect = receiveEffect(true, 'new-noack');
                    } else {
                        acceptedReliableReceives++;
                        // Only the newly closed contiguous gap advances the
                        // receipt frontier; buffered successors then count.
                        while (receiveQueue.some(item => item.code === 0 && item.packetId === next(lastContiguousReceived))) {
                            lastContiguousReceived = next(lastContiguousReceived);
                        }
                        effect = ack('new-reliable');
                    }
                }
            }
        } else if (input.kind === 'get') {
            keys(input, ['kind']);
            // Scan arrival order, not a sorted reliable queue plus a
            // separate noACK queue. The first eligible unread entry wins.
            const found = receiveQueue.findIndex(item => !item.read &&
                (item.code === 1 || item.packetId === next(lastReliableRead)));
            let received: QueueRecord | null = null;
            if (found !== -1) {
                const entry = receiveQueue[found];
                const item: QueueRecord = {
                    observationIndex: entry.observationIndex, packetId: entry.packetId,
                    code: entry.code, payloadLength: entry.payloadLength,
                };
                if (item.code === 0) lastReliableRead = item.packetId;
                receiveQueue[found] = {...item, read: true};
                received = item;
            }
            effect = {kind: 'get', record: received};
        } else if (input.kind === 'receive-service') {
            keys(input, ['kind']);
            // The last contiguous read record itself persists in the native
            // queue. Pruning is deliberately strict-less-than, not <=.
            const removed = receiveQueue.filter(item => item.read &&
                (item.code === 1 || (lastContiguousReceived !== null && item.packetId < lastContiguousReceived)))
                .map(item => item.observationIndex);
            receiveQueue = receiveQueue.filter(item => !removed.includes(item.observationIndex));
            effect = {kind: 'receive-service', removed};
        } else if (input.kind === 'send-service') {
            keys(input, ['kind', 'completedFirstNoAckAttempts']);
            if (!Array.isArray(input.completedFirstNoAckAttempts) ||
                input.completedFirstNoAckAttempts.length > YURI_1001_PRIVATE_QUEUE_CAPACITY)
                throw new Error('Invalid observed first noACK attempts.');
            // At the observed send-service call's entry, retire previously
            // flagged records. Then mark only explicitly observed completed
            // first noACK attempts in the remaining queue's insertion order.
            // No reliable retry, timing, callback outcome or send is inferred.
            const retired = sendQueue.filter(item => item.ackFlag).map(item => item.observationIndex);
            sendQueue = sendQueue.filter(item => !item.ackFlag);
            let previous = -1;
            const marked: number[] = [];
            for (const raw of input.completedFirstNoAckAttempts) {
                const packetId = integer(raw, 0, MAX_NONWRAP_ID, 'observed first noACK ID');
                const position = sendQueue.findIndex(item => item.code === 1 && item.packetId === packetId);
                if (position <= previous)
                    throw new Error('Observed first noACK attempt missing or not in queue scan order.');
                previous = position;
                sendQueue[position] = {...sendQueue[position], ackFlag: true};
                marked.push(sendQueue[position].observationIndex);
            }
            effect = {kind: 'send-service', retired, markedAfterObservedFirstAttempts: marked};
        } else {
            throw new Error('Unsupported private queue observation kind.');
        }
        steps.push({observationIndex: index, effect, state: snapshot()});
    }
    return {kind: 'offline-observed-private-queue-reference', initial, steps, final: snapshot()};
}
