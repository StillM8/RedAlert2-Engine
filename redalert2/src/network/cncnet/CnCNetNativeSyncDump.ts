/**
 * Offline, structural reader for a narrow native sync diagnostic text layout.
 * Not a native replay, packet, execution or state-capture adapter. The dump's
 * declarations do not authenticate a binary or assign a sampling phase.
 * No path, identifier or command appearing in the input is ever followed.
 */
export const NATIVE_SYNC_DUMP_MAX_BYTES = 5 * 1024 * 1024;
export const NATIVE_SYNC_DUMP_MAX_LINE_BYTES = 16 * 1024;
export const NATIVE_SYNC_DUMP_MAX_LINES = 30_000;
export const NATIVE_SYNC_DUMP_MAX_OBJECTS = 10_000;
export const NATIVE_SYNC_DUMP_MAX_CLASS_ROWS = 20_000;
export const NATIVE_SYNC_DUMP_CRC_INDICES = 256;

const CLASS_SECTIONS = [
    'house type crcs', 'house crcs', 'unit type crcs', 'unit crcs',
    'infantry type crcs', 'infantry crcs', 'building type crcs', 'building crcs',
    'aircraft type crcs', 'aircraft crcs', 'anim type crcs', 'anim crcs',
    'team type crcs', 'team crcs', 'script type crcs', 'script crcs',
    'tag type crcs', 'tag crcs', 'trigger type crcs', 'trigger crcs',
    'factory crcs', 'warhead crcs', 'weapon crcs', 'particle type crcs',
    'particle crcs', 'bullet crcs', 'smudge type crcs', 'overlay type crcs',
    'tiberium crcs',
] as const;
export type NativeSyncClassSection = typeof CLASS_SECTIONS[number];
const SECTION_SET = new Set<string>(CLASS_SECTIONS);
const OBJECT_CLASSES = [
    'anim', 'bullet', 'unit', 'infantry', 'building', 'aircraft',
    'terrain', 'overlay', 'projectile', 'particle', 'smudge',
] as const;
export type NativeSyncObjectClass = typeof OBJECT_CLASSES[number];
const OBJECT_CLASS_SET = new Set<string>(OBJECT_CLASSES);

export interface NativeSyncHeader {
    version: string;
    internalVersion: number;
    build: string;
    /** Both are separate declarations, not interchangeable frame indices. */
    frames: number;
    frame: number;
    gameSpeed?: { label: string; value: number };
    declaredSeed?: { label: string; value: number };
    /** An explicitly printed diagnostic scalar, not a seed or PRNG table. */
    randomScalar?: { label: string; value: number };
    scalarCrc?: number;
}

export interface NativeSyncCrcRow {
    index: number;
    crc: number;
}

export interface NativeSyncClassTable {
    section: NativeSyncClassSection;
    rows: NativeSyncCrcRow[];
}

export interface NativeSyncOwnerLabel {
    /** Parser-local label handle. Never a stable house/player identifier. */
    occurrence: number;
    label: string;
    reportedSlot?: number;
}

export interface NativeSyncObjectDescriptor {
    /** Parser-local occurrence, not a persistent native or engine object ID. */
    occurrence: number;
    reportedOrdinal: number;
    category: NativeSyncObjectClass;
    typeIndex: number;
    typeLabel: string;
    ownerOccurrence: number;
    reportedOwnerSlot?: number;
}

export interface NativeSyncSecondaryState {
    /** Separately counted typed row. No implicit descriptor association. */
    occurrence: number;
    coord: readonly [number, number];
    facing: number;
    mission: number;
    typeIndex: number;
    typeLabel: string;
    speed?: number;
    unsupportedFieldCount: number;
}

export interface NativeSyncDump {
    format: 'native-sync-dump-structural-1';
    /** Local content binding for an independent witness, NOT a game CRC. */
    sourceSha256: string;
    lineCount: number;
    header: NativeSyncHeader;
    /** Exact indexed stored table, not a phase-labelled frame history. */
    crcRing: NativeSyncCrcRow[];
    classTables: NativeSyncClassTable[];
    owners: NativeSyncOwnerLabel[];
    descriptors: NativeSyncObjectDescriptor[];
    secondaryStates: NativeSyncSecondaryState[];
    unsupportedObjectRows: number;
    unsupportedSectionCount: number;
}

const fail = (line: number, reason: string): never => {
    // Errors contain a line ordinal and fixed reason only. Input text can
    // contain player names, install paths and other private metadata.
    throw new Error('Native sync dump line ' + line + ': ' + reason);
};
const int32 = (v: string, line: number, reason: string) => {
    if (!/^[+-]?\d{1,10}$/.test(v)) return fail(line, reason);
    const n = Number(v);
    if (!Number.isSafeInteger(n) || n < -0x80000000 || n > 0x7fffffff) return fail(line, reason);
    return n;
};
const uint32 = (v: string, line: number, reason: string) => {
    if (!/^\d{1,10}$/.test(v)) return fail(line, reason);
    const n = Number(v);
    if (!Number.isSafeInteger(n) || n < 0 || n > 0xffffffff) return fail(line, reason);
    return n;
};
const printedScalar = (v: string, line: number, reason: string) => {
    if (!/^[+-]?\d{1,10}$/.test(v)) return fail(line, reason);
    const n = Number(v);
    if (!Number.isSafeInteger(n) || n < -0x80000000 || n > 0xffffffff) return fail(line, reason);
    return n;
};
const printedCrcWord = (v: string, line: number) => {
    // Merely the printed hexadecimal numeric word. No native checksum
    // algorithm, output width or project FNV equivalence is inferred.
    if (!/^(?:0x)?[0-9a-fA-F]{1,8}$/i.test(v)) return fail(line, 'invalid hexadecimal CRC field');
    return Number.parseInt(v.replace(/^0x/i, ''), 16);
};
const opaque = (v: string, line: number, reason: string, limit = 192) => {
    const clean = v.trim();
    if (!clean || clean.length > limit || /[\x00-\x1f\x7f]/.test(clean)) return fail(line, reason);
    return clean;
};

function copyText(bytes: Uint8Array) {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1 || bytes.byteLength > NATIVE_SYNC_DUMP_MAX_BYTES)
        throw new Error('Use a nonempty native sync text dump of at most 5 MiB.');
    // Copy the bounded view before deriving its digest; the caller cannot
    // alter the retained input during an asynchronous digest.
    const input = Uint8Array.from(bytes);
    let lineBytes = 0, lines = 1;
    for (let i = 0; i < input.length; i++) {
        const b = input[i];
        if ((b < 32 && b !== 9 && b !== 10 && b !== 13) || b === 127)
            throw new Error('Native sync dump is not supported plaintext.');
        if (b === 13 && input[i + 1] !== 10)
            throw new Error('Native sync dump requires LF or CRLF line endings.');
        if (b === 10) {
            lines++;
            lineBytes = 0;
        } else if (++lineBytes > NATIVE_SYNC_DUMP_MAX_LINE_BYTES) {
            throw new Error('Native sync dump exceeds the line byte limit.');
        }
        if (lines > NATIVE_SYNC_DUMP_MAX_LINES)
            throw new Error('Native sync dump exceeds the line count limit.');
    }
    let text: string;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(input); }
    catch { throw new Error('Native sync dump must be valid UTF-8 text.'); }
    return { input, lines: text.split(/\r?\n/) };
}

function parseSecondary(line: string, at: number, occurrence: number): NativeSyncSecondaryState {
    // Parse named fields rather than deciding that a nearby row represents
    // a particular descriptor's state. Unknown keys/values are not retained.
    const matches = [...line.matchAll(/\b([A-Za-z][A-Za-z0-9_]{0,31})\s*:\s*/g)];
    const known = new Map<string, string>();
    const order: string[] = [];
    let unsupportedFieldCount = 0;
    for (let i = 0; i < matches.length; i++) {
        const m = matches[i], key = m[1].toLowerCase();
        const from = (m.index ?? 0) + m[0].length;
        const to = i + 1 < matches.length ? matches[i + 1].index : line.length;
        if (!['coord', 'facing', 'mission', 'type', 'speed'].includes(key)) {
            unsupportedFieldCount++;
            continue;
        }
        if (known.has(key)) fail(at, 'duplicate typed secondary field');
        known.set(key, line.slice(from, to).trim());
        order.push(key);
    }
    if (order.slice(0, 4).join(',') !== 'coord,facing,mission,type' ||
        order.length > 5 || (order.length === 5 && order[4] !== 'speed'))
        fail(at, 'unsupported typed secondary field order or coverage');
    const coord = /^([+-]?\d+)\s*,\s*([+-]?\d+)$/.exec(known.get('coord') ?? '');
    const type = /^([+-]?\d+)\s*\(([^()\r\n]{1,128})\)$/.exec(known.get('type') ?? '');
    if (!coord || !type) return fail(at, 'invalid typed secondary coordinate/type field');
    return {
        occurrence,
        coord: [int32(coord[1], at, 'invalid secondary coordinate'), int32(coord[2], at, 'invalid secondary coordinate')],
        facing: int32(known.get('facing') ?? '', at, 'invalid secondary facing'),
        mission: int32(known.get('mission') ?? '', at, 'invalid secondary mission'),
        typeIndex: int32(type[1], at, 'invalid secondary type index'),
        typeLabel: opaque(type[2], at, 'invalid secondary type label', 128),
        ...(known.has('speed') ? { speed: int32(known.get('speed')!, at, 'invalid secondary speed') } : {}),
        unsupportedFieldCount,
    };
}

const parsed = new WeakSet<NativeSyncDump>();

/** A content-bound parser result, not a caller-invented diagnostic object. */
export function isReadNativeSyncDump(value: unknown): value is NativeSyncDump {
    return typeof value === 'object' && value !== null && parsed.has(value as NativeSyncDump);
}

function freezeDump(value: NativeSyncDump) {
    const freeze = (v: unknown) => {
        if (v && typeof v === 'object' && !Object.isFrozen(v)) {
            for (const child of Object.values(v)) freeze(child);
            Object.freeze(v);
        }
    };
    freeze(value);
    parsed.add(value);
    return value;
}

export async function readNativeSyncDump(bytes: Uint8Array): Promise<NativeSyncDump> {
    const { input, lines } = copyText(bytes);
    const header: Partial<NativeSyncHeader> = {};
    const ring = new Map<number, number>();
    const classTables: NativeSyncClassTable[] = [];
    const seenSections = new Set<string>();
    const owners: NativeSyncOwnerLabel[] = [];
    const ownerKeys = new Map<string, number>();
    const descriptors: NativeSyncObjectDescriptor[] = [];
    const secondaryStates: NativeSyncSecondaryState[] = [];
    let unsupportedObjectRows = 0, unsupportedSectionCount = 0, classRowCount = 0;
    let table: { section: NativeSyncClassSection; columns: boolean; rows: Map<number, number> } | undefined;
    const setHeader = <K extends keyof NativeSyncHeader>(key: K, value: NativeSyncHeader[K], at: number) => {
        if (header[key] !== undefined) fail(at, 'duplicate recognized header field');
        header[key] = value;
    };
    const closeTable = (at: number) => {
        if (!table) return;
        if (!table.columns) fail(at, 'recognized class CRC table has no Index/CRC columns');
        classTables.push({
            section: table.section,
            rows: [...table.rows].map(([index, crc]) => ({ index, crc })),
        });
        table = undefined;
    };
    for (const [i, raw] of lines.entries()) {
        const at = i + 1, line = raw.trim();
        if (!line) continue;
        // A class CRC table closes at any new decorated section heading,
        // including an unrecognized one. No numeric row can leak across it.
        const section = /^([*=-]{3,})\s*(.*?)\s*[*=-]{3,}$/.exec(line);
        if (section && section[2].trim()) {
            closeTable(at);
            const name = section[2].toLowerCase().replace(/\s+/g, ' ').trim();
            if (SECTION_SET.has(name)) {
                if (seenSections.has(name)) fail(at, 'duplicate recognized class CRC section');
                seenSections.add(name);
                table = { section: name as NativeSyncClassSection, columns: false, rows: new Map() };
            } else {
                unsupportedSectionCount++;
            }
            continue;
        }
        if (table) {
            if (/^Index\s+CRC$/i.test(line)) {
                if (table.columns) fail(at, 'duplicate class CRC columns');
                table.columns = true;
                continue;
            }
            const row = /^(\d+)\s+((?:0x)?[0-9a-fA-F]+)$/i.exec(line);
            if (row) {
                if (!table.columns) fail(at, 'class CRC row before columns');
                const index = uint32(row[1], at, 'invalid class CRC index');
                if (table.rows.has(index)) fail(at, 'duplicate class CRC index');
                if (++classRowCount > NATIVE_SYNC_DUMP_MAX_CLASS_ROWS) fail(at, 'class CRC row limit exceeded');
                table.rows.set(index, printedCrcWord(row[2], at));
                continue;
            }
            // Do not silently ignore a malformed numeric table row or
            // turn an unrelated header into extra rows.
            if (/^[+\-]?\d/.test(line)) fail(at, 'malformed class CRC row');
            closeTable(at);
        }
        let match: RegExpExecArray | null;
        if ((match = /^Version(?:\s*[:=]\s*|\s+)(.+)$/i.exec(line))) {
            setHeader('version', opaque(match[1], at, 'invalid declared version'), at);
        } else if ((match = /^Internal\s+Version(?:\s*[:=]\s*|\s+)(.+)$/i.exec(line))) {
            setHeader('internalVersion', uint32(match[1].trim(), at, 'invalid internal version'), at);
        } else if (ring.size === 0 && (match = /^(?:[A-Za-z0-9_ -]{1,40}\s+)?Build\s*:\s*(.+)$/i.exec(line))) {
            setHeader('build', opaque(match[1], at, 'invalid declared build'), at);
        } else if ((match = /^Frames\s*:\s*(.+)$/i.exec(line))) {
            setHeader('frames', uint32(match[1], at, 'invalid Frames header'), at);
        } else if ((match = /^Frame\s*:\s*(.+)$/i.exec(line))) {
            setHeader('frame', uint32(match[1], at, 'invalid Frame field'), at);
        } else if ((match = /^(Game\s+Speed(?:\s+[A-Za-z][A-Za-z0-9_-]{0,31})?)\s*:\s*(.+)$/i.exec(line))) {
            setHeader('gameSpeed', { label: match[1].toLowerCase().replace(/\s+/g, ' '), value: uint32(match[2], at, 'invalid declared game speed') }, at);
        } else if ((match = /^(Seed|Random\s*Seed|RNG\s+Seed|Random\s+Number\s+Seed)\s*[:=]\s*(.+)$/i.exec(line))) {
            setHeader('declaredSeed', { label: match[1].toLowerCase().replace(/\s+/g, ' '), value: printedScalar(match[2], at, 'invalid declared seed') }, at);
        } else if ((match = /^(Random\s+Number|Randomizer|RNG)\s*[:=]\s*(.+)$/i.exec(line))) {
            setHeader('randomScalar', { label: match[1].toLowerCase().replace(/\s+/g, ' '), value: printedScalar(match[2], at, 'invalid random scalar') }, at);
        } else if ((match = /^CRC\s*\[\s*(\d+)\s*\]\s*=\s*((?:0x)?[0-9a-fA-F]+)$/i.exec(line))) {
            const index = uint32(match[1], at, 'invalid diagnostic CRC index');
            if (index >= NATIVE_SYNC_DUMP_CRC_INDICES || ring.has(index)) fail(at, 'duplicate or out-of-range diagnostic CRC index');
            ring.set(index, printedCrcWord(match[2], at));
        } else if (/^CRC\s*\[/i.test(line)) {
            fail(at, 'malformed indexed diagnostic CRC row');
        } else if ((match = /^CRC\s*:\s*(.+)$/i.exec(line))) {
            setHeader('scalarCrc', printedCrcWord(match[1], at), at);
        } else if (/^Object\s+/i.test(line)) {
            if (descriptors.length + unsupportedObjectRows >= NATIVE_SYNC_DUMP_MAX_OBJECTS)
                fail(at, 'object descriptor limit exceeded');
            const object = /^Object\s+(\d+)\s*:\s*.*?\b([A-Za-z]+)\s*\(\s*Type\s*:\s*([+-]?\d+)\s*\(([^()\r\n]{1,128})\)\s*\)\s*Owner\s*:\s*(.*?)\s*$/i.exec(line);
            if (!object || !OBJECT_CLASS_SET.has(object[2].toLowerCase())) {
                unsupportedObjectRows++;
                continue;
            }
            const ownerSuffix = /^(.*?)\s+\(\s*([+-]?\d+)\s*\)$/.exec(object[5]);
            const label = opaque(ownerSuffix ? ownerSuffix[1] : object[5], at, 'invalid opaque owner label');
            const reportedSlot = ownerSuffix ? int32(ownerSuffix[2], at, 'invalid reported owner slot') : undefined;
            // Keep a local opaque label handle, never infer a player ID from
            // the label or native numeric suffix. No raw labels in summaries.
            const key = JSON.stringify([label, reportedSlot ?? null]);
            let ownerOccurrence = ownerKeys.get(key);
            if (ownerOccurrence === undefined) {
                ownerOccurrence = owners.length;
                ownerKeys.set(key, ownerOccurrence);
                owners.push({ occurrence: ownerOccurrence, label, ...(reportedSlot === undefined ? {} : { reportedSlot }) });
            }
            descriptors.push({
                occurrence: descriptors.length,
                reportedOrdinal: uint32(object[1], at, 'invalid reported object ordinal'),
                category: object[2].toLowerCase() as NativeSyncObjectClass,
                typeIndex: int32(object[3], at, 'invalid object type index'),
                typeLabel: opaque(object[4], at, 'invalid object type label', 128),
                ownerOccurrence,
                ...(reportedSlot === undefined ? {} : { reportedOwnerSlot: reportedSlot }),
            });
        } else if (/^Coord\s*:/i.test(line)) {
            if (secondaryStates.length >= NATIVE_SYNC_DUMP_MAX_OBJECTS)
                fail(at, 'secondary state row limit exceeded');
            secondaryStates.push(parseSecondary(line, at, secondaryStates.length));
        }
    }
    closeTable(lines.length);
    if (header.version === undefined || header.internalVersion === undefined || header.build === undefined ||
        header.frames === undefined || header.frame === undefined)
        throw new Error('Native sync dump lacks the supported version/build and distinct Frames/Frame declarations.');
    if (ring.size !== NATIVE_SYNC_DUMP_CRC_INDICES)
        throw new Error('Native sync dump requires exactly 256 unique indexed diagnostic CRC values.');
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
    return freezeDump({
        format: 'native-sync-dump-structural-1',
        sourceSha256: [...digest].map(v => v.toString(16).padStart(2, '0')).join(''),
        lineCount: lines.length,
        header: header as NativeSyncHeader,
        crcRing: [...ring].sort((a, b) => a[0] - b[0]).map(([index, crc]) => ({ index, crc })),
        classTables,
        owners,
        descriptors,
        secondaryStates,
        unsupportedObjectRows,
        unsupportedSectionCount,
    });
}

/** Deliberately redacted default view. Never prints declared values, source
 * hash, native ordinals, owner labels, type labels, raw lines or checksums. */
export function summarizeNativeSyncDump(dump: NativeSyncDump) {
    if (!isReadNativeSyncDump(dump)) throw new Error("Summarize a content-bound native sync dump reader result.");
    const categories: Partial<Record<NativeSyncObjectClass, number>> = {};
    for (const row of dump.descriptors) categories[row.category] = (categories[row.category] ?? 0) + 1;
    return {
        format: dump.format,
        lineCount: dump.lineCount,
        declarations: {
            version: true, internalVersion: true, build: true, frames: true, frame: true,
            gameSpeed: dump.header.gameSpeed !== undefined,
            declaredSeed: dump.header.declaredSeed !== undefined,
            randomScalar: dump.header.randomScalar !== undefined,
            scalarCrc: dump.header.scalarCrc !== undefined,
        },
        indexedCrcValues: dump.crcRing.length,
        classTables: dump.classTables.map(v => ({ section: v.section, rows: v.rows.length })),
        descriptorOccurrences: dump.descriptors.length,
        categories,
        ownerLabelOccurrences: dump.owners.length,
        secondaryOccurrences: dump.secondaryStates.length,
        speedOccurrences: dump.secondaryStates.filter(v => v.speed !== undefined).length,
        unsupportedSecondaryFields: dump.secondaryStates.reduce((n, v) => n + v.unsupportedFieldCount, 0),
        unsupportedObjectRows: dump.unsupportedObjectRows,
        unsupportedSectionCount: dump.unsupportedSectionCount,
        // These remain unavailable, not default values or inferred state.
        unavailable: ['verified-match-map-phase', 'stable-object-identity', 'house-economy', 'health', 'native-rng-state', 'frame-aligned-checksums'],
        scope: 'structural native diagnostic text only',
    };
}
