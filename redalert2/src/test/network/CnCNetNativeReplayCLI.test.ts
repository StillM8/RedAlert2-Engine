import { expect, test } from 'bun:test';
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { eventRecording } from '../../../scripts/fixtures/yr-events';
import { generatedMap, yrRecording, withRecordedPackage } from '../../../scripts/fixtures/yr-recording';

test('actual CLI reads independent offsets, reports setup only, and returns distinct status codes', async () => {
    const temp = await mkdtemp(join(tmpdir(), 'yr-recording-'));
    const cli = fileURLToPath(new URL('../../../scripts/qualify-cncnet-replay.ts', import.meta.url));
    const ini = (name: string) =>
        readFile(new URL('fixtures/cncnet-' + name + '.ini', import.meta.url), 'utf8');
    const run = async (...names: string[]) => {
        const p = Bun.spawn([process.execPath, cli, 'native-setup', ...names.map((n) => join(temp, n))], {
            stdout: 'pipe',
            stderr: 'pipe',
        });
        return Promise.all([p.exited, new Response(p.stdout).text(), new Response(p.stderr).text()]);
    };
    try {
        const host = withRecordedPackage(await ini('host')),
            guest = withRecordedPackage(await ini('guest'), true);
        await writeFile(join(temp, 'one.yrpl'), yrRecording(host, generatedMap, { extension: 7 }));
        await writeFile(join(temp, 'two.yrpl'), yrRecording(guest, generatedMap));
        await writeFile(join(temp, 'changed.yrpl'), yrRecording(guest, Buffer.from('changed generated map')));
        await writeFile(join(temp, 'invalid.yrpl'), Buffer.alloc(12));
        const good = await run('one.yrpl', 'two.yrpl');
        expect(good[0]).toBe(0);
        expect(good[1]).toContain('Recorded setup agrees.');
        expect(good[1]).toContain('Commands and simulation were not compared.');
        expect(good[1]).not.toContain('Indigo');
        const mismatch = await run('one.yrpl', 'changed.yrpl');
        expect(mismatch[0]).toBe(1);
        expect(mismatch[1]).toContain('Setup differs: generated map bytes.');
        const invalid = await run('invalid.yrpl');
        expect(invalid[0]).toBe(2);
        expect(invalid[2]).toContain('Not a native CnCNet YRRP');
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
});

test('event CLI decodes native writer-produced orders without a public connection, rejects malformed input', async () => {
    const temp = await mkdtemp(join(tmpdir(), 'yr-events-'));
    try {
        const path = join(temp, 'private.yrrp');
        const cli = fileURLToPath(new URL('../../../scripts/qualify-cncnet-replay.ts', import.meta.url));
        async function run(data: Uint8Array) {
            await writeFile(path, data);
            const p = Bun.spawn([process.execPath, cli, 'native-events', path], {
                stdout: 'pipe',
                stderr: 'pipe',
            });
            return Promise.all([p.exited, new Response(p.stdout).text(), new Response(p.stderr).text()]);
        }
        const ok = await run(eventRecording());
        expect(ok[0]).toBe(0);
        expect(ok[1]).toContain('5 decoded orders; 9 total events; 3 recorded frames.');
        expect(ok[1]).toContain('Frame 130 / scheduled 129 / house 2: Deploy; target 4660');
        expect(ok[1]).toContain('no simulation or crossplay verified');
        expect((await run(yrRecording()))[0]).toBe(2);
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
});
