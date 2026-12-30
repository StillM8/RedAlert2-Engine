// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Independently expressed offline retail YR1.001 receive-side MegaMission
 * list-cache reference. Provenance/limits: docs/CnCNetYuri1001MegaMissionCache.md.
 * Only caller-declared, complete successful Extract_Compressed_Events
 * observations and cache-initialization observations; no native session,
 * packet writing, reliability, game actions, object mapping, or send cache.
 */
export const YURI1001_MEGA_CACHE_PIN = Object.freeze({
    format: 'yr-retail-1001-cd-observed-inbound-megamission-cache-1',
    sourceCommit: 'c2166a428ebb1393ed1ec78b404eecdb1d9e803d',
    executableMd5: '937b14db32f07ee47e92a8114ebdbdde',
    executableSize: 4_813_072,
    direction: 'inbound',
    observationBoundary: 'complete-successful-native-extract-compressed-events',
    freshSingleObservedSender: true,
} as const);

export type Yuri1001MegaCacheProfile = typeof YURI1001_MEGA_CACHE_PIN & {
    readonly protocol: 1 | 2;
    readonly senderHouseId: number;
    readonly basis: 'authored-vector' | 'caller-supplied-native-observation';
};
export const YURI1001_MEGA_CACHE_SLOTS = 8;
// Native arrays have room for 128 handles per slot, but at the pinned
// default 558-byte payload bound an observed new list can have at most 104.
export const YURI1001_MEGA_ARRAY_CAPACITY = 128;
export const YURI1001_MEGA_REFERENCE_LIST_MAX = 104;
export const YURI1001_MEGA_PAYLOAD_MAX_BYTES = 558;
export const YURI1001_MEGA_REFERENCE_RECORD_MAX = 32;
// Reference resource bounds, not native queue limits.
export const YURI1001_MEGA_OBSERVATION_MAX = 128;
export const YURI1001_MEGA_EXPANSION_BUDGET = 4096;
const FRAMEINFO_BYTES = 14;
const MEGA_FIXED_BYTES = 25;
const RAW_TARGET_BYTES = 5;
const FRAMEINFO = 0x1c;
const MEGAMISSION = 0x04;

export interface Yuri1001MegaRawTarget {
    readonly id: number;
    readonly rttiByte: number;
}
type HandleList = readonly Yuri1001MegaRawTarget[];
type Slot = HandleList | null;

export interface Yuri1001MegaCacheState {
    readonly resetGeneration: number;
    /** null is invalid count, NOT a claim the native unused bytes were cleared. */
    readonly slots: readonly Slot[];
}
export type Yuri1001MegaCacheObservation =
    | { readonly ordinal: number; readonly kind: 'observed-cache-reset';
        readonly phase: 'queue-ai-multiplayer-cache-reset';
        readonly actualCurrentFrame: number; readonly sessionLoadGame: boolean }
    | { readonly ordinal: number; readonly kind: 'accepted-megamission-frameinfo';
        readonly acceptedComplete: true; readonly observedSenderHouseId: number;
        readonly payload: Uint8Array };

export interface Yuri1001MegaFrameHeader {
    readonly rawFlagByte: number;
    readonly houseId: number;
    readonly scheduledFrame: number;
    readonly gameCrcBits: number;
    readonly advertisedCumulativeCommandCount: number;
    readonly delayByte: number;
}
export interface Yuri1001MegaDirectMetadata {
    readonly missionCode: 1 | 2 | 13;
    readonly shape: 'object-target-attack' | 'cell-destination-move' | 'stop';
    readonly target: Yuri1001MegaRawTarget;
    readonly destination: Yuri1001MegaRawTarget;
    readonly follow: Yuri1001MegaRawTarget;
    readonly planningByte: 0;
    readonly destinationCell?: { readonly x: number; readonly y: number };
}
export interface Yuri1001MegaExpandedRecord {
    readonly kind: 'offline-received-megamission-reference';
    readonly wireOffset: number;
    readonly raw: Uint8Array;
    readonly rawCountByte: number;
    readonly rawSlotByte: number;
    readonly operation: 'singleton' | 'install-list' | 'reuse-list';
    /** Retain the raw first handle even on reuse, where the receiver ignores
     * it and substitutes the cached first handle too. */
    readonly rawFirstWhom: Yuri1001MegaRawTarget;
    /** Only received shared metadata, not each sender's original intended
     * metadata, world state, or executable/native-approved order. */
    readonly shared: Yuri1001MegaDirectMetadata;
    /** Ordered handles the receive-side list-expansion source would use for
     * this declared successful invocation; duplicates intentionally retained. */
    readonly expandedWhom: HandleList;
}
interface ResetEffect {
    readonly kind: 'observed-cache-reset';
    readonly actualCurrentFrame: number;
    readonly sessionLoadGame: boolean;
}
interface AcceptedEffect {
    readonly kind: 'offline-accepted-megamission-frameinfo';
    readonly header: Yuri1001MegaFrameHeader;
    readonly raw: Uint8Array;
    readonly records: readonly Yuri1001MegaExpandedRecord[];
    readonly expandedRecordCount: number;
}
export interface Yuri1001MegaCacheStep {
    readonly ordinal: number;
    readonly effect: ResetEffect | AcceptedEffect;
    readonly state: Yuri1001MegaCacheState;
}
export interface Yuri1001MegaCacheResult {
    readonly kind: 'offline-observed-megamission-cache-reference';
    readonly profile: Yuri1001MegaCacheProfile;
    readonly initial: Yuri1001MegaCacheState;
    readonly steps: readonly Yuri1001MegaCacheStep[];
    readonly final: Yuri1001MegaCacheState;
    readonly expandedRecordCount: number;
}

function record(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Invalid YR1.001 MegaMission cache reference record.');
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null)
        throw new Error('Invalid YR1.001 MegaMission cache reference record.');
    return value as Record<string, unknown>;
}
function exactKeys(v: Record<string, unknown>, names: readonly string[]): void {
    if (Object.keys(v).length !== names.length || names.some(n => !Object.prototype.hasOwnProperty.call(v, n)))
        throw new Error('Unsupported YR1.001 MegaMission cache reference fields.');
}
function integer(value: unknown, min: number, max: number, label: string): number {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max)
        throw new Error('Invalid YR1.001 MegaMission ' + label + '.');
    return value;
}
function profile(value: unknown): Yuri1001MegaCacheProfile {
    const v = record(value);
    exactKeys(v, [...Object.keys(YURI1001_MEGA_CACHE_PIN), 'protocol', 'senderHouseId', 'basis']);
    if (Object.entries(YURI1001_MEGA_CACHE_PIN).some(([key, expected]) => v[key] !== expected))
        throw new Error('Require exact pinned YR1.001 MegaMission cache profile.');
    if (v.protocol !== 1 && v.protocol !== 2)
        throw new Error('Require explicit native compressed protocol 1 or 2.');
    const senderHouseId = integer(v.senderHouseId, 0, 7, 'observed sender house');
    if (v.basis !== 'authored-vector' && v.basis !== 'caller-supplied-native-observation')
        throw new Error('Require explicit authored-vector or caller-supplied native observation basis.');
    return Object.freeze({ ...YURI1001_MEGA_CACHE_PIN, protocol: v.protocol, senderHouseId, basis: v.basis });
}
function target(view: DataView, at: number): Yuri1001MegaRawTarget {
    return Object.freeze({ id: view.getInt32(at, true), rttiByte: view.getUint8(at + 4) });
}
const absent = (t: Yuri1001MegaRawTarget) => t.rttiByte === 0;
const genericObject = (t: Yuri1001MegaRawTarget) => t.rttiByte === 52 && t.id > 0;

function directMetadata(bytes: Uint8Array, view: DataView, at: number): Yuri1001MegaDirectMetadata {
    const mission = bytes[at + 7];
    const targetValue = target(view, at + 9);
    const destination = target(view, at + 14);
    const follow = target(view, at + 19);
    if (!absent(follow) || bytes[at + 24] !== 0)
        throw new Error('Unsupported received YR1.001 MegaMission planning/follow shape.');
    const common = { target: targetValue, destination, follow, planningByte: 0 as const };
    if (mission === 2 && absent(targetValue) && destination.rttiByte === 11 && destination.id >= 0)
        return Object.freeze({
            ...common, missionCode: 2 as const, shape: 'cell-destination-move' as const,
            destinationCell: Object.freeze({ x: destination.id % 1000, y: Math.trunc(destination.id / 1000) }),
        });
    if (mission === 13 && absent(targetValue) && absent(destination))
        return Object.freeze({ ...common, missionCode: 13 as const, shape: 'stop' as const });
    if (mission === 1 && genericObject(targetValue) && absent(destination))
        return Object.freeze({ ...common, missionCode: 1 as const, shape: 'object-target-attack' as const });
    throw new Error('Unsupported received YR1.001 MegaMission move/stop/object-target attack shape.');
}
const emptySlots = (): Slot[] => Array.from({ length: YURI1001_MEGA_CACHE_SLOTS }, () => null);
function snapshot(generation: number, slots: readonly Slot[]): Yuri1001MegaCacheState {
    // Every list and handle is already immutable and detached; copying the
    // outer array preserves previous snapshots on replacement/reset.
    return Object.freeze({ resetGeneration: generation, slots: Object.freeze([...slots]) });
}

function readAcceptedFrame(
    value: unknown,
    observedSenderHouseId: number,
    pinned: Yuri1001MegaCacheProfile,
    priorSlots: readonly Slot[],
    remainingExpansion: number,
): { effect: AcceptedEffect; slots: Slot[] } {
    if (!(value instanceof Uint8Array) || value.byteLength < FRAMEINFO_BYTES + MEGA_FIXED_BYTES ||
        value.byteLength > YURI1001_MEGA_PAYLOAD_MAX_BYTES)
        throw new Error('Invalid bounded YR1.001 MegaMission-only FRAMEINFO payload size/type.');
    // Copy before reading; neither caller input nor returned diagnostic raw
    // bytes can mutate the semantic cache handles.
    const bytes = new Uint8Array(value);
    const view = new DataView(bytes.buffer);
    if (bytes[0] !== FRAMEINFO)
        throw new Error('Require initial FRAMEINFO with only MegaMission records.');
    const houseId = view.getInt8(2);
    if (houseId !== pinned.senderHouseId || houseId !== observedSenderHouseId)
        throw new Error('FRAMEINFO sender differs from declared single observed house.');
    const scheduledFrame = view.getInt32(3, true);
    if (scheduledFrame < 0) throw new Error('Invalid negative YR1.001 scheduled frame.');
    const header: Yuri1001MegaFrameHeader = Object.freeze({
        rawFlagByte: bytes[1], houseId, scheduledFrame, gameCrcBits: view.getUint32(7, true),
        advertisedCumulativeCommandCount: view.getUint16(11, true), delayByte: bytes[13],
    });
    // Work on a private slot array; commit only after the complete supplied
    // observation has been validated and expanded within all reference bounds.
    const slots = [...priorSlots];
    const records: Yuri1001MegaExpandedRecord[] = [];
    let expandedRecordCount = 0;
    for (let at = FRAMEINFO_BYTES; at < bytes.length;) {
        if (records.length >= YURI1001_MEGA_REFERENCE_RECORD_MAX)
            throw new Error('YR1.001 MegaMission reference compact record budget exceeded.');
        if (bytes[at] !== MEGAMISSION)
            throw new Error('Unsupported record in MegaMission-only FRAMEINFO; no embedded header/other event.');
        if (bytes.length - at < MEGA_FIXED_BYTES)
            throw new Error('Truncated fixed YR1.001 MegaMission record.');
        const count = bytes[at + 1];
        const slotByte = bytes[at + 8];
        if (count > YURI1001_MEGA_ARRAY_CAPACITY)
            throw new Error('YR1.001 MegaMission declared count exceeds native target array capacity.');
        if (count > YURI1001_MEGA_REFERENCE_LIST_MAX)
            throw new Error('YR1.001 MegaMission declared count exceeds bounded default payload scope.');
        const size = MEGA_FIXED_BYTES + (count > 1 ? RAW_TARGET_BYTES * (count - 1) : 0);
        if (bytes.length - at < size)
            throw new Error('Truncated appended YR1.001 MegaMission target list.');
        const rawFirstWhom = target(view, at + 2);
        const shared = directMetadata(bytes, view, at);
        let operation: Yuri1001MegaExpandedRecord['operation'];
        let expandedWhom: HandleList;
        if (count === 0) {
            if (slotByte >= YURI1001_MEGA_CACHE_SLOTS)
                throw new Error('Invalid YR1.001 MegaMission reuse slot.');
            const cached = slots[slotByte];
            if (!cached || cached.length < 2)
                throw new Error('YR1.001 MegaMission reuse requires an initialized accepted multi-whom slot.');
            // Raw first Whom is intentionally ignored; all cached handles,
            // including the first, receive this record's current metadata.
            expandedWhom = cached;
            operation = 'reuse-list';
        } else {
            const handles = [rawFirstWhom];
            for (let i = 1; i < count; i++)
                handles.push(target(view, at + MEGA_FIXED_BYTES + (i - 1) * RAW_TARGET_BYTES));
            if (handles.some(h => !genericObject(h)))
                throw new Error('Unsupported YR1.001 multi-whom generic actor handle shape.');
            expandedWhom = Object.freeze(handles);
            if (count === 1) {
                // A singleton has no receiver list-cache effect; the raw
                // slot byte need not be initialized and is kept unchanged.
                operation = 'singleton';
            } else {
                if (slotByte >= YURI1001_MEGA_CACHE_SLOTS)
                    throw new Error('Invalid YR1.001 MegaMission install slot.');
                slots[slotByte] = expandedWhom;
                operation = 'install-list';
            }
        }
        expandedRecordCount += expandedWhom.length;
        if (expandedRecordCount > remainingExpansion)
            throw new Error('YR1.001 MegaMission reference expanded-record budget exceeded.');
        records.push(Object.freeze({
            kind: 'offline-received-megamission-reference', wireOffset: at,
            raw: bytes.slice(at, at + size), rawCountByte: count, rawSlotByte: slotByte,
            operation, rawFirstWhom, shared, expandedWhom,
        }));
        at += size;
    }
    return {
        slots,
        effect: Object.freeze({
            kind: 'offline-accepted-megamission-frameinfo', header, raw: bytes,
            records: Object.freeze(records), expandedRecordCount,
        }),
    };
}

/**
 * Trace reducer, starting with a required explicit observed cache reset.
 * Observation ordinals, successful complete input and sender are supplied,
 * not derived from the bytes, schedule, reliable packet IDs or native game.
 * No caller-imported cache state. Repeated contents in separately declared
 * accepted invocations are processed separately; no transport deduplication.
 * Any invalid/partial observation throws and returns no partial trace.
 */
export function reduceYuri1001MegaMissionCacheReference(
    declaredProfile: unknown, observations: unknown,
): Yuri1001MegaCacheResult {
    const pinned = profile(declaredProfile);
    if (!Array.isArray(observations) || observations.length < 1 || observations.length > YURI1001_MEGA_OBSERVATION_MAX)
        throw new Error('Invalid bounded YR1.001 MegaMission observation count.');
    let generation = 0, slots = emptySlots(), expandedRecordCount = 0;
    const initial = snapshot(generation, slots);
    const steps: Yuri1001MegaCacheStep[] = [];
    for (let i = 0; i < observations.length; i++) {
        const v = record(observations[i]);
        if (v.ordinal !== i)
            throw new Error('Require sequential unique YR1.001 MegaMission observation ordinal.');
        let effect: ResetEffect | AcceptedEffect;
        if (v.kind === 'observed-cache-reset') {
            exactKeys(v, ['ordinal', 'kind', 'phase', 'actualCurrentFrame', 'sessionLoadGame']);
            if (v.phase !== 'queue-ai-multiplayer-cache-reset' || typeof v.sessionLoadGame !== 'boolean')
                throw new Error('Require the explicit native Queue_AI_Multiplayer cache reset phase.');
            const actualCurrentFrame = integer(v.actualCurrentFrame, 0, 0x7fffffff, 'actual current reset frame');
            if (actualCurrentFrame !== 0 && !v.sessionLoadGame)
                throw new Error('Require actual current Frame0 or observed Session.LoadGame cache reset.');
            slots = emptySlots();
            generation++;
            effect = Object.freeze({ kind: 'observed-cache-reset', actualCurrentFrame, sessionLoadGame: v.sessionLoadGame });
        } else if (v.kind === 'accepted-megamission-frameinfo') {
            exactKeys(v, ['ordinal', 'kind', 'acceptedComplete', 'observedSenderHouseId', 'payload']);
            if (generation === 0)
                throw new Error('Require explicit fresh observed MegaMission cache reset before extraction.');
            if (v.acceptedComplete !== true)
                throw new Error('Require independently declared complete successful native extraction observation.');
            const observedSenderHouseId = integer(v.observedSenderHouseId, 0, 7, 'observed sender house');
            if (observedSenderHouseId !== pinned.senderHouseId)
                throw new Error('Observed extraction sender differs from declared single observed house.');
            const got = readAcceptedFrame(v.payload, observedSenderHouseId, pinned, slots,
                YURI1001_MEGA_EXPANSION_BUDGET - expandedRecordCount);
            slots = got.slots;
            expandedRecordCount += got.effect.expandedRecordCount;
            effect = got.effect;
        } else {
            throw new Error('Unsupported YR1.001 MegaMission cache observation kind.');
        }
        steps.push(Object.freeze({ ordinal: i, effect, state: snapshot(generation, slots) }));
    }
    return Object.freeze({
        kind: 'offline-observed-megamission-cache-reference', profile: pinned,
        initial, steps: Object.freeze(steps), final: steps[steps.length - 1].state, expandedRecordCount,
    });
}
