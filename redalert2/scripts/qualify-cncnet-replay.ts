import { readNativeIdentities } from '../src/network/cncnet/CnCNetNativeIdentities';
import { NATIVE_SYNC_DUMP_MAX_BYTES, readNativeSyncDump, summarizeNativeSyncDump } from '../src/network/cncnet/CnCNetNativeSyncDump';
import { compareNativeSyncDumps } from '../src/network/cncnet/CnCNetNativeSyncDumpCompare';
import {bindNativeMixedGround,type MixedGroundBindings} from '../src/network/cncnet/CnCNetNativeMixedGroundPlan';
import {bindNativeProduction,type ProductionBindings} from '../src/network/cncnet/CnCNetNativeProductionPlan';
import { compareNativeFrameHashes,describeNativeFrameHashComparison } from '../src/network/cncnet/CnCNetNativeFrameHashes';
import { bindNativeStops, encodeBoundStopActions, type StopBindings } from "../src/network/cncnet/CnCNetNativeStopPlan";
import { bindNativeAttacks, encodeBoundAttackActions, type AttackBindings } from "../src/network/cncnet/CnCNetNativeAttackPlan";
import { bindNativeMoves, encodeBoundMoveActions, type MoveBindings } from "../src/network/cncnet/CnCNetNativeMovePlan";
import { projectCnCNetInitialAlliances } from "../src/network/cncnet/CnCNetInitialAlliances";
import { projectFixedCnCNetSpawns } from "../src/network/cncnet/CnCNetFixedSpawnPlan";
import { projectXnaMapCode, compareXnaMapObjects } from '../src/network/cncnet/CnCNetEffectiveSetup';
/** Local CLI; no lobby, executable loading, script execution from a trace, or network operations. */
import { constants } from 'node:fs';
import { mkdir, open, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
    TRACE_MAX_BYTES,
    readTrace,
    writeTrace,
    compareTraces,
    describeTraceResult,
} from '../src/network/cncnet/CnCNetReplayTrace';
import {
    bindNativeTargets,
    encodeBoundTargetActions,
    type TargetBindings,
} from '../src/network/cncnet/CnCNetNativeTargetPlan';
import { compareNativeHouseObservations, nativeSamplePhase, type HouseCandidate } from '../src/network/cncnet/CnCNetNativeHouseParity';
import { describeOrder, readNativeEvents, type NativeTimeline } from '../src/network/cncnet/CnCNetNativeEvents';
import {
    readNativeRecording,
    compareNativeSetups,
    type NativeRecordingSource,
} from '../src/network/cncnet/CnCNetNativeReplay';

async function read(path: string) {
    const f = await open(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
    try {
        const st = await f.stat();
        if (!st.isFile() || st.size > TRACE_MAX_BYTES)
            throw new Error('Use a regular local trace file of at most 12 MiB.');
        const buf = Buffer.alloc(st.size);
        let at = 0;
        while (at < buf.length) {
            const n = (await f.read(buf, at, buf.length - at, at)).bytesRead;
            if (!n) throw new Error('File changed while reading.');
            at += n;
        }
        if ((await f.stat()).size !== buf.length) throw new Error('File changed while reading.');
        return readTrace(new TextDecoder('utf-8', { fatal: true }).decode(buf));
    } finally {
        await f.close();
    }
}
async function native<T extends { kind: string }>(
    path: string,
    decode: (s: NativeRecordingSource) => Promise<T>,
) {
    const f = await open(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
    try {
        const before = await f.stat();
        if (!before.isFile()) throw new Error('Choose a regular local recording file.');
        // An fd-backed Bun.file().slice() can share a moving read cursor across slices.
        // Use absolute, bounded reads for the two overlapping header ranges and both payloads.
        const range = async (start: number, end: number) => {
            if (
                !Number.isSafeInteger(start) ||
                !Number.isSafeInteger(end) ||
                start < 0 ||
                end < start ||
                end > before.size
            )
                throw new Error('Invalid recording range.');
            const out = new Uint8Array(end - start);
            for (let i = 0; i < out.length; ) {
                const n = (await f.read(out, i, out.length - i, start + i)).bytesRead;
                if (!n) throw new Error('Recording changed while reading.');
                i += n;
            }
            return out;
        };
        const record = await decode({
            size: before.size,
            slice(start, end) {
                return {
                    arrayBuffer: async () => (await range(start, end)).buffer,
                    stream: () => {
                        let at = start;
                        return new ReadableStream<Uint8Array<ArrayBuffer>>({
                            async pull(ctl) {
                                if (at === end) {
                                    ctl.close();
                                    return;
                                }
                                const until = Math.min(at + 64 * 1024, end);
                                ctl.enqueue(await range(at, until));
                                at = until;
                            },
                        });
                    },
                };
            },
        });
        const after = await f.stat();
        if (
            before.size !== after.size ||
            before.mtimeMs !== after.mtimeMs ||
            before.ctimeMs !== after.ctimeMs
        )
            throw new Error('Recording changed while reading; close the match before comparing.');
        return record;
    } finally {
        await f.close();
    }
}
function supported<T extends { kind: 'setup' | 'timeline' }>(
    record: T | { kind: 'unknown-version'; version: number },
): T {
    if (record.kind === 'unknown-version')
        throw new Error(
            'YRRP version ' + record.version + ' is not supported; this reader implements version 1.',
        );
    return record;
}
async function smallFile(path: string, limit: number) {
    const f = await open(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
    try {
        const before = await f.stat();
        if (!before.isFile() || before.size > limit)
            throw new Error('Expected a regular local file within the size limit.');
        const b = Buffer.alloc(before.size);
        for (let i = 0; i < b.length; ) {
            const n = (await f.read(b, i, b.length - i, i)).bytesRead;
            if (!n) throw new Error('Local file changed while reading.');
            i += n;
        }
        const after = await f.stat();
        if (
            before.size !== after.size ||
            before.ctimeMs !== after.ctimeMs ||
            before.mtimeMs !== after.mtimeMs
        )
            throw new Error('Local file changed while reading.');
        return b;
    } finally {
        await f.close();
    }
}
async function main(args: string[]) {
    // Only these offline recording diagnostics accept the explicit mode.
    // Never choose it based on the embedded INI, endpoint, or Port sign.
    const legacyV2 = (args[0] === 'native-setup' || args[0] === 'native-state-compare') &&
        args.at(-1) === '--legacy-v2';
    if (legacyV2) args = args.slice(0, -1);
    const readRecording = async (source: NativeRecordingSource) => {
        const setup = supported(await readNativeRecording(source, undefined, legacyV2 ? 'legacy-v2' : undefined));
        if (legacyV2 && !setup.launch)
            throw new Error('Recording does not establish the explicitly selected Legacy V2 launch settings.');
        return setup;
    };
    if (args[0] === 'native-identities' && (args.length === 2 ||
        (args.length === 3 && args[2] === '--include-house-names'))) {
        const result = supported(await native(args[1], source => readNativeIdentities(source,args.length===3)));
        console.log(JSON.stringify(result,null,2));
        return 0;
    }
    if (args[0] === 'initial-alliance-compare' && args.length === 3) {
        const load=async(path:string)=>projectCnCNetInitialAlliances(
            new TextDecoder('utf-8',{fatal:true}).decode(await smallFile(path,256*1024)));
        const a=await load(args[1]),b=await load(args[2]);
        const differences:string[]=[];
        if(JSON.stringify(a.houses)!==JSON.stringify(b.houses)) differences.push('native house roster');
        if(JSON.stringify(a.groups)!==JSON.stringify(b.groups)) differences.push('initial alliance groups');
        if(a.allowChanges!==b.allowChanges) differences.push('alliance-change permission');
        console.log(JSON.stringify({scope:'normal XNA initial alliance projection only; not full launch or gameplay parity',
            housesCompared:a.houses.length,differences},null,2));
        return differences.length?1:0;
    }
    if (args[0] === 'fixed-spawn-compare' && args.length === 5) {
        const decode = (bytes: Uint8Array) => new TextDecoder('utf-8', {fatal:true}).decode(bytes);
        const loadPlan = async (spawnPath: string, mapPath: string) =>
            projectFixedCnCNetSpawns(decode(await smallFile(spawnPath,256*1024)),
                decode(await smallFile(mapPath,64*1024*1024)));
        const a = await loadPlan(args[1],args[2]), b = await loadPlan(args[3],args[4]);
        let compared = 0, firstDifference: {multi:number} | null = null;
        for(let i=0;i<Math.max(a.houses.length,b.houses.length);i++) {
            if(JSON.stringify(a.houses[i])!==JSON.stringify(b.houses[i])) {
                firstDifference={multi:i+1}; break;
            }
            compared++;
        }
        console.log(JSON.stringify({scope:'explicit fixed-start house bindings only; not gameplay or packet parity',
            compared,firstDifference,stackedCells:a.stackedCells||b.stackedCells},null,2));
        return firstDifference ? 1 : 0;
    }
    if (args[0] === 'map-code-compare' && args.length >= 3 && args.length <= 35) {
        // All paths come directly from CLI arguments. Never follow references in the INIs.
        let remaining = 64 * 1024 * 1024;
        const load = async (path: string) => {
            const bytes = await smallFile(path, remaining);
            remaining -= bytes.length;
            return new TextDecoder('utf-8', {fatal:true}).decode(bytes);
        };
        const source = await load(args[1]), generated = await load(args[2]);
        const overlays: string[] = [];
        for (const path of args.slice(3)) overlays.push(await load(path));
        const { map, replaced, removed } = projectXnaMapCode(source, overlays);
        const result = compareXnaMapObjects(map, generated);
        console.log(JSON.stringify({scope:'ordered pre-placed map rows only; not full generated-map bytes or gameplay parity',
            replaced, removed, ...result}, null, 2));
        return result.firstDifference ? 1 : 0;
    }
    if ((args[0] === 'native-house-samples' && args.length === 2) ||
        (args[0] === 'native-house-compare' && args.length === 4)) {
        const reference = await native(args[1], async source => ({
            kind: 'house-context',
            setup: supported(await readNativeRecording(source)),
            timeline: supported(await readNativeEvents(source, undefined, 'house-samples')),
        }));
        const { setup, timeline } = reference;
        if (args[0] === 'native-house-samples') {
            console.log(JSON.stringify({
                scope: 'recorded numeric house samples only; not simulation parity',
                phase: nativeSamplePhase(setup), clean: setup.closedCleanly && timeline.clean,
                package: setup.packageLabel, map: setup.mapLabel, seed: setup.seed,
                samples: timeline.houseSamples,
            }, null, 2));
            return 0;
        }
        if (!setup.effectiveMap || !Buffer.from(setup.effectiveMap).equals(await smallFile(args[3], 32 * 1024 * 1024)))
            throw new Error('Generated map differs from recording; no comparison.');
        const candidate = JSON.parse((await smallFile(args[2], 4 * 1024 * 1024)).toString('utf8')) as HouseCandidate;
        const result = compareNativeHouseObservations(setup, timeline, candidate);
        console.log(JSON.stringify({
            scope: 'sampled mapped houses: credits and defeated only; not full state, original CRC or crossplay parity',
            ...result,
        }, null, 2));
        return result.firstDifference ? 1 : 0;
    }

    if (args[0] === 'native-mixed-ground-plan' && args.length === 4) {
        const context=await native(args[1],async source=>({
            kind:'mixed-ground-context',setup:supported(await readNativeRecording(source)),
            timeline:supported<NativeTimeline>(await readNativeEvents(source,undefined,'mixed-ground-orders')),
        }));
        const bindings=JSON.parse((await smallFile(args[2],128*1024)).toString('utf8')) as MixedGroundBindings;
        const map=await smallFile(args[3],32*1024*1024);
        const plan=bindNativeMixedGround(context.setup,context.timeline,bindings,map);
        console.log(JSON.stringify({
            scope:'local strict mixed ordinary structures and singleton ground Move projection only; no loaded world, engine bytes, native playback or timing parity',
            ...plan,
        },null,2));
        return 0;
    }

    if (args[0] === 'native-production-plan' && args.length === 4) {
        const context=await native(args[1],async source=>({
            kind:'production-context',setup:supported(await readNativeRecording(source)),
            timeline:supported<NativeTimeline>(await readNativeEvents(source,undefined,'production-orders')),
        }));
        const bindings=JSON.parse((await smallFile(args[2],128*1024)).toString('utf8')) as ProductionBindings;
        const map=await smallFile(args[3],32*1024*1024);
        const plan=bindNativeProduction(context.setup,context.timeline,bindings,map);
        console.log(JSON.stringify({
            scope:'local ordinary land structure Produce/Place projection only; no native playback, engine bytes or timing parity',
            ...plan,
        },null,2));
        return 0;
    }

    if (args[0] === 'native-stop-plan' && args.length === 4) {
        const context=await native(args[1],async source=>({
            kind:'stop-context',setup:supported(await readNativeRecording(source)),
            timeline:supported(await readNativeEvents(source,undefined,'stop-orders')),
        }));
        const bindings=JSON.parse((await smallFile(args[2],128*1024)).toString('utf8')) as StopBindings;
        const map=await smallFile(args[3],32*1024*1024);
        const plan=bindNativeStops(context.setup,context.timeline,bindings,map);
        console.log(JSON.stringify({scope:'local ordinary ground Stop projection; not playback or native timing parity',
            otherEvents:plan.otherEvents,orders:plan.orders.map(o=>({...o,engineActions:encodeBoundStopActions(o).map(a=>({
                engineAction:a.type,enginePlayer:a.player,engineBytes:Array.from(a.bytes),
            }))}))},null,2));
        return 0;
    }

    if (args[0] === 'native-attack-plan' && args.length === 4) {
        const context=await native(args[1],async source=>({
            kind:'attack-context',setup:supported(await readNativeRecording(source)),
            timeline:supported(await readNativeEvents(source,undefined,'attack-orders')),
        }));
        const bindings=JSON.parse((await smallFile(args[2],128*1024)).toString('utf8')) as AttackBindings;
        const map=await smallFile(args[3],32*1024*1024);
        const plan=bindNativeAttacks(context.setup,context.timeline,bindings,map);
        console.log(JSON.stringify({scope:'local ordinary stationary object Attack projection; not playback or native timing parity',
            otherEvents:plan.otherEvents,orders:plan.orders.map(o=>({...o,engineActions:encodeBoundAttackActions(o).map(a=>({
                engineAction:a.type,enginePlayer:a.player,engineBytes:Array.from(a.bytes),
            }))}))},null,2));
        return 0;
    }

    if (args[0] === 'native-move-plan' && args.length === 4) {
        const context=await native(args[1],async source=>({
            kind:'move-context',setup:supported(await readNativeRecording(source)),
            timeline:supported(await readNativeEvents(source,undefined,'move-orders')),
        }));
        const bindings=JSON.parse((await smallFile(args[2],128*1024)).toString('utf8')) as MoveBindings;
        const map=await smallFile(args[3],32*1024*1024);
        const plan=bindNativeMoves(context.setup,context.timeline,bindings,map);
        console.log(JSON.stringify({scope:'local ordinary ground Move projection; not playback or native timing parity',
            otherEvents:plan.otherEvents,orders:plan.orders.map(o=>({...o,engineActions:encodeBoundMoveActions(o).map(a=>({
                engineAction:a.type,enginePlayer:a.player,engineBytes:Array.from(a.bytes),
            }))}))},null,2));
        return 0;
    }

    if (args[0] === 'native-target-plan' && args.length === 4) {
        const context = await native(args[1], async (source) => {
            const setup = supported(await readNativeRecording(source));
            const timeline = supported(await readNativeEvents(source, undefined, 'target-orders'));
            return { kind: 'target-context', setup, timeline };
        });
        if (!context.setup.effectiveMap)
            throw new Error(
                'This offline gate requires the locally generated map embedded in the recording.',
            );
        const map = await smallFile(args[3], 32 * 1024 * 1024);
        if (!Buffer.from(context.setup.effectiveMap).equals(map))
            throw new Error('Generated map differs from recording; no plan emitted.');
        const bindings = JSON.parse(
            (await smallFile(args[2], 128 * 1024)).toString('utf8'),
        ) as TargetBindings;
        const plan = bindNativeTargets(context.setup, context.timeline, bindings);
        console.log(
            JSON.stringify(
                {
                    scope: 'local targeted repair/sell/simple-deploy projection only; not playback',
                    otherEvents: plan.otherEvents,
                    orders: plan.orders.map((o) => {
                        const actions = encodeBoundTargetActions(o).map((action) => ({
                            engineAction: action.type,
                            enginePlayer: action.player,
                            engineBytes: Array.from(action.bytes),
                        }));
                        // Preserve the existing single-action output for repair/sell.
                        return actions.length === 1
                            ? { ...o, ...actions[0] }
                            : { ...o, engineActions: actions };
                    }),
                },
                null,
                2,
            ),
        );
        return 0;
    }

    if ((args[0] === 'native-sync-dump' && args.length === 2) ||
        (args[0] === 'native-sync-dump-compare' && args.length === 3)) {
        // Only explicitly selected regular local file paths. No file reference
        // inside a dump is followed. Filesystem failures are redacted here.
        const load = async (path: string) => {
            let bytes: Uint8Array;
            try { bytes = await smallFile(path, NATIVE_SYNC_DUMP_MAX_BYTES); }
            catch { throw new Error('Could not read the selected bounded local native sync text dump.'); }
            return readNativeSyncDump(bytes);
        };
        const a = await load(args[1]);
        if (args.length === 2) {
            console.log(JSON.stringify(summarizeNativeSyncDump(a), null, 2));
            return 0;
        }
        const b = await load(args[2]);
        // A pair of filenames cannot furnish an independent match/phase/
        // identity witness. The CLI deliberately offers structural comparison
        // only; it never accepts self-asserted parity from arbitrary JSON.
        const result = compareNativeSyncDumps(a, b);
        console.log(JSON.stringify(result, null, 2));
        return 1;
    }
    if (args[0] === 'native-state-compare' && args.length === 3) {
        // Each record's setup and timeline come from the same checked local file
        // handle; no playback or upload, and no join/network operation.
        const load = (path:string) => native(path,async source=>({
            setup:await readRecording(source),
            timeline:supported(await readNativeEvents(source,undefined,'state-hashes')),
        }));
        const a=await load(args[1]),b=await load(args[2]);
        const result=compareNativeFrameHashes(a.setup,a.timeline,b.setup,b.timeline);
        if (legacyV2) console.log('Explicit Legacy V2 launch interpretation (offline recordings only).');
        console.log(describeNativeFrameHashComparison(result));
        return result.kind==='match'?0:1;
    }
    if (args[0] === 'native-setup' && (args.length === 2 || args.length === 3)) {
        const a = await native(args[1], readRecording);
        if (legacyV2) console.log('Explicit Legacy V2 launch interpretation (offline recordings only).');
        console.log(
            'YRRP v1: ' +
                (a.closedCleanly
                    ? 'last recorded frame ' + a.frames
                    : 'unclean close; frame count unavailable') +
                ', ' +
                a.players.length +
                ' recorded player slots, ' +
                (a.effectiveMap?.length ?? 0) +
                ' embedded map bytes, ' +
                (a.trackedFiles
                    ? a.trackedFiles.size + ' declared file fingerprints.'
                    : 'no usable declared file list.'),
        );
        if (args.length === 3) {
            const b = await native(args[2], readRecording);
            const { different, unchecked } = compareNativeSetups(a, b);
            if (different.length) console.log('Setup differs: ' + different.join(', ') + '.');
            if (unchecked.length) console.log('Not checked: ' + unchecked.join(', ') + '.');
            if (!different.length && !unchecked.length) console.log('Recorded setup agrees.');
            if (!b.closedCleanly || !a.closedCleanly)
                console.log('At least one recording reports an unclean close.');
            console.log('Commands and simulation were not compared.');
            return different.length || unchecked.length ? 1 : 0;
        }
        console.log('Setup only. Commands and simulation were not compared.');
        return 0;
    }
    if (args[0] === 'native-events' && args.length === 2) {
        const t = supported(await native(args[1], readNativeEvents));
        console.log(
            t.decodedOrders +
                ' decoded orders; ' +
                t.events +
                ' total events; ' +
                t.records +
                ' recorded frames.' +
                (t.clean ? '' : ' Header reports an unclean close.'),
        );
        for (const o of t.preview)
            console.log(
                'Frame ' +
                    o.capture +
                    ' / scheduled ' +
                    o.execute +
                    ' / house ' +
                    o.house +
                    ': ' +
                    o.name +
                    '; ' +
                    describeOrder(o.action),
            );
        if (t.selectionTriggerCount)
            console.log(t.selectionTriggerCount + ' selection-trigger inputs outside the normal event queue; not implemented in project order rehearsals.');
        if (t.droppedHouseCount) {
            console.log(t.droppedHouseCount + ' dropped-house records outside the normal event queue; not implemented in project order rehearsals.');
            for (const d of t.droppedHouses)
                console.log('Frame ' + d.capture + ' / house ' + d.house + ' / flagged frame ' + d.flaggedFrame);
            if (t.droppedHouseCount > t.droppedHouses.length)
                console.log('Showing first ' + t.droppedHouses.length + ' dropped-house records.');
        }
        if (t.decodedOrders > t.preview.length)
            console.log('Showing first ' + t.preview.length + ' decoded orders.');
        console.log(
            t.otherEvents +
                ' other events (' +
                t.extensionEvents +
                ' unknown extensions). Recorded inputs only; no simulation or crossplay verified.',
        );
        return 0;
    }
    if (args[0] === 'compare' && args.length === 3) {
        const d = compareTraces(await read(args[1]), await read(args[2]));
        console.log(describeTraceResult(d));
        return d.difference ? 1 : 0;
    }
    if (!(args.length === 0 || (args[0] === 'emit' && args.length === 2)))
        throw new Error(
            'Usage: bun scripts/qualify-cncnet-replay.ts [emit NEW_DIRECTORY | compare REFERENCE.jsonl CANDIDATE.jsonl | map-code-compare SOURCE.map GENERATED.ini [OVERLAY.ini ...] | initial-alliance-compare FIRST-spawn.ini SECOND-spawn.ini | fixed-spawn-compare FIRST-spawn.ini FIRST-spawnmap.ini SECOND-spawn.ini SECOND-spawnmap.ini | native-setup FIRST.yrpl [SECOND.yrpl] [--legacy-v2] | native-events FILE.yrrp | native-identities FILE.yrrp [--include-house-names] | native-state-compare FIRST.yrrp SECOND.yrrp [--legacy-v2] | native-sync-dump FILE.txt | native-sync-dump-compare FIRST.txt SECOND.txt | native-production-plan FILE.yrrp BINDINGS.json GENERATED.ini | native-mixed-ground-plan FILE.yrrp BINDINGS.json GENERATED.ini | native-stop-plan FILE.yrrp BINDINGS.json GENERATED.ini | native-attack-plan FILE.yrrp BINDINGS.json GENERATED.ini | native-move-plan FILE.yrrp BINDINGS.json GENERATED.ini | native-target-plan FILE.yrrp BINDINGS.json GENERATED.ini | native-house-samples FILE.yrrp | native-house-compare FILE.yrrp OBSERVATIONS.json GENERATED.ini]',
        );
    const { expectedTrace, recordFixture, playFixture } = await import('./cncnet-replay-scenario');
    const ref = expectedTrace(),
        live = recordFixture(),
        back = playFixture(live.recording);
    for (const [label, run] of [
        ['live lockstep', live.trace],
        ['recorded replay', back.trace],
    ] as const) {
        const d = compareTraces(ref, run);
        console.log(label + ': ' + describeTraceResult(d));
        if (d.difference) return 1;
    }
    const tick = live.hashes.findIndex((h, i) => h !== back.hashes[i]);
    if (tick >= 0) throw new Error('Internal same-engine state disagrees at tick ' + tick + '.');
    console.log(
        live.hashes.length +
            ' same-engine world-state checks matched, including the turn-300 replay checkpoint. No stock trace or public network used.',
    );
    if (args[0] === 'emit') {
        const dir = args[1];
        await mkdir(dir);
        for (const [n, v] of [
            ['oracle.jsonl', writeTrace(ref)],
            ['lan.jsonl', writeTrace(live.trace)],
            ['replay.jsonl', writeTrace(back.trace)],
            ['recording.ra2replay', live.recording],
        ])
            await writeFile(join(dir, n), v, { flag: 'wx' });
        console.log('Wrote four local artifacts to ' + dir);
    }
    return 0;
}
try {
    process.exitCode = await main(process.argv.slice(2));
} catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 2;
}
