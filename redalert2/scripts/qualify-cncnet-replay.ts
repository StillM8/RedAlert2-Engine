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
async function main(args: string[]) {
    if (args[0] === 'compare' && args.length === 3) {
        const d = compareTraces(await read(args[1]), await read(args[2]));
        console.log(describeTraceResult(d));
        return d.difference ? 1 : 0;
    }
    if (!(args.length === 0 || (args[0] === 'emit' && args.length === 2)))
        throw new Error(
            'Usage: bun scripts/qualify-cncnet-replay.ts [emit NEW_DIRECTORY | compare REFERENCE.jsonl CANDIDATE.jsonl]',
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
