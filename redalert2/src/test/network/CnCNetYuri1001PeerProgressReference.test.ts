import {expect, test} from 'bun:test';
import {
    reduceYuri1001PeerProgressReference as reduce,
    YURI_1001_PEER_PROGRESS_PIN as pin,
    YURI_1001_PEER_PROGRESS_TRACE_LIMIT as traceLimit,
    YURI_1001_PEER_PROGRESS_DRAIN_LIMIT as drainLimit,
    type Yuri1001PeerProgressObservation,
    type Yuri1001PeerProgressProfile,
} from '@/network/cncnet/CnCNetYuri1001PeerProgressReference';

const SCENARIO = 0x89123456;
const profile: Yuri1001PeerProgressProfile = {
    ...pin, protocol: 1, remoteConnectionId: 3, remoteHouseId: 3, localScenarioCrc: SCENARIO,
};
const protocol2: Yuri1001PeerProgressProfile = {...profile, protocol: 2};
const header = (scheduledFrame: number, delayByte: number, advertisedCumulativeCommandCount: number) => ({
    alreadyDispatched: true as const, connectionIndex: 0 as const, connectionId: 3, headerHouseId: 3,
    scheduledFrame, delayByte, advertisedCumulativeCommandCount,
});
const sync = (frame: number, delay: number, count: number, scenarioCrc = SCENARIO): Yuri1001PeerProgressObservation => ({
    kind: 'receive-framesync', ...header(frame, delay, count), scenarioCrc,
});
const info = (frame: number, delay: number, count: number, extracted: number, gameCrc = 0x76543210): Yuri1001PeerProgressObservation => ({
    kind: 'receive-frameinfo', ...header(frame, delay, count), gameCrc,
    extraction: {result: 'complete', nativeReturnedCount: extracted},
});
const full = (frame: number, delay: number, count: number): Yuri1001PeerProgressObservation => ({
    kind: 'receive-frameinfo', ...header(frame, delay, count), gameCrc: 0x76543210,
    extraction: {result: 'dolist-full', nativeReturnedCount: -1},
});
const firstCheck: Yuri1001PeerProgressObservation = {kind: 'first-wait-check', observedAfterNativeDrain: true};
const firstExit: Yuri1001PeerProgressObservation = {kind: 'first-wait-exit', observedSuccessfulNativeExit: true};
const begin = (localFrame: number, frameSendRateAtEntry: number | null = null): Yuri1001PeerProgressObservation =>
    ({kind: 'ordinary-wait-begin', observedNativeEntry: true, localFrame, frameSendRateAtEntry});
const check = (maxAhead: number): Yuri1001PeerProgressObservation =>
    ({kind: 'ordinary-wait-check', observedAfterNativeDrain: true, maxAhead});
const startup = (): Yuri1001PeerProgressObservation[] => [sync(5, 5, 0), firstCheck, firstExit];
const run = (...events: Yuri1001PeerProgressObservation[]) => reduce(profile, events);

test('literal A: initial readiness differs from command-count gate; successful first exit resets only peer frame', () => {
    const r = run(firstCheck, sync(8, 5, 2), sync(8, 5, 1), firstCheck, firstExit);
    expect(r.initial).toEqual({
        phase: 'first-wait', reportedPeerFrontier: -1, advertisedSentFrontier: 0,
        cumulativeReceivedCommands: 0, firstReadyReturns: 0, observedDispatchesSinceDrainCheck: 0,
        lastObservedOrdinaryWaitFrame: null, terminalReturn: null,
    });
    expect(r.steps[0].effect).toEqual({kind: 'first-wait-check', readyReturns: 0, observedDispatchCount: 0, gateSatisfied: false});
    expect(r.steps[1].effect).toEqual({
        kind: 'receive', headerKind: 'framesync', scheduledFrame: 8, rawDelayByte: 5,
        headerDerivedFrontier: 3, advertisedCumulativeCommandCount: 2,
        frontierAdvanced: true, advertisedFrontierAdvanced: true,
        nativeExtractionReturnCount: null, receiveCounterIncrement: 0,
        crcDisposition: 'scenario-crc-match', reportedCrc: SCENARIO,
        returned: 'RC_PLAYER_READY', queueMutationBoundary: 'no-extraction',
    });
    expect(r.steps[1].state).toMatchObject({reportedPeerFrontier: 3, advertisedSentFrontier: 2,
        cumulativeReceivedCommands: 0, firstReadyReturns: 1});
    expect(r.steps[2].effect).toMatchObject({
        frontierAdvanced: false, advertisedFrontierAdvanced: false, returned: 'RC_NORMAL',
    });
    expect(r.steps[2].state).toEqual({...r.steps[1].state, observedDispatchesSinceDrainCheck: 2});
    expect(r.steps[3].effect).toEqual({kind: 'first-wait-check', readyReturns: 1, observedDispatchCount: 2, gateSatisfied: true});
    expect(r.steps[3].state).toMatchObject({phase: 'first-check-passed', reportedPeerFrontier: 3,
        advertisedSentFrontier: 2, cumulativeReceivedCommands: 0});
    expect(r.steps[4].effect).toEqual({kind: 'first-wait-exit', reportedFrontierBeforeReset: 3});
    expect(r.final).toEqual({
        phase: 'between-waits', reportedPeerFrontier: 0, advertisedSentFrontier: 2,
        cumulativeReceivedCommands: 0, firstReadyReturns: 1, observedDispatchesSinceDrainCheck: 0,
        lastObservedOrdinaryWaitFrame: null, terminalReturn: null,
    });
});

test('startup FRAMEINFO can yield readiness; header-only complete extraction adds zero and GameCRC is deferred', () => {
    const r = run(info(8, 5, 4, 1, 0), firstCheck, firstExit, begin(1), check(8));
    expect(r.steps[0].effect).toMatchObject({
        headerKind: 'frameinfo', nativeExtractionReturnCount: 1, receiveCounterIncrement: 0,
        returned: 'RC_PLAYER_READY', reportedCrc: 0, crcDisposition: 'game-crc-deferred',
        queueMutationBoundary: 'complete-extraction-observed',
    });
    expect(r.steps[1].effect).toMatchObject({gateSatisfied: true});
    expect(r.steps[2].state).toMatchObject({reportedPeerFrontier: 0, advertisedSentFrontier: 4,
        cumulativeReceivedCommands: 0, phase: 'between-waits'});
    expect(r.steps[4].effect).toMatchObject({
        frameWindowSatisfied: true, countSatisfied: false, gateSatisfied: false, blockedBy: ['command-deficit'],
    });
});

test('literal B: stale headers update advertised and receipt frontiers independently; strict frame-window/count predicates', () => {
    const r = run(...startup(),
        begin(10), info(20, 5, 0, 3), check(5),
        begin(11), info(18, 5, 4, 1), check(5),
        sync(25, 5, 4), check(5),
        info(21, 5, 2, 3), check(5),
        begin(24), check(5), begin(25), check(5),
        info(25, 5, 6, 1), check(5),
        info(26, 5, 4, 3), check(5),
    );
    expect(r.steps[4].state).toMatchObject({reportedPeerFrontier: 15, advertisedSentFrontier: 0, cumulativeReceivedCommands: 2});
    expect(r.steps[5].effect).toEqual({kind: 'ordinary-wait-check', localFrame: 10, maxAhead: 5, observedDispatchCount: 1,
        oldestFrameUsedByGate: 15, strictFrameWindowEnd: 20, countSatisfied: true, frameWindowSatisfied: true,
        gateSatisfied: true, blockedBy: []});
    expect(r.steps[7].effect).toMatchObject({headerDerivedFrontier: 13, frontierAdvanced: false,
        advertisedFrontierAdvanced: true, receiveCounterIncrement: 0, returned: 'RC_NORMAL'});
    expect(r.steps[7].state).toMatchObject({reportedPeerFrontier: 15, advertisedSentFrontier: 4, cumulativeReceivedCommands: 2});
    expect(r.steps[8].effect).toMatchObject({countSatisfied: false, frameWindowSatisfied: true,
        gateSatisfied: false, blockedBy: ['command-deficit']});
    expect(r.steps[9].state).toMatchObject({reportedPeerFrontier: 20, advertisedSentFrontier: 4, cumulativeReceivedCommands: 2});
    expect(r.steps[9].effect).toMatchObject({headerKind: 'framesync', receiveCounterIncrement: 0});
    expect(r.steps[10].effect).toMatchObject({countSatisfied: false, gateSatisfied: false});
    expect(r.steps[11].effect).toMatchObject({headerDerivedFrontier: 16, frontierAdvanced: false,
        advertisedFrontierAdvanced: false, receiveCounterIncrement: 2});
    expect(r.steps[11].state).toMatchObject({reportedPeerFrontier: 20, advertisedSentFrontier: 4, cumulativeReceivedCommands: 4});
    expect(r.steps[12].effect).toMatchObject({gateSatisfied: true});
    expect(r.steps[14].effect).toMatchObject({localFrame: 24, strictFrameWindowEnd: 25, gateSatisfied: true});
    expect(r.steps[16].effect).toMatchObject({localFrame: 25, strictFrameWindowEnd: 25,
        countSatisfied: true, frameWindowSatisfied: false, gateSatisfied: false, blockedBy: ['frame-window']});
    expect(r.steps[18].effect).toMatchObject({countSatisfied: false, frameWindowSatisfied: false,
        gateSatisfied: false, blockedBy: ['command-deficit', 'frame-window']});
    expect(r.steps[19].state).toMatchObject({reportedPeerFrontier: 21, advertisedSentFrontier: 6, cumulativeReceivedCommands: 6});
    expect(r.steps[20].effect).toMatchObject({localFrame: 25, strictFrameWindowEnd: 26, gateSatisfied: true});
    expect(r.final).toMatchObject({phase: 'ordinary-check-passed', lastObservedOrdinaryWaitFrame: 25});
});

test('successful repeated already-extracted FRAMEINFO counts again; this layer neither deduplicates nor compares GameCRC', () => {
    const r = run(...startup(), begin(1), info(5, 3, 0, 2, 0x11112222), info(5, 3, 0, 2, 0x33334444), check(5));
    expect(r.steps[4].effect).toMatchObject({receiveCounterIncrement: 1, crcDisposition: 'game-crc-deferred'});
    expect(r.steps[5].effect).toMatchObject({frontierAdvanced: false, advertisedFrontierAdvanced: false,
        receiveCounterIncrement: 1, crcDisposition: 'game-crc-deferred'});
    expect(r.final).toMatchObject({reportedPeerFrontier: 2, advertisedSentFrontier: 0, cumulativeReceivedCommands: 2});
});

test('literal C: first extraction-full and FRAMESYNC mismatch override possible ready return AFTER frontier/count mutation', () => {
    const r = run(full(8, 5, 9));
    expect(r.steps[0].effect).toMatchObject({returned: 'RC_DOLIST_FULL', frontierAdvanced: true,
        advertisedFrontierAdvanced: true, nativeExtractionReturnCount: -1, receiveCounterIncrement: 0,
        queueMutationBoundary: 'partial-extraction-held'});
    expect(r.final).toMatchObject({phase: 'terminal', terminalReturn: 'RC_DOLIST_FULL', reportedPeerFrontier: 3,
        advertisedSentFrontier: 9, cumulativeReceivedCommands: 0, firstReadyReturns: 0});
    const mismatch = run(sync(8, 5, 7, 0));
    expect(mismatch.steps[0].effect).toMatchObject({returned: 'RC_SCENARIO_MISMATCH', frontierAdvanced: true,
        advertisedFrontierAdvanced: true, nativeExtractionReturnCount: null, receiveCounterIncrement: 0,
        crcDisposition: 'scenario-crc-mismatch', queueMutationBoundary: 'no-extraction'});
    expect(mismatch.final).toMatchObject({phase: 'terminal', terminalReturn: 'RC_SCENARIO_MISMATCH', reportedPeerFrontier: 3,
        advertisedSentFrontier: 7, cumulativeReceivedCommands: 0, firstReadyReturns: 0});
    for (const terminal of [full(8, 5, 9), sync(8, 5, 7, 0)])
        expect(() => run(terminal, firstCheck)).toThrow(/after terminal native return/i);
});

test('ordinary terminal retains earlier receive count and reports held partial extraction, not rollback', () => {
    const before = [...startup(), begin(1), info(7, 5, 2, 3)];
    const failed = run(...before, full(30, 5, 8));
    expect(failed.steps[4].state).toMatchObject({reportedPeerFrontier: 2, advertisedSentFrontier: 2, cumulativeReceivedCommands: 2});
    expect(failed.steps[5].effect).toMatchObject({returned: 'RC_DOLIST_FULL', queueMutationBoundary: 'partial-extraction-held',
        receiveCounterIncrement: 0});
    expect(failed.final).toMatchObject({reportedPeerFrontier: 25, advertisedSentFrontier: 8,
        cumulativeReceivedCommands: 2, terminalReturn: 'RC_DOLIST_FULL'});
    const failedScenario = run(...before, sync(30, 5, 8, 0x76543210));
    expect(failedScenario.final).toMatchObject({reportedPeerFrontier: 25, advertisedSentFrontier: 8,
        cumulativeReceivedCommands: 2, terminalReturn: 'RC_SCENARIO_MISMATCH'});
    expect(() => run(...before, full(30, 5, 8), check(5))).toThrow(/after terminal native return/i);
    expect(() => run(sync(8, 5, 0), sync(8, 5, 0, 0), firstCheck)).toThrow(/after terminal native return/i);
});

test('literal D: protocol 2 uses declared send-period entry and raw header delay; no reversal to actual peer tick', () => {
    const r = reduce(protocol2, [...startup(), begin(15, 3), info(21, 5, 0, 1), check(5), begin(21, 3), check(5)]);
    expect(r.steps[3].effect).toEqual({kind: 'ordinary-wait-begin', localFrame: 15, frameSendRateAtEntry: 3});
    expect(r.steps[4].effect).toMatchObject({scheduledFrame: 21, rawDelayByte: 5, headerDerivedFrontier: 16});
    expect(r.steps[4].state.reportedPeerFrontier).toBe(16);
    expect(r.steps[5].effect).toMatchObject({localFrame: 15, strictFrameWindowEnd: 21, gateSatisfied: true});
    expect(r.steps[7].effect).toMatchObject({localFrame: 21, strictFrameWindowEnd: 21, gateSatisfied: false, blockedBy: ['frame-window']});
    expect(() => reduce(protocol2, [...startup(), begin(16, 3)])).toThrow(/send-period frame/);
    for (const rate of [null, 0, 256, 1.5])
        expect(() => reduce(protocol2, [...startup(), begin(15, rate)])).toThrow(/entry send rate/);
    expect(() => run(...startup(), begin(15, 3))).toThrow(/protocol 1/);
});

test('raw delay is an independent uchar and the native oldest frame scan starts at localFrame + 1000', () => {
    const r = run(...startup(), begin(10), info(300, 255, 0, 1), check(7),
        begin(11), sync(9234, 234, 0), check(15));
    expect(r.steps[4].effect).toMatchObject({scheduledFrame: 300, rawDelayByte: 255, headerDerivedFrontier: 45});
    expect(r.steps[5].effect).toMatchObject({localFrame: 10, maxAhead: 7, oldestFrameUsedByGate: 45,
        strictFrameWindowEnd: 52, gateSatisfied: true});
    expect(r.steps[7].state.reportedPeerFrontier).toBe(9000);
    expect(r.steps[8].effect).toEqual({kind: 'ordinary-wait-check', localFrame: 11, maxAhead: 15, observedDispatchCount: 1,
        oldestFrameUsedByGate: 1011, strictFrameWindowEnd: 1026, countSatisfied: true, frameWindowSatisfied: true,
        gateSatisfied: true, blockedBy: []});
    // Do not expose native uninitialized stall-index outputs on success.
    expect(Object.keys(r.steps[8].effect)).not.toContain('frameStall');
    expect(Object.keys(r.steps[8].effect)).not.toContain('countStall');
});

test('arithmetic-only command conversion boundary, no ushort narrowing/cumulative rollover approximation', () => {
    // A bound-only authored extraction count, not a claim a real payload
    // can fill this many native queue entries.
    const prefix = [...startup(), begin(1), info(5, 4, 65535, 65536)];
    const edge = run(...prefix, check(5));
    expect(edge.steps[4].effect).toMatchObject({nativeExtractionReturnCount: 65536, receiveCounterIncrement: 65535});
    expect(edge.final).toMatchObject({advertisedSentFrontier: 65535, cumulativeReceivedCommands: 65535});
    expect(edge.steps[5].effect).toMatchObject({countSatisfied: true, gateSatisfied: true});
    expect(() => run(...prefix, info(5, 4, 0, 2))).toThrow(/overflow\/rollover/);
    expect(() => run(...startup(), begin(1), info(5, 4, 0, 65537))).toThrow(/extraction return count/);
    // Lower stale advertisements remain allowed under the declared
    // no-rollover scope; the reference never infers whether they wrapped.
    const stale = run(...prefix, sync(5, 4, 0), check(5));
    expect(stale.final.advertisedSentFrontier).toBe(65535);
});

test('reject signed frame/window overflow, negative derived frontier and unsupported raw integer widths', () => {
    const MAX = 0x7fffffff;
    expect(() => run(...startup(), begin(MAX - 999))).toThrow(/positive local frame/);
    expect(() => run(...startup(), begin(MAX - 1000), sync(MAX, 0, 0), check(1))).toThrow(/signed overflow/);
    expect(() => run(info(2, 3, 0, 1))).toThrow(/[Nn]egative peer progress header frontier/);
    for (const event of [
        info(-1, 0, 0, 1), info(MAX + 1, 0, 0, 1), info(300, 256, 0, 1), info(300, -1, 0, 1),
        sync(5, 5, 65536), sync(5, 5, -1), sync(5, 5, 0, 0x100000000), info(5, 5, 0, 1, -1),
        info(5, 5, 0, 1.5), info(5, 5, 0, 0),
    ]) expect(() => run(event)).toThrow(/peer progress/);
    for (const ahead of [0, -1, 256, 1.5]) expect(() => run(...startup(), begin(1), check(ahead))).toThrow(/MaxAhead/);
});

test('only actual stated fresh first/ordinary wait phases; no implied advancement, off-phase receives or restart', () => {
    for (const sequence of [
        [firstExit], [firstCheck, firstExit], [sync(5, 5, 0), firstExit], [sync(5, 5, 0), firstCheck, sync(6, 5, 0)],
        [begin(1)], [check(5)], [...startup(), firstCheck], [...startup(), firstExit],
        [...startup(), sync(5, 5, 0)], [...startup(), check(5)], [...startup(), begin(0)],
        [...startup(), begin(1), begin(2)], [...startup(), begin(5), check(5), begin(6)],
        [...startup(), begin(1), check(5), begin(1)], [...startup(), begin(2), check(5), begin(1)],
    ]) expect(() => run(...sequence)).toThrow(/[Pp]eer progress/);
    const repeatedCheck = run(...startup(), begin(5), check(5), check(5), sync(6, 5, 0), check(5));
    expect(repeatedCheck.steps[4].effect).toMatchObject({localFrame: 5, gateSatisfied: false});
    expect(repeatedCheck.steps[5].effect).toEqual(repeatedCheck.steps[4].effect);
    expect(repeatedCheck.steps[7].effect).toMatchObject({localFrame: 5, gateSatisfied: true});
    expect(repeatedCheck.final.lastObservedOrdinaryWaitFrame).toBe(5);
});

test('exact declared profile, fixed connection-to-header-house observation and complete method boundary refusal', () => {
    for (const key of Object.keys(profile)) {
        const wrong: Record<string, unknown> = {...profile};
        delete wrong[key];
        expect(() => reduce(wrong, [])).toThrow(/peer progress/);
    }
    for (const key of Object.keys(pin)) {
        const wrong: Record<string, unknown> = {...profile, [key]: 'wrong'};
        expect(() => reduce(wrong, [])).toThrow(/peer progress/);
    }
    for (const key of ['protocol', 'remoteConnectionId', 'remoteHouseId', 'localScenarioCrc']) {
        expect(() => reduce({...profile, [key]: -1}, [])).toThrow(/peer progress/);
    }
    expect(() => reduce({...profile, multiplayerTransport: 'other'}, [])).toThrow(/peer progress/);
    expect(() => reduce(profile, new Array(traceLimit + 1))).toThrow(/observation count/);
    for (const value of [
        null, {}, {kind: 'wire-packet', bytes: []}, {kind: 'reset'}, {kind: 'drop'},
        {...sync(5, 5, 0), alreadyDispatched: false}, {...sync(5, 5, 0), connectionIndex: 1},
        {...sync(5, 5, 0), connectionId: 2}, {...sync(5, 5, 0), headerHouseId: 2},
        {...sync(5, 5, 0), extraction: {result: 'complete', nativeReturnedCount: 1}},
        {...info(5, 5, 0, 1), extraction: {result: 'complete', nativeReturnedCount: -1}},
        {...info(5, 5, 0, 1), extraction: {result: 'dolist-full', nativeReturnedCount: 0}},
        {...info(5, 5, 0, 1), extraction: {result: 'partial', nativeReturnedCount: 1}},
        {...firstCheck, observedAfterNativeDrain: false}, {...firstExit, observedSuccessfulNativeExit: false},
    ]) expect(() => reduce(profile, [value])).toThrow(/[Pp]eer progress/);
    expect(() => reduce(profile, [...startup(), {...begin(1), observedNativeEntry: false}])).toThrow(/peer progress/);
    expect(() => reduce(profile, [...startup(), begin(1), {...check(5), observedAfterNativeDrain: false}])).toThrow(/peer progress/);
    const accessor = {get kind() {throw new Error('must not execute getter');}};
    expect(() => reduce(profile, [accessor])).toThrow(/peer progress observation properties/);
});

test('copied deterministic observed projections, successful gate is not execution or frame advancement', () => {
    const trace = [...startup(), begin(1), info(7, 5, 0, 2), check(5)];
    const r = reduce(profile, trace);
    expect(r).toEqual(reduce(profile, trace));
    expect(r.initial.reportedPeerFrontier).toBe(-1);
    expect(r.steps[2].state.reportedPeerFrontier).toBe(0);
    expect(r.final).toMatchObject({reportedPeerFrontier: 2, cumulativeReceivedCommands: 1,
        phase: 'ordinary-check-passed', lastObservedOrdinaryWaitFrame: 1});
    expect(r.steps[5].effect).toMatchObject({gateSatisfied: true, localFrame: 1});
    expect(Object.keys(r.final)).not.toContain('nextFrame');
    expect(trace[4]).toEqual(info(7, 5, 0, 2));
});

test('one first-wait drain accepts exactly 64 observed dispatches; 65th, even terminal after READY, refuses', () => {
    expect(drainLimit).toBe(64);
    const drain = Array.from({length: 64}, () => sync(5, 5, 0));
    const r = run(...drain, firstCheck, firstExit);
    expect(r.steps[0].effect).toMatchObject({returned: 'RC_PLAYER_READY'});
    expect(r.steps[63].state).toMatchObject({observedDispatchesSinceDrainCheck: 64, firstReadyReturns: 1});
    expect(r.steps[64].effect).toEqual({kind: 'first-wait-check', readyReturns: 1,
        observedDispatchCount: 64, gateSatisfied: true});
    expect(r.steps[64].state.observedDispatchesSinceDrainCheck).toBe(0);
    expect(r.final.observedDispatchesSinceDrainCheck).toBe(0);
    for (const extra of [sync(5, 5, 0), info(6, 5, 1, 2), full(6, 5, 1), sync(6, 5, 1, 0)])
        expect(() => run(...drain, extra)).toThrow(/drain dispatch limit/);
    const terminal64 = run(...drain.slice(0, 63), full(6, 5, 1));
    expect(terminal64.final).toMatchObject({phase: 'terminal', terminalReturn: 'RC_DOLIST_FULL',
        observedDispatchesSinceDrainCheck: 64, firstReadyReturns: 1});
});

test('ordinary drain cap resets per actual observed stalled check, not queue, frame or global count', () => {
    const prefix = [...startup(), begin(5)];
    const drain = Array.from({length: 64}, () => sync(5, 5, 0));
    const r = run(...prefix, ...drain, check(5), ...drain, check(5), sync(6, 5, 0), check(5));
    const checks = r.steps.filter(step => step.effect.kind === 'ordinary-wait-check');
    expect(checks.map(step => step.effect)).toMatchObject([
        {localFrame: 5, observedDispatchCount: 64, gateSatisfied: false, blockedBy: ['frame-window']},
        {localFrame: 5, observedDispatchCount: 64, gateSatisfied: false, blockedBy: ['frame-window']},
        {localFrame: 5, observedDispatchCount: 1, gateSatisfied: true, blockedBy: []},
    ]);
    expect(checks.map(step => step.state.observedDispatchesSinceDrainCheck)).toEqual([0, 0, 0]);
    expect(r.steps[3].state.observedDispatchesSinceDrainCheck).toBe(0);
    expect(r.steps[67].state.observedDispatchesSinceDrainCheck).toBe(64);
    expect(r.steps[132].state.observedDispatchesSinceDrainCheck).toBe(64);
    for (const extra of [sync(5, 5, 0), full(6, 5, 1), sync(6, 5, 1, 0)]) {
        expect(() => run(...prefix, ...drain, extra)).toThrow(/drain dispatch limit/);
        expect(() => run(...prefix, ...drain, check(5), ...drain, extra)).toThrow(/drain dispatch limit/);
    }
    const terminal64 = run(...prefix, ...drain.slice(0, 63), sync(6, 5, 1, 0));
    expect(terminal64.final).toMatchObject({phase: 'terminal', terminalReturn: 'RC_SCENARIO_MISMATCH', observedDispatchesSinceDrainCheck: 64});
});

test('explicit distinct connection/house binding admits corresponding observations, not numeric equality or swapped IDs', () => {
    const distinct = {...profile, remoteConnectionId: 2, remoteHouseId: 5};
    const first = {...sync(5, 5, 0), connectionId: 2, headerHouseId: 5};
    const later = {...info(6, 5, 0, 2), connectionId: 2, headerHouseId: 5};
    const r = reduce(distinct, [first, firstCheck, firstExit, begin(1), later, check(5)]);
    expect(r.steps[0].effect).toMatchObject({returned: 'RC_PLAYER_READY'});
    expect(r.steps[4].effect).toMatchObject({receiveCounterIncrement: 1, returned: 'RC_NORMAL'});
    expect(r.steps[5].effect).toMatchObject({gateSatisfied: true});
    for (const wrong of [{...first, connectionId: 5}, {...first, headerHouseId: 2},
        {...first, connectionId: 5, headerHouseId: 2}])
        expect(() => reduce(distinct, [wrong])).toThrow(/connection\/house binding/);
});

test('prior READY in the same native drain survives later terminal return, but no first-wait gate is reached', () => {
    for (const terminal of [full(8, 5, 3), sync(8, 5, 3, 0)]) {
        const r = run(sync(5, 5, 0), terminal);
        expect(r.steps[0].effect).toMatchObject({returned: 'RC_PLAYER_READY'});
        expect(r.final).toMatchObject({phase: 'terminal', firstReadyReturns: 1,
            reportedPeerFrontier: 3, advertisedSentFrontier: 3, observedDispatchesSinceDrainCheck: 2});
        expect(r.steps.some(step => step.effect.kind === 'first-wait-check')).toBe(false);
        expect(() => run(sync(5, 5, 0), terminal, firstCheck)).toThrow(/after terminal native return/i);
    }
});

test('changed ordinary MaxAhead only changes gate when explicitly observed on that same waiting frame', () => {
    const r = run(...startup(), begin(5), check(4), check(5), check(6));
    expect(r.steps[4].effect).toMatchObject({localFrame: 5, maxAhead: 4, strictFrameWindowEnd: 4,
        observedDispatchCount: 0, gateSatisfied: false});
    expect(r.steps[5].effect).toMatchObject({localFrame: 5, maxAhead: 5, strictFrameWindowEnd: 5,
        observedDispatchCount: 0, gateSatisfied: false});
    expect(r.steps[6].effect).toMatchObject({localFrame: 5, maxAhead: 6, strictFrameWindowEnd: 6,
        observedDispatchCount: 0, gateSatisfied: true});
    expect(r.final.lastObservedOrdinaryWaitFrame).toBe(5);
});

test('bounded top-level trace is plain, dense and own data; indexed getters never execute', () => {
    let calls = 0;
    const getter = [firstCheck];
    Object.defineProperty(getter, '0', {get() {calls++; getter.push(firstCheck); return firstCheck;}});
    expect(() => reduce(profile, getter)).toThrow(/plain dense own-data/);
    expect(calls).toBe(0);
    expect(getter.length).toBe(1);

    const overLimit = new Array(traceLimit + 1);
    Object.defineProperty(overLimit, '0', {get() {calls++; return firstCheck;}});
    expect(() => reduce(profile, overLimit)).toThrow(/observation count/);
    expect(calls).toBe(0);

    const sparse = new Array(2);
    sparse[1] = firstCheck;
    const extra = [firstCheck];
    Object.defineProperty(extra, 'extra', {value: firstCheck});
    class ExoticArray extends Array<Yuri1001PeerProgressObservation> {}
    const subclass = new ExoticArray(firstCheck);
    const nonPlain = [firstCheck];
    Object.setPrototypeOf(nonPlain, {0: firstCheck});
    for (const abnormal of [sparse, extra, subclass, nonPlain, {0: firstCheck, length: 1}])
        expect(() => reduce(profile, abnormal)).toThrow(/plain dense own-data/);

    const frozen = Object.freeze([firstCheck]);
    expect(reduce(profile, frozen).steps[0].effect).toEqual({
        kind: 'first-wait-check', readyReturns: 0, observedDispatchCount: 0, gateSatisfied: false,
    });
});

test('growth during descriptor snapshot or subsequent observation evaluation refuses instead of extending work', () => {
    // The trap is a deliberately adversarial metadata mutation, not an
    // indexed accessor. The reference never follows the newly added entry.
    const backing = [firstCheck];
    let grew = false;
    const mutatingArray = new Proxy(backing, {
        getOwnPropertyDescriptor(target, key) {
            if (key === '0' && !grew) {grew = true; target.push(firstCheck);}
            return Reflect.getOwnPropertyDescriptor(target, key);
        },
    });
    expect(() => reduce(profile, mutatingArray)).toThrow(/array length changed/);
    expect(backing.length).toBe(2);

    const evalBacking: unknown[] = [];
    let evalGrew = false;
    const mutatingRecord = new Proxy({...firstCheck}, {
        getOwnPropertyDescriptor(target, key) {
            if (key === 'kind' && !evalGrew) {evalGrew = true; evalBacking.push(firstCheck);}
            return Reflect.getOwnPropertyDescriptor(target, key);
        },
    });
    evalBacking.push(mutatingRecord);
    expect(() => reduce(profile, evalBacking)).toThrow(/array length changed/);
    expect(evalBacking.length).toBe(2);
});
