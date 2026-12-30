/**
 * Isolated, offline arithmetic reference for retail Yuri's Revenge 1.001.
 * The public community decomp's pinned matching report is the reference, not
 * an independently executed native binary or a claim about patched CnCNet.
 * No connection to the project's MT19937, simulation, or live turn manager.
 *
 * Provenance: gibbo101/ra2-decomp c2166a428ebb1393ed1ec78b404eecdb1d9e803d,
 * src/random.cpp, include/random.h, data/progress.csv. See the standalone docs
 * for the source-reported functions, attribution and limits.
 */
export const YURI1001_SOURCE_REFERENCE = Object.freeze({
    sourceCommit: 'c2166a428ebb1393ed1ec78b404eecdb1d9e803d',
    targetBuild: 'YR-1.001-retail-CD',
    targetMd5: '937b14db32f07ee47e92a8114ebdbdde',
} as const);
export const YURI1001_RNG_PROFILE = Object.freeze({
    format: 'ra2-yuri1001-rng-reference-1',
    ...YURI1001_SOURCE_REFERENCE,
} as const);
export const YURI1001_RNG_WORD_COUNT = 250;
export const MAX_YURI1001_RANGE_ATTEMPTS = 4096;
const I32_MIN = -0x80000000;
const I32_MAX = 0x7fffffff;
const WORD_MAX = 0xffffffff;
// Published four-round seed-mixer numerical parameters (not copied code).
const MIXING_ROUNDS = [
    [0xbaa96887, 0x4b0f3b58],
    [0x1e17d32c, 0xe874f0c3],
    [0x03bcdc3c, 0x6955c5a6],
    [0x0f33d1b2, 0x55a7ca46],
] as const;

export interface Yuri1001RngState {
    readonly format: typeof YURI1001_RNG_PROFILE.format;
    readonly sourceCommit: typeof YURI1001_SOURCE_REFERENCE.sourceCommit;
    readonly targetBuild: typeof YURI1001_SOURCE_REFERENCE.targetBuild;
    readonly targetMd5: typeof YURI1001_SOURCE_REFERENCE.targetMd5;
    /** A label for the initial reference basis, not certification of native observation. */
    readonly basis: 'seeded-reference' | 'supplied-table-lock-witness';
    /** Seed bit-pattern provenance, not proof the supplied table came from that seed. */
    readonly seedBits: number;
    readonly next1: number;
    readonly next2: number;
    /** Explicitly required: the pinned replay header does not establish this flag. */
    readonly locked: boolean;
    /** Unsigned representation of all 250 int32 table words, in native array order. */
    readonly words: readonly number[];
}
interface MutableState {
    basis: Yuri1001RngState['basis'];
    seedBits: number;
    next1: number;
    next2: number;
    locked: boolean;
    words: number[];
}
export interface Yuri1001RawDraw {
    readonly kind: 'offline-source-reference';
    readonly value: number;
    readonly bits: number;
    readonly drawRequests: 1;
    readonly stateAdvances: 0 | 1;
    readonly state: Yuri1001RngState;
}
export interface Yuri1001RangeDraw {
    readonly kind: 'offline-source-reference';
    readonly value: number;
    readonly bits: number;
    readonly drawRequests: number;
    readonly stateAdvances: number;
    readonly rejectedDraws: number;
    readonly lastRawBits?: number;
    readonly state: Yuri1001RngState;
}

function record(value: unknown, label: string): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Invalid YR1.001 RNG ' + label + '.');
    return value as Record<string, unknown>;
}
function exactProfile(value: Record<string, unknown>) {
    if (value.format !== YURI1001_RNG_PROFILE.format ||
        value.sourceCommit !== YURI1001_SOURCE_REFERENCE.sourceCommit ||
        value.targetBuild !== YURI1001_SOURCE_REFERENCE.targetBuild ||
        value.targetMd5 !== YURI1001_SOURCE_REFERENCE.targetMd5)
        throw new Error('Require explicit pinned YR1.001 retail RNG reference profile.');
}
function integer(value: unknown, min: number, max: number, label: string): number {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max)
        throw new Error('Invalid YR1.001 RNG ' + label + '.');
    return value;
}

/** Explicit conversion of a separately observed signed native seed field.
 * A replay header alone does not establish the native lock flag or call phase. */
export function yuri1001SeedBitsFromSigned(value: unknown): number {
    return integer(value, I32_MIN, I32_MAX, 'signed seed') >>> 0;
}

function freezeState(state: MutableState): Yuri1001RngState {
    return Object.freeze({
        ...YURI1001_RNG_PROFILE,
        basis: state.basis,
        seedBits: state.seedBits,
        next1: state.next1,
        next2: state.next2,
        locked: state.locked,
        words: Object.freeze(state.words),
    });
}
function readState(value: unknown): MutableState {
    const v = record(value, 'state');
    exactProfile(v);
    if (v.basis !== 'seeded-reference' && v.basis !== 'supplied-table-lock-witness')
        throw new Error('Require an explicit supplied table witness or seeded reference basis.');
    if (typeof v.locked !== 'boolean')
        throw new Error('Require explicit native-reference lock flag; no replay-header inference.');
    if (!Array.isArray(v.words) || v.words.length !== YURI1001_RNG_WORD_COUNT)
        throw new Error('Require all 250 YR1.001 RNG table words.');
    return {
        basis: v.basis,
        seedBits: integer(v.seedBits, 0, WORD_MAX, 'seed bits'),
        next1: integer(v.next1, 0, YURI1001_RNG_WORD_COUNT - 1, 'first cursor'),
        next2: integer(v.next2, 0, YURI1001_RNG_WORD_COUNT - 1, 'second cursor'),
        locked: v.locked,
        // Array.from also checks sparse entries. No alias to the caller's table.
        words: Array.from(v.words, (word, i) => integer(word, 0, WORD_MAX, 'table word ' + i)),
    };
}

/**
 * Independently express the documented seed mixer in explicit x86 int32
 * arithmetic: wrapped products/sums, signed right shift (not a generic
 * unsigned rotate), and final conversion to an unsigned stored bit pattern.
 * No time, entropy, native process, or automatic seed selection.
 */
function seedTableWord(seedBits: number, ordinal: number): number {
    let leftLane = seedBits | 0;
    let rightLane = ordinal | 0;
    for (const [keyBefore, keyAfter] of MIXING_ROUNDS) {
        const lane = rightLane ^ keyBefore;
        const low = lane & 0xffff;
        const high = lane >> 16;
        const quadratic = (Math.imul(low, low) + ~Math.imul(high, high)) | 0;
        const interleaved = (quadratic >> 16) | (quadratic << 16);
        const next = leftLane ^ (((interleaved ^ keyAfter) + Math.imul(low, high)) | 0);
        leftLane = rightLane;
        rightLane = next;
    }
    return rightLane >>> 0;
}

/** Constructor reference for an explicit seed bit pattern, not Init_Random
 * (the original game chooses a seed differently across contexts). */
export function createYuri1001RngReference(profile: unknown, seedBits: unknown): Yuri1001RngState {
    exactProfile(record(profile, 'profile'));
    const seed = integer(seedBits, 0, WORD_MAX, 'seed bits');
    return freezeState({
        basis: 'seeded-reference',
        seedBits: seed,
        next1: 0,
        next2: 103,
        locked: false,
        words: Array.from({ length: YURI1001_RNG_WORD_COUNT }, (_, i) => seedTableWord(seed, i)),
    });
}

/** Return signed draw bits via this local reference state only. */
function nextBits(state: MutableState): number {
    if (state.locked) return 0;
    const i = state.next1;
    const bits = (state.words[i] ^ state.words[state.next2]) >>> 0;
    state.words[i] = bits;
    state.next1 = (i + 1) % YURI1001_RNG_WORD_COUNT;
    state.next2 = (state.next2 + 1) % YURI1001_RNG_WORD_COUNT;
    return bits;
}

export function drawYuri1001Raw(value: unknown): Yuri1001RawDraw {
    const state = readState(value);
    const bits = nextBits(state);
    return {
        kind: 'offline-source-reference',
        value: bits | 0,
        bits,
        drawRequests: 1,
        stateAdvances: state.locked ? 0 : 1,
        state: freezeState(state),
    };
}

/**
 * Inclusive range reference using the source's mask-and-reject semantics.
 * Only domains with representable nonnegative signed width and width+1 are
 * admitted, to avoid guessing native overflow/shift-32 behavior. Bad supplied
 * states may never produce an acceptable value: a bounded unsuccessful
 * reference returns no partial state and never mutates its caller.
 */
export function drawYuri1001Range(
    value: unknown,
    first: unknown,
    second: unknown,
    attemptBudget: unknown = MAX_YURI1001_RANGE_ATTEMPTS,
): Yuri1001RangeDraw {
    const state = readState(value);
    const a = integer(first, I32_MIN, I32_MAX, 'range endpoint');
    const b = integer(second, I32_MIN, I32_MAX, 'range endpoint');
    const budget = integer(attemptBudget, 1, MAX_YURI1001_RANGE_ATTEMPTS, 'range attempt budget');
    const lo = Math.min(a, b);
    const width = Math.max(a, b) - lo;
    if (width > I32_MAX - 1)
        throw new Error('YR1.001 range width exceeds the supported signed arithmetic domain.');
    if (width === 0) return {
        kind: 'offline-source-reference',
        value: lo, bits: lo >>> 0,
        drawRequests: 0, stateAdvances: 0, rejectedDraws: 0,
        state: freezeState(state),
    };
    const mask = WORD_MAX >>> Math.clz32(width);
    for (let requests = 1; requests <= budget; requests++) {
        const raw = nextBits(state);
        const offset = raw & mask;
        if (offset <= width) {
            const result = lo + offset;
            return {
                kind: 'offline-source-reference',
                value: result,
                bits: result >>> 0,
                drawRequests: requests,
                stateAdvances: state.locked ? 0 : requests,
                rejectedDraws: requests - 1,
                lastRawBits: raw,
                state: freezeState(state),
            };
        }
    }
    throw new Error('YR1.001 range reference exhausted its bounded rejection budget; no partial result.');
}
