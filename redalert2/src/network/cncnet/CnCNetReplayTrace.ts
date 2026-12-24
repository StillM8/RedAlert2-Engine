/** Offline, normalized evidence; never a network packet, a native replay decoder or an attestation. */
export const TRACE_FORMAT = 'ra2-cncnet/semantic-trace-1';
export const TRACE_MAX_BYTES = 12 * 1024 * 1024;
export const TRACE_MAX_TICK = 30_000;
export type TraceSource = 'engine-local' | 'fixture-oracle' | 'stock-observation';
export type Datum = number | string | boolean;
export interface TraceHeader {
    format: typeof TRACE_FORMAT;
    source: TraceSource;
    build: string;
    phase: 'after-turn';
    scenario: string;
    mod: string;
    settings: string;
    seed: number;
    observations: string[];
    commands: string;
}
export interface TraceTick {
    tick: number;
    applied: string[];
    values: Datum[];
}
export interface ReplayTrace {
    header: TraceHeader;
    frames: TraceTick[];
}
export interface Difference {
    kind: 'setup' | 'coverage' | 'command' | 'state';
    field: string;
    tick?: number;
    reference: Datum;
    candidate: Datum;
}
export interface TraceResult {
    comparedFrames: number;
    difference?: Difference;
}
const object = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);
function display(v: unknown, max = 192): v is string {
    return typeof v === 'string' && v.length > 0 && v.length <= max && !/[\u0000-\u001F\u007F]/.test(v);
}
const datum = (v: unknown): v is Datum =>
    typeof v === 'boolean' || (typeof v === 'number' && Number.isSafeInteger(v)) || display(v, 256);
function assertHeader(v: unknown): asserts v is TraceHeader {
    if (
        !object(v) ||
        v.format !== TRACE_FORMAT ||
        v.phase !== 'after-turn' ||
        !['engine-local', 'fixture-oracle', 'stock-observation'].includes(v.source as string)
    )
        throw new Error('Unsupported trace schema, source or tick phase.');
    for (const k of ['build', 'scenario', 'mod', 'settings', 'commands'])
        if (!display(v[k])) throw new Error('Invalid trace header: ' + k + '.');
    if (!Number.isSafeInteger(v.seed) || Number(v.seed) < -2147483648 || Number(v.seed) > 0xffffffff)
        throw new Error('Invalid trace seed.');
    if (
        !Array.isArray(v.observations) ||
        v.observations.length < 1 ||
        v.observations.length > 96 ||
        v.observations.some((x) => typeof x !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,70}$/.test(x)) ||
        new Set(v.observations).size !== v.observations.length
    )
        throw new Error('Expected 1–96 unique named observations.');
}
function assertTick(v: unknown, tick: number, count: number): asserts v is TraceTick {
    if (!object(v) || v.tick !== tick) throw new Error('Missing, duplicate or non-contiguous tick ' + tick + '.');
    if (
        !Array.isArray(v.applied) ||
        v.applied.length > 256 ||
        v.applied.some((x) => !display(x, 192)) ||
        (tick === 0 && v.applied.length)
    )
        throw new Error('Invalid ordered command list at tick ' + tick + '.');
    if (!Array.isArray(v.values) || v.values.length !== count || v.values.some((x) => !datum(x)))
        throw new Error('Missing or invalid observations at tick ' + tick + '.');
}
export function readTrace(text: string): ReplayTrace {
    if (text.length > TRACE_MAX_BYTES || new TextEncoder().encode(text).length > TRACE_MAX_BYTES)
        throw new Error('Trace exceeds 12 MiB.');
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/, TRACE_MAX_TICK + 4);
    if (lines[lines.length - 1] === '') lines.pop();
    if (lines.length < 3 || lines.length > TRACE_MAX_TICK + 2)
        throw new Error('Need tick 0 and 1–30000 completed turns.');
    const parse = (line: string, index: number) => {
        try {
            return JSON.parse(line) as unknown;
        } catch {
            throw new Error('Invalid trace JSON at line ' + index + '.');
        }
    };
    const header = parse(lines[0], 1);
    assertHeader(header);
    const frames: TraceTick[] = [];
    for (let i = 1; i < lines.length; i++) {
        const frame = parse(lines[i], i + 1);
        assertTick(frame, i - 1, header.observations.length);
        frames.push(frame);
    }
    return { header, frames };
}
export function writeTrace(trace: ReplayTrace): string {
    assertHeader(trace.header);
    if (trace.frames.length < 2 || trace.frames.length > TRACE_MAX_TICK + 1)
        throw new Error('Invalid number of trace frames.');
    const rows = [JSON.stringify(trace.header)],
        encoder = new TextEncoder();
    let bytes = encoder.encode(rows[0]).length + 1;
    for (const [i, f] of trace.frames.entries()) {
        assertTick(f, i, trace.header.observations.length);
        const row = JSON.stringify(f);
        bytes += encoder.encode(row).length + 1;
        if (bytes > TRACE_MAX_BYTES) throw new Error('Trace exceeds 12 MiB.');
        rows.push(row);
    }
    return rows.join('\n') + '\n';
}
export async function readTraceFile(file: File): Promise<ReplayTrace> {
    if (file.size > TRACE_MAX_BYTES) throw new Error('Trace exceeds 12 MiB.');
    return readTrace(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()));
}
/** Tick 0 is initial state. At tick N>0 compare commands applied during N-1, then their observable results after update. */
export function compareTraces(ref: ReplayTrace, can: ReplayTrace): TraceResult {
    const a = ref.header,
        b = can.header;
    for (const k of ['scenario', 'mod', 'settings', 'seed', 'commands'] as const)
        if (a[k] !== b[k])
            return {
                comparedFrames: 0,
                difference: { kind: 'setup', field: k, reference: a[k], candidate: b[k] },
            };
    const ia = new Map(a.observations.map((n, i) => [n, i])),
        ib = new Map(b.observations.map((n, i) => [n, i]));
    const axes = [...new Set([...ia.keys(), ...ib.keys()])].sort();
    for (const k of axes)
        if (!ia.has(k) || !ib.has(k))
            return {
                comparedFrames: 0,
                difference: {
                    kind: 'coverage',
                    field: k,
                    reference: ia.has(k) ? 'observed' : 'not observed',
                    candidate: ib.has(k) ? 'observed' : 'not observed',
                },
            };
    const steps = Math.min(ref.frames.length, can.frames.length);
    for (let i = 0; i < steps; i++) {
        const x = ref.frames[i],
            y = can.frames[i];
        for (let j = 0; j < Math.max(x.applied.length, y.applied.length); j++)
            if (x.applied[j] !== y.applied[j])
                return {
                    comparedFrames: i,
                    difference: {
                        kind: 'command',
                        tick: i,
                        field: 'command[' + j + ']',
                        reference: x.applied[j] ?? '(missing)',
                        candidate: y.applied[j] ?? '(missing)',
                    },
                };
        for (const k of axes) {
            const u = x.values[ia.get(k)!],
                v = y.values[ib.get(k)!];
            if (u !== v)
                return {
                    comparedFrames: i,
                    difference: { kind: 'state', tick: i, field: k, reference: u, candidate: v },
                };
        }
    }
    if (ref.frames.length !== can.frames.length)
        return {
            comparedFrames: steps,
            difference: {
                kind: 'coverage',
                tick: steps,
                field: 'last recorded tick',
                reference: ref.frames.length - 1,
                candidate: can.frames.length - 1,
            },
        };
    return { comparedFrames: steps };
}
export function describeTraceResult(result: TraceResult): string {
    const d = result.difference;
    if (!d)
        return (
            result.comparedFrames +
            ' matching frames including initial state. This covers only the recorded commands and observations; it does not certify stock-client cross-play.'
        );
    return (
        (d.tick === undefined ? 'Traces not comparable' : 'First difference at tick ' + d.tick) +
        ' · ' +
        d.kind +
        ' · ' +
        d.field +
        ': reference ' +
        JSON.stringify(d.reference) +
        ', candidate ' +
        JSON.stringify(d.candidate) +
        '.'
    );
}
