/**
 * Offline reference for the public spawner's accepted ResponseTime2 handler.
 * This is NOT a native packet decoder, a network session, or a turn manager.
 * Current engine timing after the native queue hooks is deliberately unknown.
 *
 * Protocol facts independently expressed from CnCNet/yrpp-spawner d442aed24d688a38208b3ef3899c64cf0117f835:
 * Spawner.cpp (network startup), ProtocolZero.* (handler/latency level),
 * and Ext/Event/Body.h (type and two payload bytes).
 */
export const NATIVE_TIMING_REFERENCE = Object.freeze({
    format: 'ra2-native-timing-reference-1',
    spawnerSource: 'd442aed24d688a38208b3ef3899c64cf0117f835',
    yrppGitlink: '3006e646d4fa00732c7f704df682f8381ab1e0ea',
    handlerBoundary: 'native-response-time2-handler',
} as const);
export const MAX_NATIVE_TIMING_OBSERVATIONS = 16_384;
const SIGNED_FRAME_MAX = 0x7fffffff;
const REPORT_EXPIRY_FRAMES = 120;
const MAX_SAFE_FRAME = SIGNED_FRAME_MAX - REPORT_EXPIRY_FRAMES;
// Source's *prospective* lookahead budget by latency level, not live MaxAhead.
const LEVEL_BUDGETS = [1, 4, 6, 12, 16, 20, 24, 28, 32, 36] as const;

export interface NativeTimingProfile {
    readonly format: typeof NATIVE_TIMING_REFERENCE.format;
    readonly spawnerSource: typeof NATIVE_TIMING_REFERENCE.spawnerSource;
    readonly yrppGitlink: typeof NATIVE_TIMING_REFERENCE.yrppGitlink;
    readonly handlerBoundary: typeof NATIVE_TIMING_REFERENCE.handlerBoundary;
    readonly freshProcess: true;
    readonly mode: 'multiplayer';
    readonly configuredProtocol: 0 | 2;
    readonly configuredFrameSendRate: number;
    /** -1 means the source computes the initial value from the initial send rate. */
    readonly configuredMaxAhead: number;
    readonly configuredPrecalcMaxAhead: number;
    /** The byte after the native config reader's narrowing conversion. */
    readonly configuredMaxLatencyLevel: number;
}

export interface NativeTimingObservation {
    /** Assertion of an observed handler invocation, never inferred from UDP or a replay. */
    readonly dispatchedToNativeHandler: true;
    readonly type: 0x30;
    readonly house: number;
    readonly currentFrame: number;
    readonly scheduledFrame: number;
    /** Two bytes of EventExt data, not the EventClass header or any packet framing. */
    readonly payload: readonly [number, number];
}
export interface NativeTimingReferenceInput {
    readonly profile: NativeTimingProfile;
    readonly observations: readonly NativeTimingObservation[];
}

export interface NativeTimingProjection {
    readonly latencyLevel: number;
    readonly prospectiveFrameSendRate: number;
    readonly prospectiveMaxAhead: number;
    /** No write of this field has yet been established before a level increase. */
    readonly prospectiveFrameRate: 60 | null;
    readonly reportedWorstAhead: number;
}

export interface NativeTimingStep {
    readonly index: number;
    readonly currentFrame: number;
    readonly scheduledFrame: number;
    readonly house: number;
    readonly reportedAhead: number;
    readonly reportedLevel: number;
    readonly disposition: 'reference-update' | 'ignored-zero-ahead' | 'ignored-fixed-protocol';
    readonly expiredHouses: readonly number[];
    readonly increasedLevel: boolean;
    readonly adaptive: NativeTimingProjection | null;
}
export interface NativeTimingResult {
    readonly kind: 'offline-pinned-source-reference';
    readonly initial: {
        readonly internalProtocolVersion: 2;
        readonly requestedFPS: 60;
        readonly frameSendRate: number;
        readonly maxAhead: number;
        readonly adaptive: NativeTimingProjection | null;
        readonly maxAdaptiveLatencyLevel: number | null;
    };
    readonly steps: readonly NativeTimingStep[];
    readonly finalReports: readonly {
        readonly house: number;
        readonly scheduledFrame: number;
        readonly reportedAhead: number;
        readonly reportedLevel: number;
    }[];
}

const asRecord = (value: unknown, label: string): Record<string, unknown> => {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Invalid native timing ' + label + '.');
    return value as Record<string, unknown>;
};
const int = (value: unknown, min: number, max: number, label: string): number => {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max)
        throw new Error('Invalid native timing ' + label + '.');
    return value;
};

/** Source threshold classification for an already observed uint8 response time.
 * Does not measure latency, choose a transport or schedule/emit events. */
export function nativeResponseLevelForByte(responseTime: unknown): number {
    const value = int(responseTime, 0, 255, 'response-time byte');
    const candidate = LEVEL_BUDGETS.findIndex((budget, level) => level >= 1 && value <= budget);
    return candidate < 0 ? 9 : candidate;
}

/**
 * Apply an explicit, ordered observation trace from a fresh native process.
 * Input assertions are untrusted facts supplied by the caller; the result
 * does not authenticate the trace, prove that it is complete, infer native
 * event admission, or imply simulation/peer readiness.  No hidden state,
 * network operations or project engine dependencies.
 */
export function reduceNativeTimingReference(input: unknown): NativeTimingResult {
    const root = asRecord(input, 'input');
    const profile = asRecord(root.profile, 'profile');
    if (profile.format !== NATIVE_TIMING_REFERENCE.format ||
        profile.spawnerSource !== NATIVE_TIMING_REFERENCE.spawnerSource ||
        profile.yrppGitlink !== NATIVE_TIMING_REFERENCE.yrppGitlink ||
        profile.handlerBoundary !== NATIVE_TIMING_REFERENCE.handlerBoundary ||
        profile.freshProcess !== true || profile.mode !== 'multiplayer')
        throw new Error('Require an explicit pinned multiplayer native-handler profile from a fresh process.');
    if (profile.configuredProtocol !== 0 && profile.configuredProtocol !== 2)
        throw new Error('Unsupported native in-game protocol; no mode inference.');
    if (!Array.isArray(root.observations) || root.observations.length > MAX_NATIVE_TIMING_OBSERVATIONS)
        throw new Error('Invalid or oversized native timing observations.');
    const configuredRate = int(profile.configuredFrameSendRate, 1, 255, 'configured send rate');
    const configuredAhead = int(profile.configuredMaxAhead, -1, 65535, 'configured MaxAhead');
    const precalcAhead = int(profile.configuredPrecalcMaxAhead, 0, 65535, 'configured PreCalcMaxAhead');
    const capByte = int(profile.configuredMaxLatencyLevel, 0, 255, 'MaxLatencyLevel byte');
    const adaptiveEnabled = profile.configuredProtocol === 0;
    const maxAdaptiveLatencyLevel = adaptiveEnabled ? Math.max(1, Math.min(9, capByte)) : null;
    const initialRate = adaptiveEnabled ? 2 : configuredRate;
    const initialAhead = configuredAhead === -1 ? initialRate * 6 : configuredAhead;
    // C++ static initializers, requiring a fresh process rather than guessing
    // how native state from a previous match would carry over.
    let adaptive: NativeTimingProjection | null = adaptiveEnabled ? {
        latencyLevel: 0,
        prospectiveFrameSendRate: 3,
        prospectiveMaxAhead: precalcAhead,
        prospectiveFrameRate: null,
        reportedWorstAhead: 24,
    } : null;
    const initial: NativeTimingResult['initial'] = {
        internalProtocolVersion: 2,
        requestedFPS: 60,
        frameSendRate: initialRate,
        maxAhead: initialAhead,
        adaptive,
        maxAdaptiveLatencyLevel,
    };

    type Report = NativeTimingResult['finalReports'][number];
    const active = new Map<number, Report>();
    const steps: NativeTimingStep[] = [];
    let previousFrame = -1;
    for (const [index, raw] of root.observations.entries()) {
        const row = asRecord(raw, 'observation');
        if (row.dispatchedToNativeHandler !== true || row.type !== 0x30)
            throw new Error('Require explicitly observed native ResponseTime2 handler dispatch.');
        const currentFrame = int(row.currentFrame, 0, MAX_SAFE_FRAME, 'current frame');
        const scheduledFrame = int(row.scheduledFrame, 0, MAX_SAFE_FRAME, 'scheduled frame');
        if (currentFrame < previousFrame)
            throw new Error('Native timing observations are out of current-frame order.');
        previousFrame = currentFrame;
        const house = int(row.house, 0, 7, 'house index');
        if (!Array.isArray(row.payload) || row.payload.length !== 2)
            throw new Error('Require exactly two native ResponseTime2 payload bytes.');
        const aheadByte = int(row.payload[0], 0, 255, 'reported-ahead byte');
        const reportedAhead = aheadByte < 128 ? aheadByte : aheadByte - 256;
        const reportedLevel = int(row.payload[1], 0, 255, 'reported-level byte');
        let disposition: NativeTimingStep['disposition'] = 'ignored-fixed-protocol';
        let increasedLevel = false;
        const expiredHouses: number[] = [];
        if (adaptive) {
            disposition = 'ignored-zero-ahead';
            if (reportedAhead !== 0) {
                disposition = 'reference-update';
                // An observed handler invocation replaces its house's report
                // even when the scheduled frame is old. This is not a rule
                // for accepting packets from an untrusted network.
                active.set(house, { house, scheduledFrame, reportedAhead, reportedLevel });
                let worstAhead = 0;
                let highestLevel = 0;
                for (let seat = 0; seat < 8; seat++) {
                    const report = active.get(seat);
                    if (!report) continue;
                    if (currentFrame >= report.scheduledFrame + REPORT_EXPIRY_FRAMES) {
                        active.delete(seat);
                        expiredHouses.push(seat);
                        continue;
                    }
                    // Negative signed ahead reports do not raise this maximum,
                    // but a raw unsigned level on that report remains relevant.
                    worstAhead = Math.max(worstAhead, report.reportedAhead);
                    highestLevel = Math.max(highestLevel, report.reportedLevel);
                }
                const permittedLevel = Math.min(highestLevel, maxAdaptiveLatencyLevel!);
                increasedLevel = permittedLevel > adaptive.latencyLevel;
                adaptive = increasedLevel ? {
                    latencyLevel: permittedLevel,
                    prospectiveFrameSendRate: permittedLevel,
                    prospectiveMaxAhead: LEVEL_BUDGETS[permittedLevel],
                    prospectiveFrameRate: 60,
                    reportedWorstAhead: worstAhead,
                } : { ...adaptive, reportedWorstAhead: worstAhead };
            }
        }
        // No implicit expiry on idle/zero/disabled frames; the public handler
        // recomputes on nonzero adaptive observations only.
        steps.push({
            index, currentFrame, scheduledFrame, house, reportedAhead, reportedLevel,
            disposition, expiredHouses, increasedLevel, adaptive,
        });
    }
    return {
        kind: 'offline-pinned-source-reference',
        initial,
        steps,
        finalReports: [...active.values()].sort((a, b) => a.house - b.house),
    };
}
