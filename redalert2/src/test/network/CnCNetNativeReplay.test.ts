import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
    readNativeRecording,
    checkNativeEffectiveMap,
    compareNativeSetups,
    type NativeSetup,
} from '@/network/cncnet/CnCNetNativeReplay';
import { yrRecording, generatedMap, withRecordedPackage } from '../../../scripts/fixtures/yr-recording';
const ini = (name: string) => readFileSync(new URL('fixtures/' + name, import.meta.url), 'utf8');
const h = withRecordedPackage(ini('cncnet-host.ini')),
    g = withRecordedPackage(ini('cncnet-guest.ini'), true);
const blob = (b: Uint8Array) => new Blob([b]);
async function setup(bytes: Uint8Array) {
    const s = await readNativeRecording(blob(bytes));
    expect(s.kind).toBe('setup');
    return s as NativeSetup;
}
const container = () => yrRecording(h, generatedMap, { extension: 19 });
describe('official XNA YRRP v1 native setup', () => {
    test('extended header, exact deflated setup, Unix epoch, recorder first and scoped metadata', async () => {
        const b = container(),
            s = await setup(b);
        expect(s).toMatchObject({
            kind: 'setup',
            version: 1,
            closedCleanly: true,
            frames: 304,
            fps: 20,
            recordedAt: '2025-01-01T00:00:00.000Z',
            trailingBytes: 4,
            packageLabel: 'YR Synthetic 1.2',
            mapLabel: 'West Relay Fixture',
            seed: 104,
            mode: 'Battle',
            scenarioKind: 'other',
        });
        expect(s.players).toEqual([
            { slot: 0, name: 'Indigo', side: 1, spectator: false },
            { slot: 1, name: 'Gold', side: 3, spectator: false },
        ]);
        expect(s.launch?.seed).toBe(104);
        expect(s.trackedFiles?.get('data/teams.ini')).toBe('a'.repeat(40));
        expect(s.effectiveMap).toEqual(new Uint8Array(generatedMap));
    });
    test('two perspectives can agree on complete comparable setup without comparing any commands', async () => {
        const a = await setup(container()),
            b = await setup(
                yrRecording(g, generatedMap, {
                    clean: false,
                    frames: 555,
                    tail: Buffer.from('a different opaque tail'),
                }),
            );
        expect(b.frames).toBeUndefined();
        expect(compareNativeSetups(a, b)).toEqual({ different: [], unchecked: [] });
        expect(compareNativeSetups(a, a)).toEqual({ different: [], unchecked: [] });
        const badHost = await setup(yrRecording(h.replace('Host=True', 'Host=False'), generatedMap));
        expect(compareNativeSetups(a, badHost).different).toContain('recorder host role');
    });
    test('same original map and INI but changed generated map (same length) is a mismatch', async () => {
        const a = await setup(container()),
            changed = Buffer.from(generatedMap);
        changed[changed.length - 3] ^= 1;
        const b = await setup(yrRecording(g, changed));
        expect(a.launch?.mapSha1).toBe(b.launch?.mapSha1);
        expect(compareNativeSetups(a, b)).toEqual({ different: ['generated map bytes'], unchecked: [] });
        expect(await checkNativeEffectiveMap(a, blob(generatedMap))).toBe(true);
        expect(await checkNativeEffectiveMap(a, blob(changed))).toBe(false);
        expect(
            await checkNativeEffectiveMap(a, {
                size: generatedMap.length + 1,
                arrayBuffer: () => {
                    throw Error('unexpected read');
                },
            } as unknown as Blob),
        ).toBe(false);
    });
    test('mod build, seed, custom rules and changed, new and missing manifest entries are not lost', async () => {
        const a = await setup(container()),
            b = await setup(
                yrRecording(
                    g
                        .replace('Synthetic 1.2', 'Synthetic 1.3')
                        .replace('Seed=104', 'Seed=105')
                        .replace('CustomModSetting=No', 'CustomModSetting=Yes')
                        .replace('Data/teams.ini', 'Data/other.ini')
                        .replace('B'.repeat(40), 'd'.repeat(40)),
                    generatedMap,
                ),
            );
        expect(compareNativeSetups(a, b).different).toEqual(
            expect.arrayContaining([
                'game package/version',
                'seed',
                'launch option: custommodsetting',
                'recorded file list (3 differing)',
            ]),
        );
    });
    test('missing/ambiguous tracked entries or placeholders are explicitly unchecked', async () => {
        const a = await setup(container());
        for (const key of ['Unknown', 'YR Unknown']) {
            const b = await setup(
                yrRecording(
                    g.replace('YR Synthetic 1.2', key).replace('Data/teams.ini', 'rules=fixture.ini'),
                    generatedMap,
                ),
            );
            expect(compareNativeSetups(a, b).unchecked).toEqual([
                'game package/version',
                'recorded file list',
            ]);
        }
        const noManifest = await setup(
            yrRecording(h.slice(0, h.indexOf('[ReplayFileHashes]')), generatedMap),
        );
        expect(compareNativeSetups(noManifest, a).unchecked).toContain('recorded file list');
    });
    test('campaign recording without an embedded map or networking, and no false completeness on unfinished replay', async () => {
        const s = await setup(
            yrRecording('[Settings]\nIsSinglePlayer=Yes\nSide=3\nUIMapName=Training', undefined, {
                clean: false,
                speed: 45,
                epoch: 18446744073709551615n,
            }),
        );
        expect(s.players).toEqual([{ slot: 0, name: 'Player', side: 3, spectator: false }]);
        expect(s).toMatchObject({ scenarioKind: 'campaign', fps: 10, closedCleanly: false });
        expect(s.recordedAt).toBeUndefined();
        expect(s.frames).toBeUndefined();
        expect(s.launch).toBeUndefined();
        expect((await setup(yrRecording())).players).toEqual([]);
        expect(compareNativeSetups(s, s).unchecked).toContain('generated map bytes');
        await expect(checkNativeEffectiveMap(s, blob(generatedMap))).rejects.toThrow('no embedded');
    });
    test('future versions touch only the stable prefix; unknown magic and incomplete prefixes fail', async () => {
        const future = Buffer.from('5952525006000000ffffffff', 'hex');
        expect(await readNativeRecording(blob(future))).toEqual({ kind: 'unknown-version', version: 6 });
        await expect(readNativeRecording(blob(Buffer.alloc(12)))).rejects.toThrow('Not a native');
        await expect(readNativeRecording(blob(future.subarray(0, 11)))).rejects.toThrow('missing');
    });
    test('known header and both blob lengths are checked before any inflate', async () => {
        for (const [at, value, msg] of [
            [8, 1095, 'header length'],
            [8, 65537, 'header length'],
            [1032, 33 * 1024 * 1024, 'oversized'],
            [1036, 0, 'embedded'],
            [1084, 256 * 1024 + 1, 'oversized'],
            [1088, 33 * 1024 * 1024, 'oversized'],
            [1032, 9000, 'ends before'],
        ] as const) {
            const b = container();
            b.writeUInt32LE(value, at);
            await expect(readNativeRecording(blob(b))).rejects.toThrow(msg);
        }
    });
    test('short, invalid and over-long decoded sections are never accepted', async () => {
        for (const at of [1084, 1088])
            for (const delta of [-1, 1]) {
                const b = container();
                b.writeUInt32LE(b.readUInt32LE(at) + delta, at);
                await expect(readNativeRecording(blob(b))).rejects.toThrow('DEFLATE');
            }
        const corrupt = container();
        corrupt[corrupt.readUInt32LE(8)] = 0xff;
        await expect(readNativeRecording(blob(corrupt))).rejects.toThrow('DEFLATE');
    });
    test('reader does not ingest event tail, even on a very large recording', async () => {
        const bytes = container(),
            cut = bytes.length - 4,
            slices: number[][] = [];
        const file = {
            size: 5 * 1024 ** 3,
            slice(start: number, end: number) {
                slices.push([start, end]);
                if (end > cut) throw Error('tail read');
                return blob(bytes.subarray(start, end));
            },
        } as Blob;
        const s = await readNativeRecording(file);
        expect(s.kind === 'setup' && s.trailingBytes).toBe(file.size - cut);
        expect(slices.length).toBe(4);
    });
    test('aborted replacement does not read file', async () => {
        const c = new AbortController();
        c.abort();
        await expect(
            readNativeRecording(
                {
                    get size() {
                        throw Error('unexpected read');
                    },
                } as Blob,
                c.signal,
            ),
        ).rejects.toThrow('replaced');
    });
});
