// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Offline reference for already-observed send-service timing boundaries of
 * one retail CD Yuri's Revenge 1.001 direct private connection. Independently
 * expressed community ra2-decomp facts; see
 * docs/CnCNetYuri1001SendServiceReference.md for pinned source/provenance.
 * This code never reads a clock, writes a packet, invokes a send callback,
 * admits received packets, schedules retries or manipulates a live queue.
 */
export const YURI_1001_SEND_SERVICE_PROFILE = Object.freeze({
    format: 'yr-retail-1001-cd-observed-private-send-service-1',
    sourceCommit: 'c2166a428ebb1393ed1ec78b404eecdb1d9e803d',
    executableMd5: '937b14db32f07ee47e92a8114ebdbdde',
    executableSize: 4_813_072,
    session: 'GAME_INTERNET',
    viaPacketRouter: false,
    freshSinglePrivateConnection: true,
    noReentrantQueueActivity: true,
    settingsStableWithinService: true,
    observationBoundary: 'native-combined-connection-service',
    clockBoundary: 'ordered-uint32-tick-count-samples-no-wrap',
} as const);
export const YURI_1001_SEND_SERVICE_TRACE_LIMIT = 4096;
const CAPACITY = 32;
const UINT32_MAX = 0xffffffff;

type DataCode = 0 | 1;
export interface Yuri1001ObservedServiceTick {
    /** Trace index of the explicitly observed successful local enqueue. */
    readonly entryObservationIndex: number;
    readonly tickCount: number;
}
export interface Yuri1001ObservedServiceSettings {
    readonly retryDelta: number;
    readonly maxRetries: number;
    readonly timeout: number;
}
export type Yuri1001SendServiceObservation =
    | { readonly kind: 'admitted-enqueue'; readonly code: DataCode; readonly packetId: number }
    | { readonly kind: 'observed-reliable-ack-flag'; readonly entryObservationIndex: number; readonly packetId: number }
    | { readonly kind: 'combined-service'; readonly settings: Yuri1001ObservedServiceSettings;
        readonly cleanupTicks: readonly Yuri1001ObservedServiceTick[];
        readonly scanTicks: readonly Yuri1001ObservedServiceTick[] };

export interface Yuri1001ObservedSendEntry {
    readonly entryObservationIndex: number;
    readonly code: DataCode;
    readonly packetId: number;
    readonly ackFlag: boolean;
    readonly undeliverableFlag: boolean;
    readonly firstTime: number;
    readonly lastTime: number;
    readonly attemptCount: number;
}
export interface Yuri1001SendServiceState {
    readonly lastObservedTickCount: number | null;
    readonly nextReliableId: number;
    readonly nextNoAckId: number;
    readonly resendCount: number;
    readonly sendQueue: readonly Yuri1001ObservedSendEntry[];
}
export interface Yuri1001SendAttemptIntent {
    readonly kind: 'descriptive-send-attempt-intent';
    readonly entryObservationIndex: number;
    readonly code: DataCode;
    readonly packetId: number;
    readonly tickCount: number;
    readonly attemptNumber: number;
    readonly firstAttempt: boolean;
}
export interface Yuri1001SendServiceScan {
    readonly entryObservationIndex: number;
    readonly tickCount: number;
    readonly elapsedSincePreviousAttempt: number;
    readonly attemptIntent: Yuri1001SendAttemptIntent | null;
    /** The current attempt tripped these guards, not sticky prior state. */
    readonly attemptLimitExceeded: boolean;
    readonly timeoutExceeded: boolean;
}
export type Yuri1001SendServiceEffect =
    | { readonly kind: 'admitted-enqueue'; readonly entryObservationIndex: number }
    | { readonly kind: 'observed-reliable-ack-flag'; readonly entryObservationIndex: number }
    | { readonly kind: 'combined-service'; readonly retired: readonly number[];
        readonly reliableCleanupDelays: readonly {entryObservationIndex: number; tickCount: number; rawDelay: number}[];
        readonly scans: readonly Yuri1001SendServiceScan[];
        /** Native combined service would enter its receive phase, not actually prune anything here. */
        readonly receiveServiceInvoked: boolean;
        readonly returnedSuccess: boolean };
export interface Yuri1001SendServiceResult {
    readonly kind: 'offline-observed-private-send-service-reference';
    readonly initial: Yuri1001SendServiceState;
    readonly steps: readonly {
        readonly observationIndex: number;
        readonly effect: Yuri1001SendServiceEffect;
        readonly state: Yuri1001SendServiceState;
    }[];
    readonly final: Yuri1001SendServiceState;
}

function record(raw: unknown): Record<string, unknown> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        throw new Error('Invalid observed private send-service record.');
    const prototype = Object.getPrototypeOf(raw);
    if (prototype !== Object.prototype && prototype !== null)
        throw new Error('Invalid observed private send-service record.');
    const own = Reflect.ownKeys(raw);
    if (own.some(key => typeof key !== 'string' || !Object.prototype.hasOwnProperty.call(
        Object.getOwnPropertyDescriptor(raw, key), 'value')))
        throw new Error('Unsupported observed private send-service properties.');
    return raw as Record<string, unknown>;
}
function keys(value: Record<string, unknown>, expected: readonly string[]): void {
    const actual = Reflect.ownKeys(value);
    if (actual.length !== expected.length || expected.some(k => !Object.prototype.hasOwnProperty.call(value, k)))
        throw new Error('Unsupported observed private send-service fields.');
}
function uint(raw: unknown, max: number, label: string): number {
    if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < 0 || raw > max)
        throw new Error('Invalid observed private send-service ' + label + '.');
    return raw;
}
function requireProfile(raw: unknown): void {
    const profile = record(raw);
    keys(profile, Object.keys(YURI_1001_SEND_SERVICE_PROFILE));
    if (Object.entries(YURI_1001_SEND_SERVICE_PROFILE).some(([key, v]) => profile[key] !== v))
        throw new Error('Require exact fresh direct observed retail 1.001 private send-service profile.');
}
function readSettings(value: unknown): Yuri1001ObservedServiceSettings {
    const raw = record(value);
    keys(raw, ['retryDelta', 'maxRetries', 'timeout']);
    return {
        retryDelta: uint(raw.retryDelta, UINT32_MAX, 'RetryDelta'),
        maxRetries: uint(raw.maxRetries, UINT32_MAX, 'MaxRetries'),
        timeout: uint(raw.timeout, UINT32_MAX, 'Timeout'),
    };
}

/** Interpret abstract successful enqueue / ACK flag observations plus
 * explicit samples from an observed Service invocation. All state starts
 * fresh, and invalid structure throws rather than returning partial results.
 * No implicit time, defaults, network activity or retry scheduling. */
export function reduceYuri1001SendServiceReference(profile: unknown, observations: unknown): Yuri1001SendServiceResult {
    requireProfile(profile);
    if (!Array.isArray(observations) || observations.length > YURI_1001_SEND_SERVICE_TRACE_LIMIT)
        throw new Error('Invalid observed private send-service trace length.');

    let lastObservedTickCount: number | null = null;
    let nextReliableId = 0, nextNoAckId = 0, resendCount = 0;
    let sendQueue: Yuri1001ObservedSendEntry[] = [];
    const snapshot = (): Yuri1001SendServiceState => ({
        lastObservedTickCount, nextReliableId, nextNoAckId, resendCount,
        sendQueue: sendQueue.map(e => ({...e})),
    });
    const initial = snapshot();
    const steps: Array<{
        observationIndex: number; effect: Yuri1001SendServiceEffect; state: Yuri1001SendServiceState;
    }> = [];

    function sampleTicks(raw: unknown, expected: readonly Yuri1001ObservedSendEntry[]): number[] {
        if (!Array.isArray(raw) || raw.length !== expected.length || raw.length > CAPACITY)
            throw new Error('Observed private send-service sample count mismatch.');
        return expected.map((entry, i) => {
            const sample = record(raw[i]);
            keys(sample, ['entryObservationIndex', 'tickCount']);
            if (uint(sample.entryObservationIndex, YURI_1001_SEND_SERVICE_TRACE_LIMIT - 1, 'sample identity') !==
                entry.entryObservationIndex)
                throw new Error('Observed private send-service sample identity/order mismatch.');
            const tickCount = uint(sample.tickCount, UINT32_MAX, 'TickCount sample');
            if (lastObservedTickCount !== null && tickCount < lastObservedTickCount)
                throw new Error('Observed private send-service TickCount wrap/decrease is out of scope.');
            lastObservedTickCount = tickCount;
            return tickCount;
        });
    }

    for (let index = 0; index < observations.length; index++) {
        const input = record(observations[index]);
        let effect: Yuri1001SendServiceEffect;
        if (input.kind === 'admitted-enqueue') {
            keys(input, ['kind', 'code', 'packetId']);
            const code = uint(input.code, 1, 'data code') as DataCode;
            const packetId = uint(input.packetId, UINT32_MAX - 1, 'nonwrapping packet ID');
            if (sendQueue.length === CAPACITY || packetId !== (code === 0 ? nextReliableId : nextNoAckId))
                throw new Error('Inconsistent observed private send-service successful enqueue.');
            // The caller already observed native admission; only validate
            // coherence with the declared fresh nonwrapping connection.
            if (code === 0) nextReliableId++;
            else nextNoAckId++;
            sendQueue.push({
                entryObservationIndex: index, code, packetId, ackFlag: false, undeliverableFlag: false,
                firstTime: 0, lastTime: 0, attemptCount: 0,
            });
            effect = {kind: 'admitted-enqueue', entryObservationIndex: index};
        } else if (input.kind === 'observed-reliable-ack-flag') {
            keys(input, ['kind', 'entryObservationIndex', 'packetId']);
            const entryObservationIndex = uint(input.entryObservationIndex, YURI_1001_SEND_SERVICE_TRACE_LIMIT - 1, 'ACK identity');
            const packetId = uint(input.packetId, UINT32_MAX - 1, 'nonwrapping ACK ID');
            const position = sendQueue.findIndex(e => e.entryObservationIndex === entryObservationIndex &&
                e.code === 0 && e.packetId === packetId);
            if (position < 0) throw new Error('Inconsistent observed private send-service reliable ACK flag.');
            // Native Receive_Packet can mark a reliable send entry even
            // before its first attempt. This is an observed flag mutation,
            // not receiving/matching a raw acknowledgment ourselves.
            sendQueue[position] = {...sendQueue[position], ackFlag: true};
            effect = {kind: 'observed-reliable-ack-flag', entryObservationIndex};
        } else if (input.kind === 'combined-service') {
            keys(input, ['kind', 'settings', 'cleanupTicks', 'scanTicks']);
            const settings = readSettings(input.settings);
            const flagged = sendQueue.filter(entry => entry.ackFlag);
            const survivors = sendQueue.filter(entry => !entry.ackFlag);
            const timedCleanup = flagged.filter(entry => entry.code === 0);
            // Native takes cleanup samples before scan samples. NOACK
            // retirement does not consume a TickCount observation.
            const cleanup = sampleTicks(input.cleanupTicks, timedCleanup);
            const scan = sampleTicks(input.scanTicks, survivors);
            const reliableCleanupDelays = timedCleanup.map((entry, i) => ({
                entryObservationIndex: entry.entryObservationIndex,
                tickCount: cleanup[i], rawDelay: cleanup[i] - entry.firstTime,
            }));
            let badThisService = false;
            const scans: Yuri1001SendServiceScan[] = [];

            sendQueue = survivors.map((entry, i) => {
                const tickCount = scan[i];
                // Samples are uint32, and decrease is rejected above;
                // all differences here are nonnegative exact integers.
                const elapsedSincePreviousAttempt = tickCount - entry.lastTime;
                let attemptIntent: Yuri1001SendAttemptIntent | null = null;
                let attemptLimitExceeded = false, timeoutExceeded = false;
                let updated = entry;
                if (elapsedSincePreviousAttempt > settings.retryDelta) {
                    const firstAttempt = entry.attemptCount === 0;
                    const firstTime = firstAttempt ? tickCount : entry.firstTime;
                    const attemptNumber = entry.attemptCount + 1;
                    if (!firstAttempt) resendCount++;

                    attemptLimitExceeded = settings.maxRetries !== UINT32_MAX && attemptNumber > settings.maxRetries;
                    timeoutExceeded = settings.timeout !== UINT32_MAX && tickCount - firstTime > settings.timeout;
                    const newlyBad = attemptLimitExceeded || timeoutExceeded;
                    badThisService = badThisService || newlyBad;
                    updated = {
                        ...entry, firstTime, lastTime: tickCount, attemptCount: attemptNumber,
                        ackFlag: firstAttempt && entry.code === 1,
                        undeliverableFlag: entry.undeliverableFlag || newlyBad,
                    };
                    attemptIntent = {
                        kind: 'descriptive-send-attempt-intent', entryObservationIndex: entry.entryObservationIndex,
                        code: entry.code, packetId: entry.packetId, tickCount, attemptNumber, firstAttempt,
                    };
                }
                scans.push({entryObservationIndex: entry.entryObservationIndex, tickCount, elapsedSincePreviousAttempt,
                    attemptIntent, attemptLimitExceeded, timeoutExceeded});
                // Even a failed guard does not skip later records. Sticky
                // undeliverable state does not by itself fail this service.
                return updated;
            });
            effect = {
                kind: 'combined-service', retired: flagged.map(entry => entry.entryObservationIndex),
                reliableCleanupDelays, scans,
                receiveServiceInvoked: !badThisService, returnedSuccess: !badThisService,
            };
        } else {
            throw new Error('Unsupported observed private send-service kind.');
        }
        steps.push({observationIndex: index, effect, state: snapshot()});
    }
    return {kind: 'offline-observed-private-send-service-reference', initial, steps, final: snapshot()};
}
