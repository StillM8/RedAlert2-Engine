import {expect, test} from 'bun:test';
import {
    reduceYuri1001PrivateQueueReference as reduce,
    YURI_1001_PRIVATE_QUEUE_PROFILE as profile,
    YURI_1001_PRIVATE_QUEUE_CAPACITY as capacity,
    YURI_1001_PRIVATE_DATA_LIMIT as dataLimit,
    YURI_1001_PRIVATE_OBSERVATION_LIMIT as traceLimit,
    type Yuri1001QueueObservation,
} from '@/network/cncnet/CnCNetYuri1001PrivateQueueReference';

const receive = (code: 0 | 1 | 2, packetId: number, payloadLength = code === 2 ? 0 : 8): Yuri1001QueueObservation =>
    ({kind: 'receive', alreadyDispatched: true, code, packetId, payloadLength});
const enqueue = (code: 0 | 1, payloadLength = 8): Yuri1001QueueObservation =>
    ({kind: 'local-enqueue', code, payloadLength});
const get: Yuri1001QueueObservation = {kind: 'get'};
const prune: Yuri1001QueueObservation = {kind: 'receive-service'};
const service = (...completedFirstNoAckAttempts: number[]): Yuri1001QueueObservation =>
    ({kind: 'send-service', completedFirstNoAckAttempts});
const run = (...observations: Yuri1001QueueObservation[]) => reduce(profile, observations);
const intent = (packetId: number, reason: 'new-reliable' | 'old-reliable' | 'queued-duplicate') => ({
    kind: 'descriptive-ack-intent', packetId, destinationByte: 0, reason,
});

test('retail fresh private state, separate send counters, no spontaneous ACK or send', () => {
    expect(capacity).toBe(32);
    expect(dataLimit).toBe(558);
    const r = run(get, enqueue(0), enqueue(1), enqueue(0), enqueue(1));
    expect(r.initial).toEqual({
        lastContiguousReceived: null, lastReliableRead: null,
        nextReliableSendId: 0, nextNoAckSendId: 0, acceptedReliableReceives: 0, acceptedNoAckReceives: 0,
        sendQueue: [], receiveQueue: [],
    });
    expect(r.steps[0].effect).toEqual({kind: 'get', record: null});
    expect(r.final.sendQueue.map(e => [e.code, e.packetId, e.ackFlag])).toEqual([
        [0, 0, false], [1, 0, false], [0, 1, false], [1, 1, false],
    ]);
    expect([r.final.nextReliableSendId, r.final.nextNoAckSendId]).toEqual([2, 2]);
    expect(r.final.receiveQueue).toEqual([]);
});

test('retail reliable receipt and application read frontiers are separate, get scans arrival order', () => {
    const r = run(
        receive(0, 2), receive(0, 1), get, receive(1, 42), get,
        receive(0, 2, 19), receive(1, 42), receive(0, 0),
        get, get, get, get, get, prune, receive(0, 0), receive(0, 3), prune, get, prune,
    );
    expect(r.steps[0].effect).toMatchObject({reason: 'new-reliable', ackIntent: intent(2, 'new-reliable')});
    expect(r.steps[1].state.lastContiguousReceived).toBeNull();
    expect(r.steps[2].effect).toEqual({kind: 'get', record: null});
    expect(r.steps[3].effect).toMatchObject({reason: 'new-noack', ackIntent: null});
    expect(r.steps[4].effect).toMatchObject({record: {observationIndex: 3, code: 1, packetId: 42}});
    expect(r.steps[5].effect).toMatchObject({reason: 'queued-duplicate', ackIntent: intent(2, 'queued-duplicate')});
    expect(r.steps[5].state.receiveQueue).toEqual(r.steps[4].state.receiveQueue);
    expect(r.steps[7].state.lastContiguousReceived).toBe(2);
    expect(r.steps[7].state.lastReliableRead).toBeNull();
    expect(r.steps[7].state.receiveQueue.map(e => [e.code, e.packetId])).toEqual([
        [0, 2], [0, 1], [1, 42], [1, 42], [0, 0],
    ]);
    expect(r.steps[8].effect).toMatchObject({record: {observationIndex: 6, code: 1, packetId: 42}});
    for (const [index, packetId, observationIndex] of [[9, 0, 7], [10, 1, 1], [11, 2, 0]]) {
        expect(r.steps[index].effect).toMatchObject({record: {code: 0, packetId, observationIndex}});
        expect(r.steps[index].state.lastReliableRead).toBe(packetId);
        expect(r.steps[index].state.receiveQueue).toHaveLength(5);
    }
    expect(r.steps[12].effect).toEqual({kind: 'get', record: null});
    expect(r.steps[13].effect).toEqual({kind: 'receive-service', removed: [1, 3, 6, 7]});
    expect(r.steps[13].state.receiveQueue.map(e => [e.packetId, e.read])).toEqual([[2, true]]);
    expect(r.steps[14].effect).toMatchObject({reason: 'old-reliable', ackIntent: intent(0, 'old-reliable')});
    expect(r.steps[14].state.receiveQueue).toEqual(r.steps[13].state.receiveQueue);
    expect(r.steps[16].effect).toEqual({kind: 'receive-service', removed: [0]});
    expect(r.steps[17].effect).toMatchObject({record: {packetId: 3, observationIndex: 15}});
    expect(r.steps[18].effect).toEqual({kind: 'receive-service', removed: []});
    expect(r.final.receiveQueue.map(e => [e.packetId, e.read])).toEqual([[3, true]]);
    expect([r.final.acceptedReliableReceives, r.final.acceptedNoAckReceives]).toEqual([4, 2]);
});

test('shared 32-entry receive queue reserves last slot, full queued duplicates/old still re-ACK', () => {
    const noacks = Array.from({length: 30}, () => receive(1, 77));
    const r = run(...noacks,
        receive(0, 2), receive(1, 77), receive(0, 3), receive(0, 0),
        receive(0, 2), receive(0, 0), receive(0, 1), receive(1, 77),
        get, prune, receive(0, 1),
    );
    expect(r.steps[29].state.receiveQueue).toHaveLength(30);
    expect(r.steps[30].effect).toMatchObject({returnedSuccess: true, ackIntent: intent(2, 'new-reliable')});
    expect(r.steps[30].state.receiveQueue).toHaveLength(31);
    for (const index of [31, 32, 37]) {
        expect(r.steps[index].effect).toMatchObject({returnedSuccess: false, reason: 'reserve', ackIntent: null});
    }
    expect(r.steps[33].effect).toMatchObject({returnedSuccess: true, ackIntent: intent(0, 'new-reliable')});
    expect(r.steps[33].state.receiveQueue).toHaveLength(32);
    expect(r.steps[34].effect).toMatchObject({returnedSuccess: true, ackIntent: intent(2, 'queued-duplicate')});
    expect(r.steps[35].effect).toMatchObject({returnedSuccess: true, ackIntent: intent(0, 'old-reliable')});
    expect(r.steps[36].effect).toMatchObject({returnedSuccess: false, reason: 'full', ackIntent: null});
    expect(r.steps[37].state.receiveQueue).toEqual(r.steps[33].state.receiveQueue);
    expect(r.steps[38].effect).toMatchObject({record: {observationIndex: 0, code: 1, packetId: 77}});
    expect(r.steps[38].state.receiveQueue).toHaveLength(32);
    expect(r.steps[39].effect).toEqual({kind: 'receive-service', removed: [0]});
    expect(r.steps[39].state.receiveQueue).toHaveLength(31);
    expect(r.steps[40].effect).toMatchObject({returnedSuccess: true, ackIntent: intent(1, 'new-reliable')});
    expect(r.final.lastContiguousReceived).toBe(2);
    expect(r.final.lastReliableRead).toBeNull();
    expect(r.final.receiveQueue).toHaveLength(32);
    expect([r.final.acceptedReliableReceives, r.final.acceptedNoAckReceives]).toEqual([3, 30]);
});

test('read records occupy queue until explicit service; equal-to-frontier reliable record is retained', () => {
    const r = run(
        receive(0, 0), get, prune,
        ...Array.from({length: 30}, () => receive(1, 9)),
        receive(1, 9), receive(0, 1), get, prune,
    );
    expect(r.steps[2].state.receiveQueue).toHaveLength(1);
    expect(r.steps[2].state.receiveQueue[0].read).toBe(true);
    expect(r.steps[32].state.receiveQueue).toHaveLength(31);
    expect(r.steps[33].effect).toMatchObject({reason: 'reserve', returnedSuccess: false});
    expect(r.steps[34].state.receiveQueue).toHaveLength(32);
    expect(r.steps[35].effect).toMatchObject({record: {code: 1, packetId: 9, observationIndex: 3}});
    expect(r.steps[35].state.receiveQueue).toHaveLength(32);
    expect(r.steps[36].effect).toEqual({kind: 'receive-service', removed: [0, 3]});
    expect(r.final.receiveQueue).toHaveLength(30);
    expect(r.final.lastContiguousReceived).toBe(1);
    expect(r.final.lastReliableRead).toBe(0);
});

test('558-byte queue bound differs from 622-byte envelope: new oversized data reject, repeats bypass queue', () => {
    const r = run(
        receive(1, 0, 559), receive(0, 0, 622), receive(0, 2, 558),
        receive(0, 2, 622), receive(0, 0, 558), receive(0, 0, 622),
        receive(1, 5, 558), get, get,
    );
    for (const index of [0, 1]) expect(r.steps[index].effect).toMatchObject({
        returnedSuccess: false, reason: 'queue-size', ackIntent: null,
    });
    expect(r.steps[3].effect).toMatchObject({reason: 'queued-duplicate', ackIntent: intent(2, 'queued-duplicate')});
    expect(r.steps[5].effect).toMatchObject({reason: 'old-reliable', ackIntent: intent(0, 'old-reliable')});
    expect(r.steps[5].state.receiveQueue.map(e => e.payloadLength)).toEqual([558, 558]);
    expect(r.steps[7].effect).toMatchObject({record: {code: 0, packetId: 0, payloadLength: 558}});
    expect(r.steps[8].effect).toMatchObject({record: {code: 1, packetId: 5, payloadLength: 558}});
    expect(run(enqueue(0, 558)).final.sendQueue).toHaveLength(1);
    for (const length of [559, 572, 573]) expect(() => run(enqueue(0, length))).toThrow(/local payload length/);
});

test('shared send slots consume individual counters only upon successful admission; ACK flag not immediate deletion', () => {
    const r = run(
        ...Array.from({length: 32}, (_, i) => enqueue(i % 2 ? 1 : 0)),
        enqueue(0), receive(2, 0), enqueue(1), service(), enqueue(0), enqueue(1),
    );
    expect(r.steps[31].state.sendQueue).toHaveLength(32);
    expect(r.steps[32].effect).toEqual({kind: 'local-enqueue', admitted: false, packetId: null});
    expect(r.steps[33].effect).toMatchObject({returnedSuccess: true, reason: 'ack-matched', matchedSendObservation: 0, ackIntent: null});
    expect(r.steps[33].state.sendQueue).toHaveLength(32);
    expect(r.steps[33].state.sendQueue.slice(0, 2).map(e => [e.code, e.ackFlag])).toEqual([[0, true], [1, false]]);
    expect(r.steps[34].effect).toEqual({kind: 'local-enqueue', admitted: false, packetId: null});
    expect(r.steps[35].effect).toEqual({kind: 'send-service', retired: [0], markedAfterObservedFirstAttempts: []});
    expect(r.steps[36].effect).toEqual({kind: 'local-enqueue', admitted: true, packetId: 16});
    expect(r.steps[37].effect).toEqual({kind: 'local-enqueue', admitted: false, packetId: null});
    expect([r.final.nextReliableSendId, r.final.nextNoAckSendId]).toEqual([17, 16]);
});

test('ACK only marks reliable record including before attempt; duplicate and unknown ACK return success', () => {
    const r = run(enqueue(1), receive(2, 0), enqueue(0), receive(2, 0), receive(2, 0), receive(2, 99), service());
    expect(r.steps[1].effect).toMatchObject({returnedSuccess: true, reason: 'ack-unmatched', ackIntent: null});
    expect(r.steps[1].state.sendQueue[0].ackFlag).toBe(false);
    for (const i of [3, 4]) expect(r.steps[i].effect).toMatchObject({
        returnedSuccess: true, reason: 'ack-matched', matchedSendObservation: 2, ackIntent: null,
    });
    expect(r.steps[5].effect).toMatchObject({returnedSuccess: true, reason: 'ack-unmatched', matchedSendObservation: null});
    expect(r.steps[5].state.sendQueue.map(e => [e.code, e.ackFlag])).toEqual([[1, false], [0, true]]);
    expect(r.steps[6].effect).toEqual({kind: 'send-service', retired: [2], markedAfterObservedFirstAttempts: []});
    expect(r.final.sendQueue.map(e => [e.code, e.packetId])).toEqual([[1, 0]]);
});

test('explicit completed first noACK service attempt marks but retires only on a later service entry', () => {
    const r = run(enqueue(1), enqueue(0), enqueue(1), receive(2, 0), service(0, 1), service(), receive(2, 0));
    expect(r.steps[4].effect).toEqual({kind: 'send-service', retired: [1], markedAfterObservedFirstAttempts: [0, 2]});
    expect(r.steps[4].state.sendQueue.map(e => [e.code, e.packetId, e.ackFlag])).toEqual([[1, 0, true], [1, 1, true]]);
    expect(r.steps[5].effect).toEqual({kind: 'send-service', retired: [0, 2], markedAfterObservedFirstAttempts: []});
    expect(r.steps[6].effect).toMatchObject({reason: 'ack-unmatched', returnedSuccess: true});
    expect(r.final.sendQueue).toEqual([]);
});

test('unsupported service attempt order/identity, prior flag or inferred clock data reject', () => {
    for (const trace of [
        [service(0)], [enqueue(0), service(0)], [enqueue(1), service(0, 0)],
        [enqueue(1), enqueue(1), service(1, 0)], [enqueue(1), service(0), service(0)],
        [enqueue(1), service(-1)], [enqueue(1), service(0xffffffff)], [service(...Array.from({length: 33}, (_, i) => i))],
        [{kind: 'send-service', completedFirstNoAckAttempts: [], tick: 4}],
    ]) expect(() => reduce(profile, trace)).toThrow(/private queue|observed first noACK|Observed first noACK/);
});

test('explicit profile and bounded already-dispatched observations, no wrap/unknown event/payload admission', () => {
    for (const key of Object.keys(profile)) {
        const wrong: Record<string, unknown> = {...profile};
        delete wrong[key];
        expect(() => reduce(wrong, [])).toThrow(/private queue/);
        wrong[key] = 'other';
        expect(() => reduce(wrong, [])).toThrow(/private queue/);
    }
    expect(() => reduce({...profile, route: 'router'}, [])).toThrow(/private queue/);
    expect(() => reduce(profile, Array.from({length: traceLimit + 1}, () => get))).toThrow(/observation count/);
    for (const malformed of [
        null, {}, {kind: 'wire-packet'}, {kind: 'reset'}, {kind: 'get', tick: 1}, {kind: 'receive-service', returnedSuccess: false},
        {...receive(0, 0), alreadyDispatched: false}, {...receive(0, 0), code: 3},
        receive(0, -1), receive(0, 0xffffffff), receive(1, 0xffffffff), receive(2, 0xffffffff),
        receive(0, 1.5), receive(1, 0, 623), receive(0, 0, -1), receive(2, 0, 1), enqueue(0, NaN),
    ]) expect(() => reduce(profile, [malformed])).toThrow(/private queue|already-dispatched|Private ACK/);
    expect(() => reduce(profile, {})).toThrow(/observation count/);
    const high = run(receive(0, 0xfffffffe));
    expect(high.final.lastContiguousReceived).toBeNull();
    expect(high.steps[0].effect).toMatchObject({ackIntent: intent(0xfffffffe, 'new-reliable')});
});

test('zero payload is a real queue read observation; immutable-by-copy projections, deterministic rerun', () => {
    const observations = [enqueue(0, 0), receive(0, 0, 0), receive(1, 0, 0), get, get, prune];
    const r = reduce(profile, observations);
    expect(r).toEqual(reduce(profile, observations));
    expect(r.steps[3].effect).toMatchObject({record: {code: 0, packetId: 0, payloadLength: 0}});
    expect(r.steps[4].effect).toMatchObject({record: {code: 1, packetId: 0, payloadLength: 0}});
    expect(r.steps[1].state.receiveQueue[0].read).toBe(false);
    expect(r.final.receiveQueue.map(e => [e.code, e.packetId, e.read])).toEqual([[0, 0, true]]);
    expect(observations[1]).toEqual(receive(0, 0, 0));
});
