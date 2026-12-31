import { expect, test } from 'bun:test';
import {
    MAX_NATIVE_TIMING_OBSERVATIONS,
    NATIVE_TIMING_REFERENCE,
    nativeResponseLevelForByte,
    reduceNativeTimingReference,
    type NativeTimingObservation,
    type NativeTimingProfile,
} from '../../network/cncnet/CnCNetNativeTimingReference';

const profile: NativeTimingProfile = {
    ...NATIVE_TIMING_REFERENCE,
    freshProcess: true,
    mode: 'multiplayer',
    configuredProtocol: 0,
    configuredFrameSendRate: 4,
    configuredMaxAhead: -1,
    configuredPrecalcMaxAhead: 0,
    configuredMaxLatencyLevel: 5,
};
const observed = (
    currentFrame: number,
    scheduledFrame: number,
    house: number,
    ahead: number,
    level: number,
): NativeTimingObservation => ({
    dispatchedToNativeHandler: true,
    type: 0x30,
    house, currentFrame, scheduledFrame,
    payload: [ahead, level],
});

test('pinned fresh-process initial timing; fixed protocol is a distinct path', () => {
    const adaptive = reduceNativeTimingReference({ profile, observations: [] });
    expect(adaptive).toEqual({
        kind: 'offline-pinned-source-reference',
        initial: {
            internalProtocolVersion: 2, requestedFPS: 60, frameSendRate: 2, maxAhead: 12,
            maxAdaptiveLatencyLevel: 5,
            adaptive: {
                latencyLevel: 0, prospectiveFrameSendRate: 3, prospectiveMaxAhead: 0,
                prospectiveFrameRate: null, reportedWorstAhead: 24,
            },
        },
        steps: [], finalReports: [],
    });
    const fixed = reduceNativeTimingReference({
        profile: { ...profile, configuredProtocol: 2, configuredFrameSendRate: 7 },
        observations: [observed(100, 100, 7, 255, 255), observed(101, 101, 0, 0, 1)],
    });
    expect(fixed.initial).toEqual({
        internalProtocolVersion: 2, requestedFPS: 60, frameSendRate: 7, maxAhead: 42,
        maxAdaptiveLatencyLevel: null, adaptive: null,
    });
    expect(fixed.steps.map(s => [s.disposition, s.adaptive, s.expiredHouses, s.increasedLevel])).toEqual([
        ['ignored-fixed-protocol', null, [], false],
        ['ignored-fixed-protocol', null, [], false],
    ]);
    expect(fixed.finalReports).toEqual([]);
    const specified = reduceNativeTimingReference({
        profile: { ...profile, configuredMaxAhead: 17, configuredPrecalcMaxAhead: 13 },
        observations: [],
    });
    expect(specified.initial.frameSendRate).toBe(2);
    expect(specified.initial.maxAhead).toBe(17);
    expect(specified.initial.adaptive?.prospectiveMaxAhead).toBe(13);
    expect(specified.initial.adaptive?.prospectiveFrameRate).toBeNull();
});

test('published response byte thresholds, independent literal boundary vectors', () => {
    // Values specified directly from the pinned lookup/threshold contract.
    for (const [byte, level] of [
        [0,1],[4,1],[5,2],[6,2],[7,3],[12,3],[13,4],[16,4],
        [17,5],[20,5],[21,6],[24,6],[25,7],[28,7],[29,8],[32,8],
        [33,9],[36,9],[37,9],[255,9],
    ]) expect(nativeResponseLevelForByte(byte)).toBe(level);
    for (const n of [-1, 256, NaN, 5.5, '5', null])
        expect(() => nativeResponseLevelForByte(n)).toThrow();
});

test('literal ordered native-handler vectors: same-frame order, lazy expiry, stale replacement, signed ahead and monotonic level', () => {
    // Explicit synthetic handler observations, not inferred admission. Actual
    // native currentFrame and event.Frame need not have the same source.
    const observations = [
        observed(10, 12, 0, 5, 2),
        observed(10, 10, 1, 7, 4),
        observed(100, 90, 2, 0, 9),
        observed(131, 131, 2, 3, 1),
        observed(132, 132, 2, 0, 9),
        observed(133, 133, 3, 2, 1),
        observed(134, 7, 3, 9, 9),
        observed(134, 134, 4, 255, 255),
        observed(254, 254, 7, 128, 0),
    ];
    const input = { profile, observations };
    const before = JSON.stringify(input);
    const result = reduceNativeTimingReference(input);
    expect(JSON.stringify(input)).toBe(before);
    expect(reduceNativeTimingReference(input)).toEqual(result);
    expect(result.steps.map(s => [
        s.index, s.currentFrame, s.scheduledFrame, s.house, s.reportedAhead,
        s.adaptive?.reportedWorstAhead, s.adaptive?.latencyLevel,
        s.adaptive?.prospectiveFrameSendRate, s.adaptive?.prospectiveMaxAhead,
        s.adaptive?.prospectiveFrameRate, s.disposition, s.increasedLevel, s.expiredHouses,
    ])).toEqual([
        [0, 10, 12, 0, 5, 5, 2, 2, 6, 60, 'reference-update', true, []],
        [1, 10, 10, 1, 7, 7, 4, 4, 16, 60, 'reference-update', true, []],
        [2, 100, 90, 2, 0, 7, 4, 4, 16, 60, 'ignored-zero-ahead', false, []],
        [3, 131, 131, 2, 3, 5, 4, 4, 16, 60, 'reference-update', false, [1]],
        [4, 132, 132, 2, 0, 5, 4, 4, 16, 60, 'ignored-zero-ahead', false, []],
        [5, 133, 133, 3, 2, 3, 4, 4, 16, 60, 'reference-update', false, [0]],
        [6, 134, 7, 3, 9, 3, 4, 4, 16, 60, 'reference-update', false, [3]],
        [7, 134, 134, 4, -1, 3, 5, 5, 20, 60, 'reference-update', true, []],
        [8, 254, 254, 7, -128, 0, 5, 5, 20, 60, 'reference-update', false, [2, 4]],
    ]);
    expect(result.finalReports).toEqual([
        { house: 7, scheduledFrame: 254, reportedAhead: -128, reportedLevel: 0 },
    ]);
    const expiredButNoHandler = reduceNativeTimingReference({
        profile, observations: observations.slice(0, 5),
    });
    expect(expiredButNoHandler.finalReports.map(r => r.house)).toEqual([0, 2]);
});

test('expiry uses the report scheduled frame at exactly 120, and cap is a narrowed byte', () => {
    const common = [observed(1, 2, 0, 8, 255), observed(121, 121, 1, 1, 1), observed(122, 122, 1, 2, 1)];
    const lowest = reduceNativeTimingReference({ profile: { ...profile, configuredMaxLatencyLevel: 0 }, observations: common });
    expect(lowest.initial.maxAdaptiveLatencyLevel).toBe(1);
    expect(lowest.steps.map(s => [s.adaptive?.latencyLevel, s.adaptive?.prospectiveMaxAhead, s.adaptive?.reportedWorstAhead, s.expiredHouses])).toEqual([
        [1, 4, 8, []], [1, 4, 8, []], [1, 4, 2, [0]],
    ]);
    const highest = reduceNativeTimingReference({ profile: { ...profile, configuredMaxLatencyLevel: 255 }, observations: common });
    expect(highest.initial.maxAdaptiveLatencyLevel).toBe(9);
    expect(highest.steps.map(s => [s.adaptive?.latencyLevel, s.adaptive?.prospectiveMaxAhead, s.increasedLevel])).toEqual([
        [9, 36, true], [9, 36, false], [9, 36, false],
    ]);
    // A nonzero report with level zero changes the observed maximum but
    // cannot manufacture a prospective timing write.
    const noRaise = reduceNativeTimingReference({ profile, observations: [observed(0, 0, 0, 127, 0)] });
    expect(noRaise.steps[0].adaptive).toEqual({
        latencyLevel: 0, prospectiveFrameSendRate: 3, prospectiveMaxAhead: 0,
        prospectiveFrameRate: null, reportedWorstAhead: 127,
    });
});

test('reject ambiguous pins/modes/state starts and malformed or unsupported reports before any result', () => {
    const good = observed(10, 10, 0, 3, 1);
    for (const candidate of [
        null, [], {}, {profile, observations: null},
        ...[
            { format: 'future-2' }, { spawnerSource: 'unknown' }, { yrppGitlink: 'unknown' },
            { handlerBoundary: 'udp-receive' }, { freshProcess: false }, { mode: 'singleplayer' },
            { configuredProtocol: 1 }, { configuredProtocol: '0' }, { configuredFrameSendRate: 0 },
            { configuredFrameSendRate: 256 }, { configuredMaxAhead: -2 }, { configuredMaxAhead: 65536 },
            { configuredPrecalcMaxAhead: -1 }, { configuredMaxLatencyLevel: 256 },
        ].map(overrides => ({ profile: { ...profile, ...overrides }, observations: [good] })),
        ...[
            {dispatchedToNativeHandler: false}, {type: 28}, {type: 32},
            {house: -1}, {house: 8}, {house: 1.5},
            {currentFrame: -1}, {currentFrame: 9}, {currentFrame: 0x7fffffff},
            {scheduledFrame: -1}, {scheduledFrame: 0x7fffffff}, {scheduledFrame: '10'},
            {payload: [1]}, {payload: [1,2,3]}, {payload: [256, 1]}, {payload: [1, -1]},
            {payload: [NaN, 3]}, {payload: new Uint8Array(2)}, {payload: ['1', 3]},
        ].map(overrides => ({ profile, observations: [good, { ...good, ...overrides }] })),
        {profile, observations: new Array(MAX_NATIVE_TIMING_OBSERVATIONS + 1).fill(good)},
        {profile, observations: [good, null]},
    ]) expect(() => reduceNativeTimingReference(candidate)).toThrow();
    // A prior scheduled frame does not reorder or reject a genuinely observed
    // invocation. Decreasing *current* frame chronology is not a valid trace.
    expect(() => reduceNativeTimingReference({
        profile, observations: [good, observed(9, 10, 0, 4, 3)],
    })).toThrow('out of current-frame order');
    const sameFrame = reduceNativeTimingReference({
        profile, observations: [good, observed(10, 9, 0, 2, 1)],
    });
    expect(sameFrame.steps.map(s => s.adaptive?.reportedWorstAhead)).toEqual([3, 2]);
    expect(sameFrame.finalReports[0].scheduledFrame).toBe(9);
});
