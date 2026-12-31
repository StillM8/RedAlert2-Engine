// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Isolated, bounded numerical projection of already-observed direct private
 * Process_Receive_Packet and Wait_For_Players boundaries in retail YR CD
 * 1.001. Independently expressed community ra2-decomp facts; see
 * docs/CnCNetYuri1001PeerProgressReference.md for pinned provenance.
 *
 * Not a transport, receive decoder, queue, peer identity authenticator,
 * scheduler, native execution or game-frame advancement.
 */
export const YURI_1001_PEER_PROGRESS_PIN = Object.freeze({
    format: 'yr-retail-1001-cd-observed-direct-peer-progress-1',
    sourceCommit: 'c2166a428ebb1393ed1ec78b404eecdb1d9e803d',
    executableMd5: '937b14db32f07ee47e92a8114ebdbdde',
    executableSize: 4_813_072,
    session: 'GAME_INTERNET',
    viaPacketRouter: false,
    freshFrameZero: true,
    playerCount: 2,
    fixedSingleRemoteConnection: true,
    noCommandCountRollover: true,
    noFrameWrap: true,
    noLoadDropResetOrTimeout: true,
    observationBoundary: 'native-regular-queue-ai-wait',
    dispatchDrainBoundary: 'exhaustive-supported-successful-private-dispatches',
} as const);
export type Yuri1001PeerProgressProfile = typeof YURI_1001_PEER_PROGRESS_PIN & {
    readonly protocol: 1 | 2;
    /** Explicit native connection-to-header-house binding, not inferred by this reference. */
    readonly remoteConnectionId: number;
    readonly remoteHouseId: number;
    readonly localScenarioCrc: number;
};
export const YURI_1001_PEER_PROGRESS_TRACE_LIMIT = 4096;
export const YURI_1001_PEER_PROGRESS_DRAIN_LIMIT = 64;
const MAX_UINT32 = 0xffffffff;
const MAX_COMMAND_COUNT = 0xffff;
const MAX_INT32 = 0x7fffffff;

interface BoundReceiveObservation {
    readonly alreadyDispatched: true;
    readonly connectionIndex: 0;
    readonly connectionId: number;
    readonly headerHouseId: number;
    readonly scheduledFrame: number;
    readonly delayByte: number;
    readonly advertisedCumulativeCommandCount: number;
}
export type Yuri1001PeerProgressObservation =
    | (BoundReceiveObservation & { readonly kind: 'receive-frameinfo'; readonly gameCrc: number;
        readonly extraction: {readonly result: 'complete'; readonly nativeReturnedCount: number} |
            {readonly result: 'dolist-full'; readonly nativeReturnedCount: -1} })
    | (BoundReceiveObservation & { readonly kind: 'receive-framesync'; readonly scenarioCrc: number })
    | { readonly kind: 'first-wait-check'; readonly observedAfterNativeDrain: true }
    | { readonly kind: 'first-wait-exit'; readonly observedSuccessfulNativeExit: true }
    | { readonly kind: 'ordinary-wait-begin'; readonly observedNativeEntry: true; readonly localFrame: number;
        /** The observed Process_Send_Period entry rate in protocol 2; null for protocol 1. */
        readonly frameSendRateAtEntry: number | null }
    | { readonly kind: 'ordinary-wait-check'; readonly observedAfterNativeDrain: true; readonly maxAhead: number };

type TerminalReturn = 'RC_DOLIST_FULL' | 'RC_SCENARIO_MISMATCH';
type ReceiveReturn = 'RC_NORMAL' | 'RC_PLAYER_READY' | TerminalReturn;
type Phase = 'first-wait' | 'first-check-passed' | 'between-waits' | 'ordinary-wait' | 'ordinary-check-passed' | 'terminal';

export interface Yuri1001PeerProgressState {
    readonly phase: Phase;
    /** Native their[0].frame is initialized to signed -1, then stores a reported
     * frontier. It is not necessarily the actual remote sender's Frame. */
    readonly reportedPeerFrontier: number;
    readonly advertisedSentFrontier: number;
    readonly cumulativeReceivedCommands: number;
    readonly firstReadyReturns: number;
    /** Successful supported dispatch observations in the currently active native drain. */
    readonly observedDispatchesSinceDrainCheck: number;
    readonly lastObservedOrdinaryWaitFrame: number | null;
    readonly terminalReturn: TerminalReturn | null;
}
type PeerProgressReceiveEffect = {
    readonly kind: 'receive';
    readonly headerKind: 'frameinfo' | 'framesync';
    readonly scheduledFrame: number;
    readonly rawDelayByte: number;
    readonly headerDerivedFrontier: number;
    readonly advertisedCumulativeCommandCount: number;
    readonly frontierAdvanced: boolean;
    readonly advertisedFrontierAdvanced: boolean;
    readonly nativeExtractionReturnCount: number | null;
    /** Counter increment only; zero on a failed extraction is not DoList rollback. */
    readonly receiveCounterIncrement: number;
    readonly crcDisposition: 'game-crc-deferred' | 'scenario-crc-match' | 'scenario-crc-mismatch';
    readonly reportedCrc: number;
    readonly returned: ReceiveReturn;
    readonly queueMutationBoundary: 'complete-extraction-observed' | 'partial-extraction-held' | 'no-extraction';
};
type PeerProgressEffect =
    | PeerProgressReceiveEffect
    | { readonly kind: 'first-wait-check'; readonly readyReturns: number;
        readonly observedDispatchCount: number; readonly gateSatisfied: boolean }
    | { readonly kind: 'first-wait-exit'; readonly reportedFrontierBeforeReset: number }
    | { readonly kind: 'ordinary-wait-begin'; readonly localFrame: number; readonly frameSendRateAtEntry: number | null }
    | { readonly kind: 'ordinary-wait-check'; readonly localFrame: number; readonly maxAhead: number;
        readonly observedDispatchCount: number;
        readonly oldestFrameUsedByGate: number; readonly strictFrameWindowEnd: number;
        readonly countSatisfied: boolean; readonly frameWindowSatisfied: boolean; readonly gateSatisfied: boolean;
        /** Descriptive failed predicates, never native stall indices. */
        readonly blockedBy: readonly ('command-deficit' | 'frame-window')[] };

export interface Yuri1001PeerProgressResult {
    readonly kind: 'offline-observed-direct-peer-progress-reference';
    readonly initial: Yuri1001PeerProgressState;
    readonly steps: readonly { readonly observationIndex: number; readonly effect: PeerProgressEffect;
        readonly state: Yuri1001PeerProgressState }[];
    readonly final: Yuri1001PeerProgressState;
}

function record(raw: unknown): Record<string, unknown> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        throw new Error('Invalid peer progress observation record.');
    const prototype = Object.getPrototypeOf(raw);
    if (prototype !== Object.prototype && prototype !== null)
        throw new Error('Invalid peer progress observation record.');
    if (Reflect.ownKeys(raw).some(key => typeof key !== 'string' || !Object.prototype.hasOwnProperty.call(
        Object.getOwnPropertyDescriptor(raw, key), 'value')))
        throw new Error('Unsupported peer progress observation properties.');
    return raw as Record<string, unknown>;
}
function keys(raw: Record<string, unknown>, expected: readonly string[]): void {
    if (Reflect.ownKeys(raw).length !== expected.length ||
        expected.some(key => !Object.prototype.hasOwnProperty.call(raw, key)))
        throw new Error('Unsupported peer progress observation fields.');
}
function integer(raw: unknown, min: number, max: number, label: string): number {
    if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < min || raw > max)
        throw new Error('Invalid peer progress ' + label + '.');
    return raw;
}
function readProfile(raw: unknown): Yuri1001PeerProgressProfile {
    const input = record(raw), pin = YURI_1001_PEER_PROGRESS_PIN;
    keys(input, [...Object.keys(pin), 'protocol', 'remoteConnectionId', 'remoteHouseId', 'localScenarioCrc']);
    if (Object.entries(pin).some(([key, value]) => input[key] !== value))
        throw new Error('Require exact pinned fresh direct peer progress profile.');
    const protocol = integer(input.protocol, 1, 2, 'compressed protocol') as 1 | 2;
    return {
        ...pin, protocol,
        remoteConnectionId: integer(input.remoteConnectionId, 0, 7, 'remote connection binding'),
        remoteHouseId: integer(input.remoteHouseId, 0, 7, 'remote house binding'),
        localScenarioCrc: integer(input.localScenarioCrc, 0, MAX_UINT32, 'local ScenarioCRC'),
    };
}

function ownTraceLength(raw: unknown[]): number {
    const desc = Object.getOwnPropertyDescriptor(raw, 'length');
    if (!desc || !Object.prototype.hasOwnProperty.call(desc, 'value') ||
        !Number.isSafeInteger(desc.value) || desc.value < 0)
        throw new Error('Invalid peer progress observation array length descriptor.');
    return desc.value as number;
}
function requireFixedTraceLength(raw: unknown[], capturedLength: number): void {
    if (ownTraceLength(raw) !== capturedLength)
        throw new Error('Peer progress observation array length changed during snapshot/evaluation.');
}
/** Touch only own data descriptors, never an input index getter or its iterator.
 * Validate the original bound before inspecting members, then evaluate the
 * private fixed-length snapshot rather than repeatedly querying caller indices. */
function snapshotTrace(raw: unknown): {source: unknown[]; values: unknown[]} {
    if (!Array.isArray(raw) || Object.getPrototypeOf(raw) !== Array.prototype)
        throw new Error('Require a plain dense own-data peer progress observation array.');
    const length = ownTraceLength(raw);
    if (length > YURI_1001_PEER_PROGRESS_TRACE_LIMIT)
        throw new Error('Invalid bounded peer progress observation count.');
    if (Reflect.ownKeys(raw).length !== length + 1)
        throw new Error('Require a plain dense own-data peer progress observation array.');
    const values: unknown[] = [];
    for (let i = 0; i < length; i++) {
        const descriptor = Object.getOwnPropertyDescriptor(raw, String(i));
        if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value'))
            throw new Error('Require a plain dense own-data peer progress observation array.');
        values.push(descriptor.value);
    }
    requireFixedTraceLength(raw, length);
    if (Reflect.ownKeys(raw).length !== length + 1)
        throw new Error('Peer progress observation array shape changed during snapshot.');
    requireFixedTraceLength(raw, length);
    return {source: raw, values};
}

/**
 * The caller declares actual method/phase observations, not packet receipt
 * merely inferred from bytes. No parser, native state, frames or queues are
 * changed. All validation is synchronous, with a copied reference projection
 * returned only for the supported whole trace.
 */
export function reduceYuri1001PeerProgressReference(profile: unknown, observations: unknown): Yuri1001PeerProgressResult {
    const binding = readProfile(profile);
    const trace = snapshotTrace(observations);
    const traceLength = trace.values.length;

    let phase: Phase = 'first-wait';
    let reportedPeerFrontier = -1, advertisedSentFrontier = 0, cumulativeReceivedCommands = 0;
    let firstReadyReturns = 0, observedDispatchesSinceDrainCheck = 0;
    let lastObservedOrdinaryWaitFrame: number | null = null;
    let terminalReturn: TerminalReturn | null = null;
    const snapshot = (): Yuri1001PeerProgressState => ({
        phase, reportedPeerFrontier, advertisedSentFrontier, cumulativeReceivedCommands,
        firstReadyReturns, observedDispatchesSinceDrainCheck, lastObservedOrdinaryWaitFrame, terminalReturn,
    });
    const initial = snapshot();
    const steps: Array<{observationIndex: number; effect: PeerProgressEffect; state: Yuri1001PeerProgressState}> = [];

    for (let index = 0; index < traceLength; index++) {
        requireFixedTraceLength(trace.source, traceLength);
        if (terminalReturn !== null)
            throw new Error('Peer progress trace continues after terminal native return.');
        const input = record(trace.values[index]);
        let effect: PeerProgressEffect;

        if (input.kind === 'receive-frameinfo' || input.kind === 'receive-framesync') {
            const isFrameInfo = input.kind === 'receive-frameinfo';
            keys(input, ['kind', 'alreadyDispatched', 'connectionIndex', 'connectionId', 'headerHouseId',
                'scheduledFrame', 'delayByte', 'advertisedCumulativeCommandCount',
                ...(isFrameInfo ? ['gameCrc', 'extraction'] : ['scenarioCrc'])]);
            if (phase !== 'first-wait' && phase !== 'ordinary-wait')
                throw new Error('Peer progress receive outside an observed waiting phase.');
            if (input.alreadyDispatched !== true || input.connectionIndex !== 0 ||
                input.connectionId !== binding.remoteConnectionId || input.headerHouseId !== binding.remoteHouseId)
                throw new Error('Require already-dispatched fixed peer progress connection/house binding.');
            // Wait_For_Players permits at most 64 successful private-message
            // deliveries to the supported receive branch in one read drain.
            // The profile declares the supported dispatch sequence exhaustive;
            // do not infer or count failed retrievals/non-dispatches.
            if (observedDispatchesSinceDrainCheck >= YURI_1001_PEER_PROGRESS_DRAIN_LIMIT)
                throw new Error('Peer progress native drain dispatch limit exceeded.');
            const scheduledFrame = integer(input.scheduledFrame, 0, MAX_INT32, 'scheduled frame');
            const rawDelayByte = integer(input.delayByte, 0, 255, 'raw frame delay byte');
            if (scheduledFrame < rawDelayByte)
                throw new Error('Negative peer progress header frontier outside supported window.');
            const headerDerivedFrontier = scheduledFrame - rawDelayByte;
            const advertisedCumulativeCommandCount = integer(input.advertisedCumulativeCommandCount, 0,
                MAX_COMMAND_COUNT, 'advertised command count');
            const reportedCrc = integer(isFrameInfo ? input.gameCrc : input.scenarioCrc, 0, MAX_UINT32, 'header CRC');

            // Validate the caller's declared extraction boundary (including
            // the primary FRAMEINFO record) before projecting any result.
            let nativeExtractionReturnCount: number | null = null;
            let queueMutationBoundary: PeerProgressReceiveEffect['queueMutationBoundary'] = 'no-extraction';
            let failure: TerminalReturn | null = null;
            if (isFrameInfo) {
                const extracted = record(input.extraction);
                keys(extracted, ['result', 'nativeReturnedCount']);
                if (extracted.result === 'complete') {
                    // Hold native zero/truncated records and ushort narrowing
                    // of command counts; this slice observes full extraction.
                    nativeExtractionReturnCount = integer(extracted.nativeReturnedCount, 1,
                        MAX_COMMAND_COUNT + 1, 'complete extraction return count');
                    queueMutationBoundary = 'complete-extraction-observed';
                } else if (extracted.result === 'dolist-full' && extracted.nativeReturnedCount === -1) {
                    nativeExtractionReturnCount = -1;
                    queueMutationBoundary = 'partial-extraction-held';
                    failure = 'RC_DOLIST_FULL';
                } else {
                    throw new Error('Unsupported peer progress native extraction observation.');
                }
            } else if (reportedCrc !== binding.localScenarioCrc) {
                failure = 'RC_SCENARIO_MISMATCH';
            }
            const crcDisposition: PeerProgressReceiveEffect['crcDisposition'] = isFrameInfo ? 'game-crc-deferred' :
                failure ? 'scenario-crc-mismatch' : 'scenario-crc-match';

            // Source mutates both independently, BEFORE checking terminal
            // extraction failure or FRAMESYNC ScenarioCRC mismatch.
            const frontierAdvanced = headerDerivedFrontier > reportedPeerFrontier;
            const leftInitialSentinel = frontierAdvanced && reportedPeerFrontier === -1;
            if (frontierAdvanced) reportedPeerFrontier = headerDerivedFrontier;
            const advertisedFrontierAdvanced = advertisedCumulativeCommandCount > advertisedSentFrontier;
            if (advertisedFrontierAdvanced) advertisedSentFrontier = advertisedCumulativeCommandCount;

            // Count exactly the admitted input dispatch in this observed drain,
            // including a terminal return (but never a rejected 65th dispatch).
            observedDispatchesSinceDrainCheck++;
            let receiveCounterIncrement = 0;
            let returned: ReceiveReturn = 'RC_NORMAL';
            if (failure !== null) {
                terminalReturn = failure;
                phase = 'terminal';
                returned = failure;
            } else {
                if (nativeExtractionReturnCount !== null) {
                    receiveCounterIncrement = nativeExtractionReturnCount - 1;
                    if (cumulativeReceivedCommands + receiveCounterIncrement > MAX_COMMAND_COUNT)
                        throw new Error('Peer progress cumulative command overflow/rollover held.');
                    cumulativeReceivedCommands += receiveCounterIncrement;
                }
                if (leftInitialSentinel) {
                    returned = 'RC_PLAYER_READY';
                    if (phase !== 'first-wait' || firstReadyReturns !== 0)
                        throw new Error('Inconsistent peer progress observed first readiness.');
                    firstReadyReturns++;
                }
            }
            effect = {
                kind: 'receive', headerKind: isFrameInfo ? 'frameinfo' : 'framesync',
                scheduledFrame, rawDelayByte, headerDerivedFrontier, advertisedCumulativeCommandCount,
                frontierAdvanced, advertisedFrontierAdvanced, nativeExtractionReturnCount,
                receiveCounterIncrement, crcDisposition, reportedCrc, returned, queueMutationBoundary,
            };
        } else if (input.kind === 'first-wait-check') {
            keys(input, ['kind', 'observedAfterNativeDrain']);
            if (phase !== 'first-wait' || input.observedAfterNativeDrain !== true)
                throw new Error('Unsupported peer progress first-wait check boundary.');
            const gateSatisfied = firstReadyReturns >= 1;
            const observedDispatchCount = observedDispatchesSinceDrainCheck;
            observedDispatchesSinceDrainCheck = 0;
            if (gateSatisfied) phase = 'first-check-passed';
            effect = {kind: 'first-wait-check', readyReturns: firstReadyReturns, observedDispatchCount, gateSatisfied};
        } else if (input.kind === 'first-wait-exit') {
            keys(input, ['kind', 'observedSuccessfulNativeExit']);
            if (phase !== 'first-check-passed' || input.observedSuccessfulNativeExit !== true)
                throw new Error('Require observed successful peer progress first-wait exit after readiness.');
            const reportedFrontierBeforeReset = reportedPeerFrontier;
            // Native Queue_AI resets peer frame only here, not sent/recv.
            reportedPeerFrontier = 0;
            observedDispatchesSinceDrainCheck = 0;
            phase = 'between-waits';
            effect = {kind: 'first-wait-exit', reportedFrontierBeforeReset};
        } else if (input.kind === 'ordinary-wait-begin') {
            keys(input, ['kind', 'observedNativeEntry', 'localFrame', 'frameSendRateAtEntry']);
            if ((phase !== 'between-waits' && phase !== 'ordinary-check-passed') ||
                input.observedNativeEntry !== true)
                throw new Error('Unsupported peer progress ordinary-wait entry boundary.');
            const localFrame = integer(input.localFrame, 1, MAX_INT32 - 1000, 'positive local frame');
            if (lastObservedOrdinaryWaitFrame !== null && localFrame <= lastObservedOrdinaryWaitFrame)
                throw new Error('Repeated/backward peer progress ordinary-wait entry held.');
            let frameSendRateAtEntry: number | null = null;
            if (binding.protocol === 2) {
                frameSendRateAtEntry = integer(input.frameSendRateAtEntry, 1, 255, 'observed entry send rate');
                if (localFrame > MAX_INT32 - (frameSendRateAtEntry - 1) || localFrame % frameSendRateAtEntry !== 0)
                    throw new Error('Peer progress ordinary-wait entry is not a covered protocol 2 send-period frame.');
            } else if (input.frameSendRateAtEntry !== null) {
                throw new Error('Peer progress protocol 1 does not require a period observation.');
            }
            lastObservedOrdinaryWaitFrame = localFrame;
            observedDispatchesSinceDrainCheck = 0;
            phase = 'ordinary-wait';
            effect = {kind: 'ordinary-wait-begin', localFrame, frameSendRateAtEntry};
        } else if (input.kind === 'ordinary-wait-check') {
            keys(input, ['kind', 'observedAfterNativeDrain', 'maxAhead']);
            if (phase !== 'ordinary-wait' || lastObservedOrdinaryWaitFrame === null ||
                input.observedAfterNativeDrain !== true)
                throw new Error('Unsupported peer progress ordinary-wait check boundary.');
            const localFrame = lastObservedOrdinaryWaitFrame;
            const maxAhead = integer(input.maxAhead, 1, 255, 'bounded positive MaxAhead');
            const oldestFrameUsedByGate = Math.min(localFrame + 1000, reportedPeerFrontier);
            const strictFrameWindowEnd = oldestFrameUsedByGate + maxAhead;
            if (strictFrameWindowEnd > MAX_INT32)
                throw new Error('Peer progress frame-window signed overflow held.');
            const countSatisfied = cumulativeReceivedCommands >= advertisedSentFrontier;
            const frameWindowSatisfied = localFrame < strictFrameWindowEnd;
            const gateSatisfied = countSatisfied && frameWindowSatisfied;
            const blockedBy: Array<'command-deficit' | 'frame-window'> = [];
            if (!countSatisfied) blockedBy.push('command-deficit');
            if (!frameWindowSatisfied) blockedBy.push('frame-window');
            // A successful gate is projection of this observed boundary,
            // not execution or advancement of the simulator or next frame.
            const observedDispatchCount = observedDispatchesSinceDrainCheck;
            observedDispatchesSinceDrainCheck = 0;
            if (gateSatisfied) phase = 'ordinary-check-passed';
            effect = {kind: 'ordinary-wait-check', localFrame, maxAhead, observedDispatchCount, oldestFrameUsedByGate,
                strictFrameWindowEnd, countSatisfied, frameWindowSatisfied, gateSatisfied, blockedBy};
        } else {
            throw new Error('Unsupported peer progress observation kind.');
        }
        requireFixedTraceLength(trace.source, traceLength);
        steps.push({observationIndex: index, effect, state: snapshot()});
    }
    requireFixedTraceLength(trace.source, traceLength);
    return {kind: 'offline-observed-direct-peer-progress-reference', initial, steps, final: snapshot()};
}
