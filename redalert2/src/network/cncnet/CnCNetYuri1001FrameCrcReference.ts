/**
 * Offline fold of caller-supplied native GameCRC contribution words only.
 * NOT CRC::Memory, current project Game.getHash(), replay's low16 sample, or
 * a native game-state extractor. This module never draws from any RNG.
 */
import { YURI1001_SOURCE_REFERENCE } from './CnCNetYuri1001RngReference';

export const YURI1001_FRAME_CRC_PROFILE = Object.freeze({
    format: 'ra2-yuri1001-observed-frame-crc-reference-1',
    ...YURI1001_SOURCE_REFERENCE,
    phase: 'native-multiplayer-post-logic-pre-orders',
    wordBoundary: 'explicit-native-add-crc-words-in-source-traversal-order',
    drawBoundary: 'existing-native-scenario-draw-folded-by-compute-game-crc',
} as const);
export const MAX_YURI1001_CRC_WORDS = 131_072;
const GROUP_ORDER = [
    'infantry', 'units', 'buildings', 'houseMapClear',
    'displayLayers', 'logicObjects',
] as const;
export type Yuri1001CrcGroup = (typeof GROUP_ORDER)[number];
export interface Yuri1001FrameCrcObservation {
    readonly profile: typeof YURI1001_FRAME_CRC_PROFILE;
    readonly basis: 'authored-vector' | 'caller-supplied-native-observation';
    readonly frame: number;
    /** Each group contains uint32 bits of the *actual Add_CRC arguments*
     * in that group's native traversal order, already resolved and filtered
     * by the independent observer. Never project object IDs or FNV. */
    readonly contributions: Readonly<Record<Yuri1001CrcGroup, readonly number[]>>;
    /** The already observed draw that was actually folded, not the subsequent
     * Fill_Sync_State's separate draw or a YRRP comparison byte. */
    readonly foldedScenarioDrawBits: number;
}
export interface Yuri1001FrameCrcReference {
    readonly kind: 'offline-source-reference';
    readonly frame: number;
    readonly phase: typeof YURI1001_FRAME_CRC_PROFILE.phase;
    readonly crcBits: number;
    readonly foldedWordCount: number;
    readonly foldedScenarioDrawBits: number;
    readonly groupEnds: readonly {
        readonly group: Yuri1001CrcGroup;
        readonly words: number;
        readonly crcBits: number;
    }[];
}

const record = (v: unknown, label: string): Record<string, unknown> => {
    if (!v || typeof v !== 'object' || Array.isArray(v))
        throw new Error('Invalid YR1.001 observed frame CRC ' + label + '.');
    return v as Record<string, unknown>;
};
const integer = (v: unknown, max: number, label: string): number => {
    if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0 || v > max)
        throw new Error('Invalid YR1.001 observed frame CRC ' + label + '.');
    return v;
};

/** Mathematically: uint32(rotateLeft1(prior) + suppliedWord). */
function foldOne(prior: number, word: number): number {
    const oneBitRotation = ((prior << 1) | (prior >>> 31)) >>> 0;
    return (oneBitRotation + word) >>> 0;
}

/**
 * Independent offline reference for the source-reported matched game CRC
 * folding primitive. The caller asserts exact observed word order, source
 * profile and phase; this computation cannot establish authenticity,
 * completeness or the matching native runtime. It never observes project
 * state, invokes native code, infers coordinates, or advances an RNG.
 */
export function foldYuri1001ObservedFrameCrc(input: unknown): Yuri1001FrameCrcReference {
    const v = record(input, 'observation');
    const profile = record(v.profile, 'profile');
    for (const [key, expected] of Object.entries(YURI1001_FRAME_CRC_PROFILE)) {
        if (profile[key] !== expected)
            throw new Error('Require explicit pinned YR1.001 game-CRC source/phase/word/draw boundaries.');
    }
    if (v.basis !== 'authored-vector' && v.basis !== 'caller-supplied-native-observation')
        throw new Error('Require explicit observed-word or authored-vector basis.');
    const frame = integer(v.frame, 0x7fffffff, 'frame');
    const groups = record(v.contributions, 'contributions');
    const keys = Object.keys(groups).sort();
    if (keys.length !== GROUP_ORDER.length ||
        keys.some((k, i) => k !== [...GROUP_ORDER].sort()[i]))
        throw new Error('Require exactly the six native contribution groups in the declared observation.');
    const foldedScenarioDrawBits = integer(v.foldedScenarioDrawBits, 0xffffffff, 'folded scenario draw word');
    let count = 1; // include the final already observed draw.
    let crcBits = 0;
    const groupEnds: Yuri1001FrameCrcReference['groupEnds'][number][] = [];
    for (const group of GROUP_ORDER) {
        const words = groups[group];
        if (!Array.isArray(words) || words.length > MAX_YURI1001_CRC_WORDS - count)
            throw new Error('Invalid or oversized YR1.001 observed frame CRC words.');
        count += words.length;
        for (const word of words) {
            // MapIsClear is a bool in this retail reference. Other groups are
            // opaque contribution words, not inferred object identities/state.
            crcBits = foldOne(crcBits, integer(word, group === 'houseMapClear' ? 1 : 0xffffffff, group + ' word'));
        }
        groupEnds.push({ group, words: words.length, crcBits });
    }
    return {
        kind: 'offline-source-reference',
        frame,
        phase: YURI1001_FRAME_CRC_PROFILE.phase,
        crcBits: foldOne(crcBits, foldedScenarioDrawBits),
        foldedWordCount: count,
        foldedScenarioDrawBits,
        groupEnds,
    };
}
