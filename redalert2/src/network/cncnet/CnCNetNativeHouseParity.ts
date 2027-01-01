/** Narrow, offline stock-observation diagnostic. No payload is sent to a game or network. */
import type { NativeSetup } from './CnCNetNativeReplay';
import type { NativeTimeline } from './CnCNetNativeEvents';

export const MP_PHASE = 'multiplayer-post-logic-pre-orders' as const;
export interface HouseObservation {
    frame: number;
    enginePlayer: number;
    credits: number;
    defeated: boolean;
}
export interface HouseCandidate {
    format: 'ra2-native-house-observations-1';
    phase: typeof MP_PHASE;
    package: string;
    map: string;
    seed: number;
    build: string;
    houses: { stock: number; engine: number }[];
    samples: HouseObservation[];
}

const int = (v: unknown, lo: number, hi: number) =>
    typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi;

/** A valid multiplayer launch is needed because stock singleplayer samples are
 * AFTER its event queue instead of BEFORE. No automatic phase conversion. */
export function nativeSamplePhase(s: NativeSetup) {
    return s.launch && s.scenarioKind !== 'campaign' &&
        (s.recordedStart?.gameMode===3 || s.recordedStart?.gameMode===4) ? MP_PHASE : 'unverified';
}

export function compareNativeHouseObservations(setup: NativeSetup, timeline: NativeTimeline, c: HouseCandidate) {
    if (!setup.closedCleanly || !timeline.clean)
        throw new Error('Choose a cleanly finished native recording.');
    if (nativeSamplePhase(setup) !== MP_PHASE || c?.phase !== MP_PHASE)
        throw new Error('Multiplayer pre-order sample phase is not established.');
    if (c.format !== 'ra2-native-house-observations-1' ||
        !c.package || c.package !== setup.packageLabel ||
        !c.map || c.map !== setup.mapLabel || !int(c.seed, -0x80000000, 0xffffffff) || c.seed !== setup.seed ||
        typeof c.build !== 'string' || !c.build.trim() || c.build.length > 192)
        throw new Error('Candidate version or setup differs from recording.');
    // The pinned writer stamps TotalFrames from the last frame it
    // successfully wrote, together with CleanShutdown, only after it
    // writes the end marker and finishes the compressed stream. A valid
    // final 60-frame sample is not evidence that the intervening tail
    // agrees with that header. Require the decoded record frontier too;
    // ordinary non-sample frames need not be contiguous.
    if (!int(setup.frames, 0, 0x7fffffff) || timeline.firstFrame !== 0 || timeline.lastFrame !== setup.frames)
        throw new Error('Need complete recorded 60-frame coverage from frame 0: final written frame must match the clean header.');
    const refs = timeline.houseSamples ?? [];
    if (!refs.length || refs.length !== timeline.houseSampleCount)
        throw new Error('A complete native house sample projection is required.');
    if (!Array.isArray(c.houses) || c.houses.length < 1 || c.houses.length > 32)
        throw new Error('Supply independently identified house bindings.');
    const bindings = new Map<number, number>(), engines = new Set<number>();
    for (const h of c.houses) {
        if (!h || !int(h.stock, 0, 0x7fffffff) || !int(h.engine, 0, 31) || bindings.has(h.stock) || engines.has(h.engine))
            throw new Error('Invalid or duplicate house binding.');
        bindings.set(h.stock, h.engine);
        engines.add(h.engine);
    }
    const expected = refs.filter(r => bindings.has(r.house));
    const frames = [...new Set(refs.map(r => r.frame))].sort((a,b) => a - b);
    if (frames.length < 2 || frames[0] !== 0 || frames.some((f, i) => f !== i * 60) ||
        setup.frames === undefined || frames.at(-1)! > setup.frames || setup.frames - frames.at(-1)! >= 60)
        throw new Error('Need complete recorded 60-frame coverage from frame 0.');
    if (expected.length !== frames.length * bindings.size)
        throw new Error('A mapped house is missing at a native sample.');
    if (!Array.isArray(c.samples) || c.samples.length < 1 || c.samples.length > 16384)
        throw new Error('Invalid candidate house observations.');
    const rows = new Map<string, HouseObservation>();
    for (const sample of c.samples) {
        if (!sample || !int(sample.frame, 0, 0x7fffffff) || !engines.has(sample.enginePlayer) ||
            !int(sample.credits, -0x80000000, 0x7fffffff) || typeof sample.defeated !== 'boolean')
            throw new Error('Invalid candidate house observation.');
        const key = sample.frame + ':' + sample.enginePlayer;
        if (rows.has(key)) throw new Error('Duplicate candidate house observation.');
        rows.set(key, sample);
    }
    const expectedKeys = new Set(expected.map(ref => ref.frame + ':' + bindings.get(ref.house)));
    if ([...rows.keys()].some(key => !expectedKeys.has(key)))
        throw new Error('Candidate contains unexpected frame or house observations.');
    let compared = 0;
    for (const ref of expected.sort((a,b) => a.frame - b.frame || a.house - b.house)) {
        const enginePlayer = bindings.get(ref.house)!;
        const row = rows.get(ref.frame + ':' + enginePlayer);
        if (!row) return { compared, firstDifference: { kind: 'coverage', frame: ref.frame, house: ref.house, enginePlayer } };
        for (const [field, value] of [['credits', ref.values.credits], ['defeated', !!(ref.values.flags & 1)]] as const) {
            if (row[field] !== value)
                return { compared, firstDifference: { kind: 'state', frame: ref.frame, house: ref.house, enginePlayer, field, recorded: value, candidate: row[field] } };
        }
        compared++;
    }
    return { compared, firstDifference: undefined };
}
