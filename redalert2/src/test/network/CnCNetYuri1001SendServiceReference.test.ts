import {expect, test} from 'bun:test';
import {
    reduceYuri1001SendServiceReference as reduce,
    YURI_1001_SEND_SERVICE_PROFILE as profile,
    YURI_1001_SEND_SERVICE_TRACE_LIMIT as traceLimit,
    type Yuri1001ObservedServiceSettings,
    type Yuri1001SendServiceObservation,
    type Yuri1001SendServiceResult,
} from '@/network/cncnet/CnCNetYuri1001SendServiceReference';

const MAX = 0xffffffff;
const enqueue = (code: 0 | 1, packetId: number): Yuri1001SendServiceObservation =>
    ({kind: 'admitted-enqueue', code, packetId});
const markedAck = (entryObservationIndex: number, packetId: number): Yuri1001SendServiceObservation =>
    ({kind: 'observed-reliable-ack-flag', entryObservationIndex, packetId});
const settings = (retryDelta: number, maxRetries: number, timeout: number): Yuri1001ObservedServiceSettings =>
    ({retryDelta, maxRetries, timeout});
type TickPair = readonly [number, number];
const service = (parameters: Yuri1001ObservedServiceSettings, cleanup: readonly TickPair[], scan: readonly TickPair[]): Yuri1001SendServiceObservation =>
    ({kind: 'combined-service', settings: parameters,
        cleanupTicks: cleanup.map(([entryObservationIndex, tickCount]) => ({entryObservationIndex, tickCount})),
        scanTicks: scan.map(([entryObservationIndex, tickCount]) => ({entryObservationIndex, tickCount}))});
const run = (...events: Yuri1001SendServiceObservation[]) => reduce(profile, events);
const effectAt = (r: Yuri1001SendServiceResult, i: number) => {
    const effect = r.steps[i].effect;
    if (effect.kind !== 'combined-service') throw new Error('Expected explicit service observation');
    return effect;
};
const intent = (entryObservationIndex: number, code: 0 | 1, packetId: number,
    tickCount: number, attemptNumber: number, firstAttempt: boolean) => ({
    kind: 'descriptive-send-attempt-intent', entryObservationIndex, code, packetId,
    tickCount, attemptNumber, firstAttempt,
});

test('fresh timing reference initializes only from successful enqueue observations', () => {
    const r = run(enqueue(0, 0), enqueue(1, 0), enqueue(0, 1));
    expect(r.initial).toEqual({
        lastObservedTickCount: null, nextReliableId: 0, nextNoAckId: 0, resendCount: 0, sendQueue: [],
    });
    expect(r.final).toEqual({
        lastObservedTickCount: null, nextReliableId: 2, nextNoAckId: 1, resendCount: 0,
        sendQueue: [
            {entryObservationIndex: 0, code: 0, packetId: 0, ackFlag: false, undeliverableFlag: false, firstTime: 0, lastTime: 0, attemptCount: 0},
            {entryObservationIndex: 1, code: 1, packetId: 0, ackFlag: false, undeliverableFlag: false, firstTime: 0, lastTime: 0, attemptCount: 0},
            {entryObservationIndex: 2, code: 0, packetId: 1, ackFlag: false, undeliverableFlag: false, firstTime: 0, lastTime: 0, attemptCount: 0},
        ],
    });
});

test('literal A: per-entry tick samples, strict retry threshold, NOACK mark/next cleanup and reliable delay', () => {
    const p = settings(5, MAX, MAX);
    const r = run(enqueue(0, 0), enqueue(1, 0),
        service(p, [], [[0, 5], [1, 6]]),
        service(p, [], [[0, 6]]),
        service(p, [], [[0, 11]]),
        service(p, [], [[0, 12]]),
        markedAck(0, 0), service(p, [[0, 15]], []));
    expect(effectAt(r, 2).scans).toEqual([
        {entryObservationIndex: 0, tickCount: 5, elapsedSincePreviousAttempt: 5, attemptIntent: null, attemptLimitExceeded: false, timeoutExceeded: false},
        {entryObservationIndex: 1, tickCount: 6, elapsedSincePreviousAttempt: 6, attemptIntent: intent(1, 1, 0, 6, 1, true), attemptLimitExceeded: false, timeoutExceeded: false},
    ]);
    expect(r.steps[2].state.sendQueue).toEqual([
        {entryObservationIndex: 0, code: 0, packetId: 0, ackFlag: false, undeliverableFlag: false, firstTime: 0, lastTime: 0, attemptCount: 0},
        {entryObservationIndex: 1, code: 1, packetId: 0, ackFlag: true, undeliverableFlag: false, firstTime: 6, lastTime: 6, attemptCount: 1},
    ]);
    expect(effectAt(r, 3)).toMatchObject({retired: [1], reliableCleanupDelays: [], receiveServiceInvoked: true});
    expect(effectAt(r, 3).scans[0].attemptIntent).toEqual(intent(0, 0, 0, 6, 1, true));
    expect(effectAt(r, 4).scans[0].attemptIntent).toBeNull();
    expect(r.steps[4].state.sendQueue[0]).toMatchObject({firstTime: 6, lastTime: 6, attemptCount: 1});
    expect(effectAt(r, 5).scans[0].attemptIntent).toEqual(intent(0, 0, 0, 12, 2, false));
    expect(r.steps[5].state.sendQueue[0]).toMatchObject({firstTime: 6, lastTime: 12, attemptCount: 2, ackFlag: false});
    expect(r.steps[5].state.resendCount).toBe(1);
    expect(r.steps[6].state.sendQueue[0].ackFlag).toBe(true);
    expect(effectAt(r, 7)).toEqual({
        kind: 'combined-service', retired: [0], reliableCleanupDelays: [{entryObservationIndex: 0, tickCount: 15, rawDelay: 9}],
        scans: [], returnedSuccess: true, receiveServiceInvoked: true,
    });
    expect(r.final.sendQueue).toEqual([]);
    expect(r.final.lastObservedTickCount).toBe(15);
});

test('literal B: actual observed ACK flag before first attempt gives cleanup delay from zero firstTime', () => {
    const r = run(enqueue(0, 0), markedAck(0, 0), markedAck(0, 0),
        service(settings(8, MAX, MAX), [[0, 7]], []));
    expect(r.steps[2].state.sendQueue[0]).toMatchObject({ackFlag: true, firstTime: 0, lastTime: 0, attemptCount: 0});
    expect(effectAt(r, 3)).toEqual({
        kind: 'combined-service', retired: [0], reliableCleanupDelays: [{entryObservationIndex: 0, tickCount: 7, rawDelay: 7}],
        scans: [], returnedSuccess: true, receiveServiceInvoked: true,
    });
    expect(r.final.resendCount).toBe(0);
});

test('literal C: attempt limit is strict, timeout equality holds, sticky undeliverable differs from local service result', () => {
    const r = run(enqueue(0, 0),
        service(settings(0, 1, 0), [], [[0, 10]]),
        service(settings(0, 1, 1), [], [[0, 11]]),
        service(settings(0, 1, 1), [], [[0, 11]]),
        service(settings(0, MAX, MAX), [], [[0, 12]]));
    expect(effectAt(r, 1)).toMatchObject({returnedSuccess: true, receiveServiceInvoked: true});
    expect(effectAt(r, 1).scans[0]).toMatchObject({attemptLimitExceeded: false, timeoutExceeded: false, attemptIntent: intent(0, 0, 0, 10, 1, true)});
    expect(effectAt(r, 2)).toMatchObject({returnedSuccess: false, receiveServiceInvoked: false});
    expect(effectAt(r, 2).scans[0]).toMatchObject({attemptLimitExceeded: true, timeoutExceeded: false, attemptIntent: intent(0, 0, 0, 11, 2, false)});
    expect(r.steps[2].state.sendQueue[0]).toMatchObject({undeliverableFlag: true, firstTime: 10, lastTime: 11, attemptCount: 2});
    expect(effectAt(r, 3)).toMatchObject({returnedSuccess: true, receiveServiceInvoked: true});
    expect(effectAt(r, 3).scans[0]).toMatchObject({attemptLimitExceeded: false, timeoutExceeded: false, attemptIntent: null});
    expect(r.steps[3].state.sendQueue).toEqual(r.steps[2].state.sendQueue);
    expect(effectAt(r, 4).scans[0]).toMatchObject({attemptLimitExceeded: false, timeoutExceeded: false, attemptIntent: intent(0, 0, 0, 12, 3, false)});
    expect(effectAt(r, 4)).toMatchObject({returnedSuccess: true, receiveServiceInvoked: true});
    expect(r.final.sendQueue[0]).toMatchObject({undeliverableFlag: true, firstTime: 10, lastTime: 12, attemptCount: 3});
    expect(r.final.resendCount).toBe(2);
});

test('literal D: timeout equality then crossing, and no timeout on nonattempt service despite time since first', () => {
    const p = settings(0, MAX, 3);
    const elapsed = run(enqueue(0, 0), service(p, [], [[0, 10]]), service(p, [], [[0, 13]]), service(p, [], [[0, 14]]));
    expect(effectAt(elapsed, 2).scans[0]).toMatchObject({attemptLimitExceeded: false, timeoutExceeded: false});
    expect(effectAt(elapsed, 2).returnedSuccess).toBe(true);
    expect(effectAt(elapsed, 3).scans[0]).toMatchObject({attemptLimitExceeded: false, timeoutExceeded: true});
    expect(effectAt(elapsed, 3)).toMatchObject({returnedSuccess: false, receiveServiceInvoked: false});
    expect(elapsed.final.sendQueue[0]).toMatchObject({firstTime: 10, lastTime: 14, attemptCount: 3, undeliverableFlag: true});
    const skipped = run(enqueue(0, 0), service(p, [], [[0, 10]]),
        service(settings(100, MAX, 3), [], [[0, 20]]), service(p, [], [[0, 20]]));
    expect(effectAt(skipped, 2).scans[0]).toMatchObject({elapsedSincePreviousAttempt: 10, attemptIntent: null, timeoutExceeded: false});
    expect(effectAt(skipped, 2).returnedSuccess).toBe(true);
    expect(skipped.steps[2].state.sendQueue[0]).toMatchObject({firstTime: 10, lastTime: 10, attemptCount: 1, undeliverableFlag: false});
    expect(effectAt(skipped, 3).scans[0]).toMatchObject({attemptIntent: intent(0, 0, 0, 20, 2, false), timeoutExceeded: true});
    expect(effectAt(skipped, 3).receiveServiceInvoked).toBe(false);
});

test('literal E: finite zero attempt limit fails but full scan continues, NOACK still marks and retires', () => {
    const r = run(enqueue(0, 0), enqueue(0, 1), enqueue(1, 0),
        service(settings(0, 0, MAX), [], [[0, 1], [1, 2], [2, 3]]),
        service(settings(0, MAX, MAX), [], [[0, 4], [1, 5]]));
    const bad = effectAt(r, 3);
    expect(bad.scans.map(s => s.attemptIntent)).toEqual([
        intent(0, 0, 0, 1, 1, true), intent(1, 0, 1, 2, 1, true), intent(2, 1, 0, 3, 1, true),
    ]);
    expect(bad.scans.map(s => [s.attemptLimitExceeded, s.timeoutExceeded])).toEqual([[true, false], [true, false], [true, false]]);
    expect(bad).toMatchObject({returnedSuccess: false, receiveServiceInvoked: false});
    expect(r.steps[3].state.sendQueue.map(e => [e.ackFlag, e.undeliverableFlag])).toEqual([[false, true], [false, true], [true, true]]);
    expect(effectAt(r, 4)).toMatchObject({retired: [2], reliableCleanupDelays: [], returnedSuccess: true, receiveServiceInvoked: true});
    expect(r.final.sendQueue.map(e => [e.attemptCount, e.undeliverableFlag])).toEqual([[2, true], [2, true]]);
    expect(r.final.resendCount).toBe(2);
});

test('literal F: zero tick equality, full uint32 threshold, positive no-wrap observations and wrap rejection', () => {
    const r = run(enqueue(0, 0), service(settings(0, MAX, MAX), [], [[0, 0]]), service(settings(0, MAX, MAX), [], [[0, 1]]));
    expect(effectAt(r, 1).scans[0].attemptIntent).toBeNull();
    expect(effectAt(r, 2).scans[0].attemptIntent).toEqual(intent(0, 0, 0, 1, 1, true));
    const high = run(enqueue(0, 0), service(settings(MAX, MAX, MAX), [], [[0, MAX - 1]]),
        service(settings(MAX, MAX, MAX), [], [[0, MAX]]));
    expect(effectAt(high, 1).scans[0].attemptIntent).toBeNull();
    expect(effectAt(high, 2).scans[0]).toMatchObject({elapsedSincePreviousAttempt: MAX, attemptIntent: null});
    expect(high.final.lastObservedTickCount).toBe(MAX);
    expect(high.final.sendQueue[0].attemptCount).toBe(0);
    // A high positive first attempt and a high nonwrapping retry remain
    // ordinary exact unsigned differences, not signed bitwise values.
    const upper = run(enqueue(0, 0), service(settings(0, MAX, MAX), [], [[0, MAX - 1]]),
        service(settings(0, MAX, MAX), [], [[0, MAX]]));
    expect(upper.final.sendQueue[0]).toMatchObject({firstTime: MAX - 1, lastTime: MAX, attemptCount: 2});
    expect(() => run(enqueue(0, 0), service(settings(MAX, MAX, MAX), [], [[0, MAX]]),
        service(settings(MAX, MAX, MAX), [], [[0, 0]]))).toThrow(/wrap\/decrease/);
});

test('cleanup samples are only for flagged reliable records in queue order, before any scan sample', () => {
    const p = settings(1, MAX, MAX);
    const r = run(enqueue(0, 0), enqueue(1, 0), enqueue(0, 1), enqueue(1, 1),
        service(p, [], [[0, 1], [1, 2], [2, 2], [3, 2]]),
        markedAck(2, 1), markedAck(0, 0), service(p, [[0, 4], [2, 5]], []));
    expect(effectAt(r, 7)).toEqual({
        kind: 'combined-service', retired: [0, 1, 2, 3],
        reliableCleanupDelays: [
            {entryObservationIndex: 0, tickCount: 4, rawDelay: 4},
            {entryObservationIndex: 2, tickCount: 5, rawDelay: 3},
        ],
        scans: [], returnedSuccess: true, receiveServiceInvoked: true,
    });
    expect(r.final.sendQueue).toEqual([]);
    expect(r.final.lastObservedTickCount).toBe(5);
});

test('both finite guards can fail on the same attempted record', () => {
    const r = run(enqueue(0, 0), service(settings(0, MAX, MAX), [], [[0, 9]]),
        service(settings(0, 1, 1), [], [[0, 11]]));
    expect(effectAt(r, 2).scans[0]).toMatchObject({attemptLimitExceeded: true, timeoutExceeded: true});
    expect(effectAt(r, 2).receiveServiceInvoked).toBe(false);
});

test('identity/sample count/order/decreasing clock fail closed', () => {
    const p = settings(0, MAX, MAX);
    for (const trace of [
        [service(p, [], [[0, 1]])],
        [enqueue(0, 0), service(p, [], [])],
        [enqueue(0, 0), service(p, [], [[1, 1]])],
        [enqueue(0, 0), service(p, [[0, 1]], [[0, 2]])],
        [enqueue(0, 0), markedAck(0, 0), service(p, [], [])],
        [enqueue(0, 0), markedAck(0, 0), service(p, [[0, 1]], [[0, 1]])],
        [enqueue(0, 0), enqueue(1, 0), service(p, [], [[1, 1], [0, 2]])],
        [enqueue(0, 0), enqueue(1, 0), service(p, [], [[0, 2], [1, 1]])],
        [enqueue(0, 0), enqueue(0, 1), markedAck(0, 0), service(p, [[0, 3]], [[1, 2]])],
        [enqueue(1, 0), service(p, [], [[0, 1]]), service(p, [[0, 2]], [])],
        [enqueue(0, 0), service(p, [], [[0, -1]])],
        [enqueue(0, 0), service(p, [], [[0, MAX + 1]])],
        [enqueue(0, 0), service(p, [], [[0, 1.5]])],
    ]) expect(() => run(...trace)).toThrow(/[Pp]rivate send-service/);
});

test('invalid observed successful admissions and prior reliable ACK mutations reject', () => {
    const p = settings(0, MAX, MAX);
    for (const trace of [
        [enqueue(0, 1)], [enqueue(1, 0), enqueue(1, 0)], [enqueue(0, MAX)], [markedAck(0, 0)],
        [enqueue(1, 0), markedAck(0, 0)], [enqueue(0, 0), markedAck(1, 0)], [enqueue(0, 0), markedAck(0, 1)],
        [enqueue(0, 0), markedAck(0, 0), service(p, [[0, 1]], []), markedAck(0, 0)],
        [...Array.from({length: 33}, (_, i) => enqueue(1, i))],
    ]) expect(() => run(...trace)).toThrow(/private send-service/);
    expect(run(...Array.from({length: 32}, (_, i) => enqueue(0, i))).final.sendQueue).toHaveLength(32);
});

test('exact declared source/profile, explicit unsigned timing settings, bounded trace, unknown fields not accepted', () => {
    for (const key of Object.keys(profile)) {
        const wrong: Record<string, unknown> = {...profile};
        delete wrong[key];
        expect(() => reduce(wrong, [])).toThrow(/private send-service/);
        wrong[key] = 'other';
        expect(() => reduce(wrong, [])).toThrow(/private send-service/);
    }
    expect(() => reduce({...profile, defaultTiming: true}, [])).toThrow(/private send-service/);
    expect(() => reduce(profile, new Array(traceLimit + 1))).toThrow(/trace length/);
    const p = settings(0, MAX, MAX);
    for (const value of [
        null, {}, [], {kind: 'clock'}, {kind: 'send', bytes: []},
        {...service(p, [], []), actualSendResult: true},
        {kind: 'combined-service', settings: {retryDelta: 0, maxRetries: MAX}, cleanupTicks: [], scanTicks: []},
        service(settings(-1, MAX, MAX), [], []), service(settings(0, -1, MAX), [], []),
        service(settings(0, MAX + 1, MAX), [], []), service(settings(0, MAX, NaN), [], []),
        {kind: 'combined-service', settings: p, cleanupTicks: [], scanTicks: null},
        {kind: 'admitted-enqueue', code: 2, packetId: 0}, {kind: 'reset'},
    ]) expect(() => reduce(profile, [value])).toThrow(/private send-service/);
    const alien = {get kind() {throw new Error('must not call getter');}};
    expect(() => reduce(profile, [alien])).toThrow(/private send-service properties/);
});

test('authored trace is deterministic, projections are copied and no callback, data bytes or real clock are involved', () => {
    const trace = [enqueue(1, 0), service(settings(0, MAX, MAX), [], [[0, 5]]),
        service(settings(0, MAX, MAX), [], [])];
    const r = reduce(profile, trace);
    expect(r).toEqual(reduce(profile, trace));
    expect(r.steps[0].state.sendQueue[0]).toMatchObject({attemptCount: 0, ackFlag: false, firstTime: 0});
    expect(r.steps[1].state.sendQueue[0]).toMatchObject({attemptCount: 1, ackFlag: true, firstTime: 5});
    expect(r.final.sendQueue).toEqual([]);
    expect(trace[1]).toEqual(service(settings(0, MAX, MAX), [], [[0, 5]]));
});
