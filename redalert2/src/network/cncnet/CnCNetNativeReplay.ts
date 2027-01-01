/** Public XNA YRRP v1 container. Read only the recorded setup, never execute its settings or its event tail. */
import {
    compareCnCNetLaunches,
    inspectCnCNetLaunch,
    MAX_SPAWN_BYTES,
    readLaunchSections,
    type LaunchCheck,
} from './CnCNetLaunchCheck';

// Browser Files and bounded, positional reads from an already-open CLI file handle.
export interface NativeRecordingSource {
    size: number;
    slice(start: number, end: number): Pick<Blob, 'arrayBuffer' | 'stream'>;
}
const PREFIX = 12;
const V1_BYTES = 1096;
const HEADER_LIMIT = 64 * 1024;
const EMBEDDED_LIMIT = 32 * 1024 * 1024;
const u32 = (v: DataView, at: number) => v.getUint32(at, true);

/** Initial simulation fields described by the pinned YRRP v1 header and
 * native canonical descriptor. These are recorded values, never a seal
 * verification, RNG transplant, or proof that the reader can play the game. */
export interface NativeRecordedStart {
    gameMode: number;
    uniqueIdCounter: number;
    seed: number;
    randomNext1: number;
    randomNext2: number;
    randomizerTable: readonly number[];
    gameSpeed: number;
}
const boundedInt = (n:unknown,min:number,max:number): n is number =>
    typeof n==='number' && Number.isInteger(n) && n>=min && n<=max;
function validRecordedStart(s?:NativeRecordedStart):s is NativeRecordedStart {
    return !!s && [0,3,4,5].includes(s.gameMode) &&
        boundedInt(s.uniqueIdCounter,0,0x7fffffff) && boundedInt(s.seed,-0x80000000,0x7fffffff) &&
        boundedInt(s.randomNext1,0,249) && boundedInt(s.randomNext2,0,249) &&
        boundedInt(s.gameSpeed,0,6) && Array.isArray(s.randomizerTable) &&
        s.randomizerTable.length===250 && Array.from(s.randomizerTable).every(n=>boundedInt(n,0,0xffffffff));
}
function readRecordedStart(v:DataView):NativeRecordedStart|undefined {
    const s:NativeRecordedStart={
        gameMode:u32(v,12),
        uniqueIdCounter:v.getInt32(16,true),
        seed:v.getInt32(20,true),
        randomNext1:v.getInt32(24,true),
        randomNext2:v.getInt32(28,true),
        randomizerTable:Array.from({length:250},(_,i)=>u32(v,32+4*i)),
        gameSpeed:u32(v,1040),
    };
    // Keep the ordinary metadata inspector useful even for damaged or unknown
    // startup fields, but never mark those fields as compared successfully.
    return validRecordedStart(s)?s:undefined;
}
export interface NativeSetup {
    kind: 'setup';
    version: 1;
    closedCleanly: boolean;
    // Undefined for an incomplete recording, even if the unfinished header has a number.
    frames?: number;
    fps: number;
    recordedStart?: NativeRecordedStart;
    recordedAt?: string;
    trailingBytes: number;
    packageLabel?: string;
    trackedFiles?: ReadonlyMap<string, string>;
    mapLabel?: string;
    mode?: string;
    seed?: number;
    players: { slot: number; name: string; side?: number; spectator: boolean }[];
    scenarioKind: 'campaign' | 'other' | 'unknown';
    launch?: LaunchCheck;
    // This is the effective map, NOT the original map referenced by [Settings]MapSHA1.
    effectiveMap?: Uint8Array;
}
export type NativeRecording = NativeSetup | { kind: 'unknown-version'; version: number };

function abortIfNeeded(signal?: AbortSignal) {
    if (signal?.aborted) throw new DOMException('This selection was replaced.', 'AbortError');
}
function part(stored: number, raw: number, rawLimit: number, label: string) {
    if ((stored === 0) !== (raw === 0) || stored > EMBEDDED_LIMIT || raw > rawLimit)
        throw new Error('Invalid or oversized embedded ' + label + '.');
}
export async function inflateExact(block: Pick<Blob, 'stream'>, size: number, label: string, signal?: AbortSignal) {
    abortIfNeeded(signal);
    let inflate: DecompressionStream;
    try {
        inflate = new DecompressionStream('deflate-raw');
    } catch {
        throw new Error('This browser does not support raw DEFLATE for replay files.');
    }
    const reader = block.stream().pipeThrough(inflate, { signal }).getReader();
    const out = new Uint8Array(size);
    let offset = 0;
    try {
        for (;;) {
            abortIfNeeded(signal);
            const { done, value } = await reader.read();
            if (done) break;
            if (value.byteLength > size - offset) throw new Error('Length mismatch.');
            out.set(value, offset);
            offset += value.byteLength;
        }
        if (offset !== size) throw new Error('Length mismatch.');
    } catch {
        try {
            await reader.cancel();
        } catch {
            /* a failed decoder may already be closed */
        }
        abortIfNeeded(signal);
        throw new Error('Unreadable embedded ' + label + ' (DEFLATE data or length mismatch).');
    } finally {
        reader.releaseLock();
    }
    return out;
}
const label = (s?: string) => (s && s.length <= 512 && !/[\x00-\x1f\x7f]/.test(s) ? s : undefined);
const int = (s?: string) => (s && /^-?\d+$/.test(s) && Number.isSafeInteger(+s) ? +s : undefined);
const yes = (s?: string) => /^(yes|true|1)$/i.test(s ?? '');
function manifest(entries?: Map<string, string>) {
    if (!entries?.size) return undefined;
    const files = new Map<string, string>();
    for (const entry of entries.values()) {
        const split = entry.lastIndexOf('|');
        const path = split > 0 ? entry.slice(0, split).replaceAll('\\', '/').toLowerCase() : '';
        const value = entry.slice(split + 1);
        // A declaration is compared as data only. Never resolve or open a recorded path.
        if (
            !label(path) ||
            path.split('/').some((s) => !s || s === '.' || s === '..') ||
            /[:|]/.test(path) ||
            !/^[0-9a-f]{40}$/i.test(value) ||
            files.has(path)
        )
            return undefined;
        files.set(path, value.toLowerCase());
    }
    return files;
}
function readTime(v: DataView) {
    const seconds = v.getBigUint64(1044, true);
    // There is no recording timestamp to report for zero or out-of-range timestamps.
    return seconds > 0n && seconds <= 253402300799n
        ? new Date(Number(seconds) * 1000).toISOString()
        : undefined;
}
/** Range reads shared by setup and optional event inspection. No event or trailer data is fetched here. */
export async function readNativeHeader(file: NativeRecordingSource, signal?: AbortSignal) {
    abortIfNeeded(signal);
    if (file.size < PREFIX) throw new Error('Not a YRRP recording: missing file header.');
    const prefix = new DataView(await file.slice(0, PREFIX).arrayBuffer());
    if (u32(prefix, 0) !== 0x50525259) throw new Error('Not a native CnCNet YRRP recording.');
    const ver = u32(prefix, 4);
    // Future formats guarantee only the prefix. Don't inspect their fields.
    if (ver !== 1) return { kind: 'unknown-version' as const, version: ver };
    const headerBytes = u32(prefix, 8);
    if (headerBytes < V1_BYTES || headerBytes > HEADER_LIMIT || headerBytes > file.size)
        throw new Error('Invalid YRRP v1 header length.');
    const view = new DataView(await file.slice(0, V1_BYTES).arrayBuffer());
    const iniStored = u32(view, 1032),
        mapStored = u32(view, 1036);
    const iniRaw = u32(view, 1084),
        mapRaw = u32(view, 1088);
    part(iniStored, iniRaw, MAX_SPAWN_BYTES, 'spawn.ini');
    part(mapStored, mapRaw, EMBEDDED_LIMIT, 'spawnmap.ini');
    const mapAt = headerBytes + iniStored,
        end = mapAt + mapStored;
    if (end > file.size) throw new Error('Recording ends before its embedded setup files.');
    abortIfNeeded(signal);
    return { kind: 'header' as const, view, headerBytes, mapAt, end, iniRaw, mapRaw };
}
export async function readNativeRecording(
    file: NativeRecordingSource,
    signal?: AbortSignal,
    // Independent caller-supplied routing interpretation, never inferred
    // from recorded protocol, tunnel address or signed port values.
    routingMode?: 'legacy-v2',
): Promise<NativeRecording> {
    const header = await readNativeHeader(file, signal);
    if (header.kind === 'unknown-version') return header;
    const { view, headerBytes, mapAt, end, iniRaw, mapRaw } = header;
    const closedCleanly = (u32(view, 1056) & 1) !== 0;
    const speed = Math.min(u32(view, 1040), 6);
    const info: NativeSetup = {
        kind: 'setup',
        version: 1,
        closedCleanly,
        frames: closedCleanly ? u32(view, 1052) : undefined,
        fps: [60, 45, 30, 20, 15, 12, 10][speed],
        recordedStart: readRecordedStart(view),
        recordedAt: readTime(view),
        trailingBytes: file.size - end,
        scenarioKind: 'unknown',
        players: [],
    };
    if (iniRaw) {
        const decoded = await inflateExact(file.slice(headerBytes, mapAt), iniRaw, 'spawn.ini', signal);
        // XNA uses UTF-8 for the embedded file, not the local Windows codepage.
        const text = new TextDecoder('utf-8').decode(decoded);
        const sections = readLaunchSections(text, true),
            f = sections.get('settings');
        if (!f) throw new Error('The embedded spawn.ini has no Settings section.');
        info.packageLabel = label(f.get('gamepackageversion'));
        info.trackedFiles = manifest(sections.get('replayfilehashes'));
        info.mapLabel = label(f.get('uimapname'));
        info.mode = label(f.get('uigamemode'));
        info.seed = int(f.get('seed'));
        info.scenarioKind = yes(f.get('issingleplayer')) ? 'campaign' : 'other';
        for (let slot = 0; slot < 8; slot++) {
            const player = slot === 0 ? f : sections.get('other' + slot);
            const name =
                label(player?.get('name')) ||
                (!slot && info.scenarioKind === 'campaign' ? 'Player' : undefined);
            if (!name) {
                if (slot) break;
                else continue;
            }
            info.players.push({
                slot,
                name,
                side: int(player?.get('side')),
                spectator: yes(player?.get('isspectator')),
            });
        }
        // Campaign/skirmish/other package INIs may not implement our strict multiplayer contract.
        try {
            info.launch = inspectCnCNetLaunch(text, routingMode);
        } catch {
            /* Metadata remains inspectable; do not assert parity. */
        }
    }
    if (mapRaw)
        info.effectiveMap = await inflateExact(file.slice(mapAt, end), mapRaw, 'spawnmap.ini', signal);
    abortIfNeeded(signal);
    return info;
}

/** Don't normalize, transcode or ignore trailing bytes: the launcher actually passed this generated file. */
export function sameMapBytes(a: Uint8Array, b: Uint8Array) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
}
export async function checkNativeEffectiveMap(info: NativeSetup, file: Blob) {
    if (!info.effectiveMap) throw new Error('This recording has no embedded generated map.');
    if (file.size !== info.effectiveMap.length) return false;
    return sameMapBytes(info.effectiveMap, new Uint8Array(await file.arrayBuffer()));
}

/** Compare **setup evidence**, never event bytes or per-tick results. Both inputs stay local. */
export function compareNativeSetups(a: NativeSetup, b: NativeSetup) {
    const different: string[] = [],
        unchecked: string[] = [];
    const unknown = (x?: string) => !x || /(?:^|\s)unknown$/i.test(x);
    if (unknown(a.packageLabel) || unknown(b.packageLabel)) unchecked.push('game package/version');
    else if (a.packageLabel !== b.packageLabel) different.push('game package/version');
    if (!a.launch || !b.launch) unchecked.push('full multiplayer launch settings');
    else {
        const { differences, unchecked: missing } = compareCnCNetLaunches(a.launch, b.launch, 'recordings');
        different.push(...differences.filter((x) => x !== 'launch option: gamepackageversion'));
        unchecked.push(...missing);
        const modeA = a.launch.session.routingMode, modeB = b.launch.session.routingMode;
        if (modeA !== modeB) different.push('recorded launch routing interpretation');
        else if (modeA === 'legacy-v2') {
            // STARTV2 associates one allocated signed slot with each name.
            // The recorder's local slot is Settings.Port; all other slots
            // are listed in OtherN order. Compare by name, not perspective.
            const namedSlots = (l: LaunchCheck) => new Map(l.players.map((p, i) =>
                [p.name, i === 0 ? l.session.port : l.otherGamePorts[i - 1]] as const));
            const left = namedSlots(a.launch), right = namedSlots(b.launch);
            if (left.size !== right.size || [...left].some(([name, slot]) => right.get(name) !== slot))
                different.push('Legacy V2 named allocated slots');
        }
    }
    if (a.seed !== undefined && b.seed !== undefined && a.seed !== b.seed && !different.includes('seed'))
        different.push('seed');
    const startA=a.recordedStart,startB=b.recordedStart;
    if(!validRecordedStart(startA)||!validRecordedStart(startB))unchecked.push('native initial simulation state');
    else {
        if(startA.gameMode!==startB.gameMode)different.push('native game mode');
        if(startA.uniqueIdCounter!==startB.uniqueIdCounter)different.push('native initial object counter');
        if(startA.seed!==startB.seed)different.push('native initial engine seed');
        if(startA.randomNext1!==startB.randomNext1 || startA.randomNext2!==startB.randomNext2)
            different.push('native initial RNG cursors');
        if(startA.randomizerTable.some((v,i)=>v!==startB.randomizerTable[i]))
            different.push('native initial RNG table');
        if(startA.gameSpeed!==startB.gameSpeed)different.push('native recorded game speed');
        if((a.launch && ![3,4].includes(startA.gameMode)) ||
            (b.launch && ![3,4].includes(startB.gameMode)))
            unchecked.push('native header mode versus multiplayer launch');
    }
    if (!a.trackedFiles || !b.trackedFiles) unchecked.push('recorded file list');
    else {
        const paths = new Set([...a.trackedFiles.keys(), ...b.trackedFiles.keys()]);
        const changed = [...paths].filter((path) => a.trackedFiles!.get(path) !== b.trackedFiles!.get(path));
        if (changed.length) different.push('recorded file list (' + changed.length + ' differing)');
    }
    if (!a.effectiveMap || !b.effectiveMap) unchecked.push('generated map bytes');
    else if (!sameMapBytes(a.effectiveMap, b.effectiveMap)) different.push('generated map bytes');
    // No frame equality in the setup verdict: two players can stop recording at different times.
    return { different, unchecked };
}
