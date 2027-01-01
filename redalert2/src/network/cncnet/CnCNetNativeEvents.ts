/** Offline inspector for the documented YRRP v1 frame layout at spawner c69d7d7.
 * A recorded order is evidence of bytes in a DoList, not that our simulation produced the same state.
 */
import { readNativeHeader, type NativeRecordingSource } from './CnCNetNativeReplay';

const MiB = 1024 * 1024;
const MAX_COMPRESSED = 24 * MiB,
    MAX_INFLATED = 48 * MiB;
const MAX_HOUSE_SAMPLES = 16_384, HOUSE_PREVIEW = 32;
const MAX_RECORDS = 600_000,
    MAX_EVENTS = 300_000,
    MAX_BLOCKS = 1_800_000;
export const ORDER_PREVIEW = 64;

// Vanilla EventClass wire payload sizes. FrameInfo (0x1c) is FOUR bytes in recordings, not seven.
const sizes = [
    0, 5, 5, 4, 23, 24, 5, 5, 0, 5, 5, 16, 0, 4, 12, 12, 12, 5, 8, 0, 16, 5, 5, 4, 4, 0, 0, 1, 4, 0, 10, 4, 5,
    2, 0, 4, 4, 104, 64, 0, 4, 5, 10, 0, 5, 4, 12,
];
const names = [
    'Empty',
    'Power on',
    'Power off',
    'Alliance',
    'Unit mission',
    'Formation mission',
    'Idle',
    'Scatter',
    'Destruct',
    'Deploy',
    'Detonate',
    'Place',
    'Options',
    'Game speed',
    'Produce',
    'Suspend',
    'Abandon',
    'Primary factory',
    'Special placement',
    'Exit',
    'Animation',
    'Repair',
    'Sell',
    'Sell cell',
    'Special',
    'Frame sync',
    'Message',
    'Response time',
    'Frame info',
    'Save',
    'Archive',
    'Add player',
    'Timing',
    'Process time',
    'Page user',
    'Remove player',
    'Latency adjustment',
    'Mega frame info',
    'Packet timing',
    'About to exit',
    'Fallback host',
    'Address change',
    'Plan connect',
    'Plan commit',
    'Plan node delete',
    'All cheer',
    'Abandon all',
];
const targetTypes = new Set([1, 2, 6, 7, 9, 10, 17, 21, 22, 44]);
/** Target-only commands with a local action projection; excludes broader mission semantics. */
export const isNativeBoundTargetType = (type: number) => type === 9 || type === 21 || type === 22;
const productionTypes = new Set([11, 14, 15, 16]);
const missionNames: Record<number, string> = {
    1: 'Attack',
    2: 'Move',
    3: 'Queued move',
    5: 'Guard',
    7: 'Enter',
    8: 'Capture',
    10: 'Harvest',
    11: 'Area guard',
    13: 'Stop',
    25: 'Patrol',
    29: 'Attack move',
};

export interface NativeTarget {
    id: number;
    rtti: number;
}
export type NativeAction =
    | { kind: 'alliance'; house: number }
    | { kind: 'target'; target: NativeTarget }
    | { kind: 'production'; rtti: number; index: number; naval: boolean; cell?: { x: number; y: number } }
    | { kind: 'sell-cell'; x: number; y: number }
    | { kind: 'special-place'; index: number; x: number; y: number }
    | {
          kind: 'mission';
          mission: number;
          unit: NativeTarget;
          target: NativeTarget;
          destination: NativeTarget;
          follow: NativeTarget;
          planning: number;
      }
    | {
          kind: 'formation-mission';
          mission: number;
          unit: NativeTarget;
          target: NativeTarget;
          destination: NativeTarget;
          speed: number;
          maxSpeed: number;
      }
    | { kind: 'two-targets'; from: NativeTarget; to: NativeTarget };
export interface NativeOrder {
    capture: number;
    execute: number;
    house: number;
    type: number;
    name: string;
    action: NativeAction;
}
export const HOUSE_SAMPLE_FIELDS = [
    'credits', 'storedOreValue', 'creditsSpent', 'harvestedCredits', 'powerOutput', 'powerDrain',
    'units', 'infantry', 'aircraft', 'buildings', 'armyValue', 'buildingValue', 'unitsKilled',
    'buildingsKilled', 'unitsLost', 'buildingsLost', 'unitsBuilt', 'buildingsBuilt', 'score', 'flags',
] as const;
export interface NativeHouseSample {
    frame: number;
    house: number;
    values: Record<(typeof HOUSE_SAMPLE_FIELDS)[number], number>;
}
// Separate pre-logic lifecycle inputs, not E_REMOVEPLAYER events and not a
// defeated-state observation. Numeric house IDs are native identities only.
export interface NativeDroppedHouse {
    capture: number;
    house: number;
    flaggedFrame: number;
}
export const DROPPED_HOUSE_PREVIEW = 32;
export const MAX_FRAME_HASH_SAMPLES = 180_000;
export interface NativeFrameHashSample { frame:number; crc:number }
export interface NativeTimeline {
    kind: 'timeline';
    clean: boolean;
    records: number;
    events: number;
    decodedOrders: number;
    otherEvents: number;
    extensionEvents: number;
    firstFrame?: number;
    lastFrame?: number;
    stateSamples: number;
    /** Collected in a separate opt-in projection, never the ordinary preview. */
    stateHashSamples?: NativeFrameHashSample[];
    /** Number of recorded native SelectedByPlayer trigger springs, not cosmetic selection IDs. */
    selectionTriggerCount: number;
    droppedHouseCount: number;
    droppedHouses: NativeDroppedHouse[];
    houseSampleCount?: number;
    moveOrderCount?: number;
    attackOrderCount?: number;
    stopOrderCount?: number;
    /** Only the strict, complete ordinary Produce/Place collection sets this. */
    productionOrderCount?: number;
    /** Only the strict complete mixed ordinary structure + ground Move collector sets this. */
    mixedGroundOrderCount?: number;
    houseSamples?: NativeHouseSample[];
    preview: NativeOrder[];
    histogram: { type: number; name: string; count: number }[];
}
/** Ordinary-order rehearsals have no DroppedHouses lifecycle adapter.
 * Require an explicitly inspected empty set, not an older missing field. */
export function requireNoDroppedHouseInputs(t:NativeTimeline) {
    if(t.droppedHouseCount!==0 || !Array.isArray(t.droppedHouses) || t.droppedHouses.length!==0)
        throw new Error('Missing or unsupported native dropped-house lifecycle input; ordinary order rehearsal cannot reproduce it.');
}
/** YRRP tag 5 can spring attached scenario triggers before ordinary logic.
 * The partial ordinary order projections cannot interpret those inputs. */
export function requireNoSelectionTriggerInputs(t:NativeTimeline) {
    if(t.selectionTriggerCount!==0)
        throw new Error('Missing or unsupported native selection-trigger input; ordinary order rehearsal cannot reproduce it.');
}
const eventName = (type: number) =>
    names[type] ??
    (type === 48 ? 'Response time 2' : type === 49 ? 'Chat metadata' : 'Extension 0x' + type.toString(16));
class Cursor {
    at = 0;
    constructor(readonly bytes: Uint8Array) {}
    take(n: number) {
        if (n > this.bytes.length - this.at) throw new Error('Truncated YRRP frame or event.');
        const pos = this.at;
        this.at += n;
        return pos;
    }
    byte() {
        return this.bytes[this.take(1)];
    }
    uint() {
        let n = 0;
        for (let i = 0; i < 5; i++) {
            const b = this.byte();
            if (i === 4 && b > 15) break;
            n += (b & 127) * 2 ** (7 * i);
            if (b < 128) return n;
        }
        throw new Error('Invalid YRRP 32-bit integer.');
    }
}
const decodedTypes = new Set([...targetTypes, ...productionTypes, 3, 4, 5, 18, 23, 30, 42]);
function readOrder(type: number, view: DataView, p: number): NativeAction {
    const i32 = (n: number) => view.getInt32(p + n, true),
        short = (n: number) => view.getInt16(p + n, true),
        u8 = (n: number) => view.getUint8(p + n);
    const target = (n: number): NativeTarget => ({ id: i32(n), rtti: u8(n + 4) });
    if (type === 3) return { kind: 'alliance', house: i32(0) };
    if (targetTypes.has(type)) return { kind: 'target', target: target(0) };
    if (productionTypes.has(type))
        return {
            kind: 'production',
            rtti: i32(0),
            index: i32(4),
            naval: !!i32(8),
            ...(type === 11 ? { cell: { x: short(12), y: short(14) } } : {}),
        };
    if (type === 23) return { kind: 'sell-cell', x: short(0), y: short(2) };
    if (type === 18) return { kind: 'special-place', index: i32(0), x: short(4), y: short(6) };
    // The standard mission has a gap before Target; formation orders do not.
    if (type === 4)
        return {
            kind: 'mission',
            mission: u8(5),
            unit: target(0),
            target: target(7),
            destination: target(12),
            follow: target(17),
            planning: u8(22),
        };
    if (type === 5)
        return {
            kind: 'formation-mission',
            mission: u8(5),
            unit: target(0),
            target: target(6),
            destination: target(11),
            speed: i32(16),
            maxSpeed: i32(20),
        };
    if (type === 30 || type === 42) return { kind: 'two-targets', from: target(0), to: target(5) };
    throw new Error('Unsupported recorded order.');
}
export function describeOrder(o: NativeAction) {
    const target = (t: NativeTarget) => t.id + ' (kind ' + t.rtti + ')';
    switch (o.kind) {
        case 'alliance':
            return 'house ' + o.house;
        case 'target':
            return 'target ' + target(o.target);
        case 'production':
            return (
                'type ' +
                o.rtti +
                ', index ' +
                o.index +
                (o.naval ? ', naval' : '') +
                (o.cell ? ' at cell ' + o.cell.x + ', ' + o.cell.y : '')
            );
        case 'sell-cell':
            return 'cell ' + o.x + ', ' + o.y;
        case 'special-place':
            return 'index ' + o.index + ' at cell ' + o.x + ', ' + o.y;
        case 'mission':
        case 'formation-mission':
            return (
                (missionNames[o.mission] ?? 'Mission ' + o.mission) +
                '; unit ' +
                target(o.unit) +
                ', target ' +
                target(o.target) +
                ', destination ' +
                target(o.destination) +
                (o.kind === 'mission'
                    ? ', follow ' + target(o.follow) + ', planning ' + o.planning
                    : ', speed ' + o.speed + ', max ' + o.maxSpeed)
            );
        case 'two-targets':
            return 'from ' + target(o.from) + ' to ' + target(o.to);
    }
}
/** Known observation blocks only in the deliberately narrow strict
 * rehearsal branches. Never skip an unknown, selection-trigger, speed, side-channel or drop input while
 * claiming that every supported simulation command is accounted for. */
function checkStrictObservationBlock(tag:number,bytes:Uint8Array,seen:Set<number>,scope:'production'|'mixed ground',
    frame:number,recordedGameSpeed:number) {
    // Pinned ReplaySystem.cpp springs tag5 as TriggerEvent::SelectedByPlayer
    // before frame logic, potentially running Change House or Create Team.
    // This is not the inert selection observation (tag2).
    if(tag===5)throw new Error('Unsupported '+scope+' replay block 5 (selection-trigger simulation input).');
    // The pinned c69d7d7 writer resets LastRecordedGameSpeed to -1
    // and emits tag 4 when the captured speed differs. Its playback first
    // applies the header speed, then the frame's speed block. At native
    // frame zero only, one identical, valid single-byte setting is a
    // redundant startup observation. It does not transform speed indices,
    // execute a speed command or establish native/project timing parity.
    // A later tag, duplicate, malformed or different value is still held.
    if(tag===4){
        if(frame!==0||recordedGameSpeed>6||bytes.length!==1||bytes[0]!==recordedGameSpeed||seen.has(tag))
            throw new Error('Unsupported '+scope+' replay block 4 (require one header-identical frame-zero startup speed).');
        seen.add(tag);
        return;
    }
    if(![1,2,6,7,8,10].includes(tag))
        throw new Error('Unsupported '+scope+' replay block '+tag+' (speed, side-channel, lifecycle or unknown).');
    if(tag!==8&&seen.has(tag))throw new Error('Duplicate '+scope+' observation block '+tag+'.');
    seen.add(tag);
    const c=new Cursor(bytes);
    if(tag===1){c.uint();c.uint();}
    else if(tag===2){
        const n=c.uint();
        if(n>4096)throw new Error('Invalid '+scope+' observation selection size.');
        for(let i=0;i<n;i++)c.uint();
    }else if(tag===6){
        const n=c.uint(),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),houses=new Set<number>();
        if(n<1||n>32||bytes.length-c.at!==n*84)throw new Error('Invalid '+scope+' observation house sample size.');
        for(let i=0;i<n;i++){
            const at=c.take(84),house=view.getInt32(at,true);
            if(house<0||houses.has(house))throw new Error('Invalid '+scope+' observation house identity.');
            houses.add(house);
        }
    }else if(tag===7){
        const n=c.uint();
        if(n<1||n>1024)throw new Error('Invalid '+scope+' observation MoneyIn count.');
        c.take(n*12);
    }else if(tag===8)c.take(36);
    else if(tag===10&&c.byte()>3)throw new Error('Invalid '+scope+' observation sidebar tab.');
    if(c.at!==bytes.length)throw new Error('Invalid '+scope+' observation block length.');
}
function bounds(view: DataView, start: number, size: number) {
    // Never inflate the trailing checkpoint archive or statistics (both are optional).
    const ranges: { start: number; end: number }[] = [];
    for (const at of [1060, 1072]) {
        const off = view.getBigUint64(at, true),
            count = view.getUint32(at + 8, true);
        if (!count && !off) continue;
        if (!count || !off || off < BigInt(start) || off + BigInt(count) > BigInt(size))
            throw new Error('Invalid YRRP trailer range.');
        ranges.push({ start: Number(off), end: Number(off) + count });
    }
    if (ranges.length === 2 && ranges[0].end > ranges[1].start)
        throw new Error('Overlapping or out-of-order YRRP trailers.');
    const end = ranges[0]?.start ?? size;
    if (end <= start || end - start > MAX_COMPRESSED)
        throw new Error('Missing or oversized compressed frame stream (24 MiB limit).');
    return end;
}
async function inflate(block: Pick<Blob, 'stream'>, signal?: AbortSignal) {
    let stream: DecompressionStream;
    try {
        stream = new DecompressionStream('deflate-raw');
    } catch {
        throw new Error('Raw DEFLATE is not available in this browser.');
    }
    const reader = block.stream().pipeThrough(stream, { signal }).getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
        for (;;) {
            signal?.throwIfAborted();
            const { value, done } = await reader.read();
            if (done) break;
            if (value.length > MAX_INFLATED - total)
                throw new RangeError('Expanded frame stream exceeds 48 MiB.');
            chunks.push(value);
            total += value.length;
        }
    } catch (e) {
        try {
            await reader.cancel();
        } catch {}
        signal?.throwIfAborted();
        if (e instanceof RangeError) throw e;
        throw new Error('Unable to decompress the YRRP frame stream.');
    } finally {
        reader.releaseLock();
    }
    const result = new Uint8Array(total);
    let at = 0;
    for (const chunk of chunks) {
        result.set(chunk, at);
        at += chunk.length;
    }
    return result;
}

export async function readNativeEvents(
    file: NativeRecordingSource,
    signal?: AbortSignal,
    projection: 'preview' | 'target-orders' | 'house-samples' | 'move-orders' | 'attack-orders' | 'stop-orders' | 'state-hashes' | 'production-orders' | 'mixed-ground-orders' = 'preview',
) {
    const h = await readNativeHeader(file, signal);
    if (h.kind === 'unknown-version') return h;
    const end = bounds(h.view, h.end, file.size);
    const bytes = await inflate(file.slice(h.end, end), signal);
    const c = new Cursor(bytes),
        view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const out: NativeTimeline = {
        kind: 'timeline',
        clean: !!(h.view.getUint32(1056, true) & 1),
        records: 0,
        events: 0,
        decodedOrders: 0,
        otherEvents: 0,
        extensionEvents: 0,
        stateSamples: 0,
        selectionTriggerCount: 0,
        droppedHouseCount: 0,
        droppedHouses: [],
        preview: [],
        histogram: [],
    };
    const productionOnly=projection==='production-orders';
    const mixedGroundOnly=projection==='mixed-ground-orders';
    const strictOnly=productionOnly||mixedGroundOnly;
    const strictScope=productionOnly?'production':'mixed ground';
    const recordedGameSpeed=h.view.getUint32(1040,true);
    if(strictOnly&&recordedGameSpeed>6) throw new Error('Invalid '+strictScope+' recorded game speed index.');
    if(productionOnly) out.productionOrderCount=0;
    if(mixedGroundOnly) out.mixedGroundOrderCount=0;
    if (projection === 'state-hashes') out.stateHashSamples = [];
    if (projection !== 'target-orders' && projection !== 'move-orders' && projection !== 'attack-orders' &&
        projection !== 'stop-orders' && projection !== 'state-hashes' && !strictOnly) {
        out.houseSampleCount = 0;
        out.houseSamples = [];
    }
    if (projection === 'move-orders') out.moveOrderCount = 0;
    if (projection === 'attack-orders') out.attackOrderCount = 0;
    if (projection === 'stop-orders') out.stopOrderCount = 0;
    const histogram = new Uint32Array(256);
    let current = -1,
        blocks = 0,
        operations = 0;
    // Yield to rendering and replacement-file selection even for a replay with many tiny records.
    const yieldEvery = async () => {
        await new Promise<void>((r) => setTimeout(r, 0));
        signal?.throwIfAborted();
    };
    for (;;) {
        signal?.throwIfAborted();
        const head = c.uint();
        if (head === 0) {
            if (c.at !== bytes.length) throw new Error('Unexpected bytes after the YRRP end marker.');
            break;
        }
        const delta = head >>> 1;
        if (!delta || delta > 0x3fffffff || current + delta > 0x7fffffff)
            throw new Error('Invalid YRRP frame advance.');
        current += delta;
        out.firstFrame ??= current;
        out.lastFrame = current;
        if (++out.records > MAX_RECORDS) throw new Error('Frame inspection limit reached.');
        if (head & 1) {
            const at = c.take(2);
            out.stateSamples++;
            if (out.stateHashSamples) {
                if (out.stateHashSamples.length >= MAX_FRAME_HASH_SAMPLES)
                    throw new Error('Recorded state-checksum inspection limit reached (180000 samples).');
                out.stateHashSamples.push({ frame:current, crc:view.getUint16(at,true) });
            }
        }
        const n = c.uint();
        if (n > 16_384 || n > MAX_EVENTS - out.events)
            throw new Error('YRRP event count exceeds the inspection limit.');
        if(strictOnly&&(n>1||out.events+n>1024))
            throw new Error('Require at most one '+strictScope+' event per frame and 1024 total.');
        out.events += n;
        let hadHouseBlock = false;
        const strictBlocks=strictOnly?new Set<number>():undefined;
        for (;;) {
            const tag = c.uint();
            if (!tag) break;
            if (++blocks > MAX_BLOCKS) throw new Error('Frame block count exceeds the inspection limit.');
            const len = c.uint();
            if (len > MiB) throw new Error('Invalid YRRP frame block size.');
            const start = c.take(len);
            // Tags 6 and 9 carry observations and lifecycle inputs respectively,
            // not viewer/chat records. Tag 9 must be inspected in *every* projection:
            // the pinned writer records some Flag_To_Die calls outside the event queue.
            // Other tags and trailer archives remain opaque.
            if(strictBlocks)checkStrictObservationBlock(tag,bytes.subarray(start,start+len),strictBlocks,strictScope,current,recordedGameSpeed);
            else if (tag === 5) {
                // Pinned native FrameBlock_SelectionTriggers uses non-empty
                // uint32 unique IDs, max 4096. Count all, even in narrow
                // order views; these trigger springs are not normal orders.
                const sub = new Cursor(bytes.subarray(start, start + len));
                const count = sub.uint();
                if (count < 1 || count > 4096)
                    throw new Error('Invalid YRRP selection-trigger count.');
                for (let j = 0; j < count; j++) sub.uint();
                if (sub.at !== len) throw new Error('Invalid YRRP selection-trigger block length.');
                out.selectionTriggerCount += count;
            } else if (tag === 9) {
                const sub = new Cursor(bytes.subarray(start, start + len));
                const count = sub.uint();
                if (count > 32) throw new Error('Invalid YRRP dropped-house count.');
                for (let j = 0; j < count; j++) {
                    const house = sub.uint(), flaggedFrame = sub.uint();
                    if (house > 0x7fffffff || flaggedFrame > 0x7fffffff)
                        throw new Error('Invalid YRRP dropped-house identity or flagged frame.');
                    out.droppedHouseCount++;
                    if (out.droppedHouses.length < DROPPED_HOUSE_PREVIEW)
                        out.droppedHouses.push({ capture: current, house, flaggedFrame });
                }
                if (sub.at !== len) throw new Error('Invalid YRRP dropped-house block length.');
            } else if (tag === 6 && out.houseSamples) {
                if (hadHouseBlock) throw new Error('Duplicate YRRP house sample block.');
                hadHouseBlock = true;
                const sub = new Cursor(bytes.subarray(start, start + len));
                const count = sub.uint();
                if (count < 1 || count > 32 || len - sub.at !== count * 84)
                    throw new Error('Invalid YRRP house sample size.');
                const seen = new Set<number>();
                for (let j = 0; j < count; j++) {
                    const pos = start + sub.take(84);
                    const house = view.getInt32(pos, true);
                    if (house < 0 || seen.has(house))
                        throw new Error('Invalid or duplicate YRRP house sample identity.');
                    seen.add(house);
                    out.houseSampleCount!++;
                    const max = projection === 'house-samples' ? MAX_HOUSE_SAMPLES : HOUSE_PREVIEW;
                    if (out.houseSamples.length < max) {
                        const values = Object.fromEntries(HOUSE_SAMPLE_FIELDS.map((field, i) => [
                            field, field === 'flags' ? view.getUint32(pos + (i + 1) * 4, true)
                                : view.getInt32(pos + (i + 1) * 4, true),
                        ])) as NativeHouseSample['values'];
                        out.houseSamples.push({ frame: current, house, values });
                    } else if (projection === 'house-samples') throw new Error('House sample inspection limit reached (16384).');
                }
            }
            if ((++operations & 8191) === 0) await yieldEvery();
        }
        for (let i = 0; i < n; i++) {
            const type = c.byte(),
                code = c.byte(),
                who = code >= 128 ? code - 256 : code;
            const z = c.uint(),
                execute = (current + ((z >>> 1) ^ -(z & 1))) >>> 0;
            if(productionOnly){
                if(type!==11&&type!==14)throw new Error('Unsupported mixed production replay event '+type+' at frame '+current+'.');
                if(z!==0)throw new Error('Require zero-delta native production events at frame '+current+'.');
                out.productionOrderCount!++;
            } else if(mixedGroundOnly){
                if(type!==11&&type!==14&&type!==4)throw new Error('Unsupported mixed ground replay event '+type+' at frame '+current+'.');
                if(z!==0)throw new Error('Require zero-delta native mixed ground events at frame '+current+'.');
                out.mixedGroundOrderCount!++;
            }
            const unknown = type >= sizes.length && type !== 48 && type !== 49;
            const length = unknown ? c.uint() : (sizes[type] ?? (type === 48 ? 2 : 16));
            if (length > 104) throw new Error('Invalid YRRP extension-event size.');
            const p = c.take(length);
            histogram[type]++;
            if (unknown) out.extensionEvents++;
            if (decodedTypes.has(type)) {
                out.decodedOrders++;
                const moveCandidate = projection === 'move-orders' &&
                    (type === 4 || type === 5) && view.getUint8(p+5) === 2;
                const attackCandidate = projection === 'attack-orders' &&
                    (type === 4 || type === 5) && view.getUint8(p+5) === 1;
                const stopCandidate = projection === 'stop-orders' &&
                    (type === 4 || type === 5) && view.getUint8(p+5) === 13;
                if (moveCandidate) out.moveOrderCount!++;
                if (attackCandidate) out.attackOrderCount!++;
                if (stopCandidate) out.stopOrderCount!++;
                if (projection === 'state-hashes' ? false
                    : strictOnly ? true
                    : projection === 'stop-orders' ? stopCandidate && out.preview.length < 1024
                    : projection === 'attack-orders' ? attackCandidate && out.preview.length < 1024
                    : projection === 'move-orders' ? moveCandidate && out.preview.length < 1024
                    : projection === 'target-orders' ? isNativeBoundTargetType(type) && out.preview.length < 1024
                    : out.preview.length < ORDER_PREVIEW)
                    out.preview.push({
                        capture: current,
                        execute,
                        house: who,
                        type,
                        name: eventName(type),
                        action: readOrder(type, view, p),
                    });
            } else out.otherEvents++;
            if ((++operations & 8191) === 0) await yieldEvery();
        }
        if ((++operations & 8191) === 0) await yieldEvery();
    }
    out.histogram = Array.from(histogram, (count, type) => ({ type, name: eventName(type), count })).filter(
        (x) => x.count,
    );
    return out;
}
