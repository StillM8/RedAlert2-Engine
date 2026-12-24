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
import { describeOrder, readNativeEvents } from '../src/network/cncnet/CnCNetNativeEvents';
import {
    readNativeRecording,
    compareNativeSetups,
    type NativeRecordingSource,
} from '../src/network/cncnet/CnCNetNativeReplay';
import { expectedTrace, recordFixture, playFixture } from './cncnet-replay-scenario';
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

    if (args[0] === 'native-setup' && (args.length === 2 || args.length === 3)) {
        const a = supported(await native(args[1], readNativeRecording));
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
            const b = supported(await native(args[2], readNativeRecording));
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
            'Usage: bun scripts/qualify-cncnet-replay.ts [emit NEW_DIRECTORY | compare REFERENCE.jsonl CANDIDATE.jsonl | native-setup FIRST.yrpl [SECOND.yrpl] | native-events FILE.yrrp | native-target-plan FILE.yrrp BINDINGS.json GENERATED.ini | native-house-samples FILE.yrrp | native-house-compare FILE.yrrp OBSERVATIONS.json GENERATED.ini]',
        );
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
