import { expect, test } from 'bun:test';
import { deflateRawSync } from 'node:zlib';
import { describeOrder, readNativeEvents, ORDER_PREVIEW } from '../../network/cncnet/CnCNetNativeEvents';
import { readNativeRecording } from '../../network/cncnet/CnCNetNativeReplay';
import { writerBytes, writerTail, eventRecording } from '../../../scripts/fixtures/yr-events';
import { yrRecording } from '../../../scripts/fixtures/yr-recording';

function file(b: Uint8Array) {
    return new Blob([Uint8Array.from(b)]);
}
async function checked(bytes: Uint8Array) {
    const t = await readNativeEvents(file(bytes));
    if (t.kind !== 'timeline') throw new Error('Expected v1 timeline');
    return t;
}
test('reads upstream C++ writer bytes: scheduled frames, mod event, sparse frame jumps and semantic order fields', async () => {
    const t = await checked(eventRecording());
    expect(t).toMatchObject({
        clean: true,
        records: 3,
        firstFrame: 0,
        lastFrame: 144,
        events: 9,
        decodedOrders: 5,
        otherEvents: 4,
        extensionEvents: 1,
        stateSamples: 1,
    });
    expect(t.preview.map((o) => [o.capture, o.execute, o.house, o.name, describeOrder(o.action)])).toEqual([
        [0, 3, 1, 'Produce', 'type 7, index 42, naval'],
        [130, 129, 2, 'Deploy', 'target 4660 (kind 1)'],
        [130, 130, 2, 'Alliance', 'house 5'],
        [130, 132, 1, 'Place', 'type 7, index 42 at cell -3, 18'],
        [
            144,
            145,
            0,
            'Unit mission',
            'Move; unit 99 (kind 1), target 0 (kind 0), destination 12372 (kind 11), follow 0 (kind 0), planning 1',
        ],
    ]);
    expect(t.histogram.find((e) => e.type === 28)?.count).toBe(1);
    expect(t.histogram.find((e) => e.type === 96)).toEqual({ type: 96, name: 'Extension 0x60', count: 1 });
});
test('only requests header and compressed event range, never reads a launch/map, save/checkpoint or statistics', async () => {
    for (const [ck, st] of [
        [0, 0],
        [17, 0],
        [0, 9],
        [17, 9],
    ]) {
        const source = yrRecording('[Settings]\nName=private', Uint8Array.of(10, 20), {
            extension: 41,
            tail: Buffer.concat([writerTail, Buffer.alloc(ck + st)]),
        });
        const end = source.length - ck - st,
            start = end - writerTail.length;
        if (ck) {
            source.writeBigUInt64LE(BigInt(end), 1060);
            source.writeUInt32LE(ck, 1068);
        }
        if (st) {
            source.writeBigUInt64LE(BigInt(end + ck), 1072);
            source.writeUInt32LE(st, 1080);
        }
        const blob = file(source);
        const ranges: number[][] = [];
        const r = await readNativeEvents({
            size: source.length,
            slice(a, b) {
                ranges.push([a, b]);
                return blob.slice(a, b);
            },
        });
        expect(r.kind).toBe('timeline');
        expect(ranges).toEqual([
            [0, 12],
            [0, 1096],
            [start, end],
        ]);
    }
});
test('length-skips tagged future metadata, non-semantic events and address data; preview is bounded, counts cover whole input', async () => {
    const raw: number[] = [];
    for (let i = 0; i < ORDER_PREVIEW + 7; i++)
        raw.push(2, 2, 99, 2, 0xfe, 0xab, 0, 41, 1, 0, 99, 44, 33, 22, 0, 3, 2, 0, 7, 0, 0, 0);
    raw.push(0);
    const t = await checked(eventRecording(Uint8Array.from(raw), false));
    expect(t.clean).toBe(false);
    expect(t.decodedOrders).toBe(ORDER_PREVIEW + 7);
    expect(t.events).toBe(2 * (ORDER_PREVIEW + 7));
    expect(t.preview.length).toBe(ORDER_PREVIEW);
    expect(t.preview[ORDER_PREVIEW - 1].capture).toBe(ORDER_PREVIEW - 1);
    expect(JSON.stringify(t)).not.toContain('99.44.33.22');
});
test('supports a completed zero-frame stream without claiming a simulated result', async () => {
    const t = await checked(
        yrRecording('', undefined, { frames: 0, tail: deflateRawSync(Buffer.from([0])) }),
    );
    expect(t.records).toBe(0);
    expect(t.firstFrame).toBeUndefined();
    expect(t.lastFrame).toBeUndefined();
});
test('encoding rejects truncation, trailing decoded bytes, bad varints, oversize extension and invalid frame advance', async () => {
    for (const [data, reason] of [
        [[2, 1, 0, 9, 3, 0, 1, 2], 'Truncated'],
        [[0, 57], 'after the YRRP end'],
        [[0xff, 0xff, 0xff, 0xff, 16], '32-bit integer'],
        [[1], 'Invalid YRRP frame advance'],
        [[2, 1, 0, 96, 3, 0, 105], 'extension-event size'],
        [[2, 0, 1, 0x81, 0x80, 0x40], 'frame block size'],
        [[2, 0x81, 0x80, 1], 'event count'],
        [[2, 0, 0], 'Truncated'],
    ] as const)
        await expect(checked(eventRecording(Uint8Array.from(data)))).rejects.toThrow(reason);
    for (const cut of [1, 13, writerBytes.length - 2])
        await expect(checked(eventRecording(writerBytes.subarray(0, cut)))).rejects.toThrow('Truncated');
});
test('refuses incoherent absolute trailer extents before inflation; setup still works with malformed tail', async () => {
    for (const [off, n, off2, n2] of [
        [0n, 1, 0n, 0],
        [100n, 1, 0n, 0],
        [2n ** 60n, 2, 0n, 0],
        [1100n, 40, 1125n, 8],
    ] as const) {
        const b = eventRecording();
        b.writeBigUInt64LE(off, 1060);
        b.writeUInt32LE(n, 1068);
        b.writeBigUInt64LE(off2, 1072);
        b.writeUInt32LE(n2, 1080);
        await expect(checked(b)).rejects.toThrow(/trailer/);
        expect((await readNativeRecording(file(b))).kind).toBe('setup');
    }
    await expect(checked(yrRecording('', undefined, { tail: Buffer.from([0xff, 0xff]) }))).rejects.toThrow(
        'decompress',
    );
});
test('size and cancellation bounds act before frame read; unknown version reads only its prefix', async () => {
    const b = eventRecording();
    const prefix = Buffer.from('595252500900000012345678', 'hex');
    expect(await readNativeEvents(file(prefix))).toEqual({ kind: 'unknown-version', version: 9 });
    const seen: number[][] = [];
    await expect(
        readNativeEvents({
            size: 27 * 1024 * 1024,
            slice(a, z) {
                seen.push([a, z]);
                return file(b).slice(a, z);
            },
        }),
    ).rejects.toThrow('24 MiB');
    expect(seen).toEqual([
        [0, 12],
        [0, 1096],
    ]);
    const ac = new AbortController();
    ac.abort();
    await expect(readNativeEvents(file(b), ac.signal)).rejects.toThrow();
});

test('structured actions retain typed targets, naval factory and signed map cells independently of UI formatting', async () => {
    const t = await checked(eventRecording());
    expect(t.preview[0].action).toEqual({ kind: 'production', rtti: 7, index: 42, naval: true });
    expect(t.preview[1].action).toEqual({ kind: 'target', target: { id: 4660, rtti: 1 } });
    expect(t.preview[3].action).toEqual({
        kind: 'production',
        rtti: 7,
        index: 42,
        naval: false,
        cell: { x: -3, y: 18 },
    });
    expect(t.preview[4].action).toMatchObject({
        kind: 'mission',
        mission: 2,
        unit: { id: 99, rtti: 1 },
        destination: { id: 12372, rtti: 11 },
        planning: 1,
    });
});
test('formation (packed without gap), target pairs and special / sell cells have distinct typed layouts', async () => {
    const b = (x: number) => [x, 0, 0, 0];
    const tar = (id: number, rtti: number) => [...b(id), rtti];
    const raw = Uint8Array.from([
        2,
        4,
        0,
        5,
        2,
        0,
        ...tar(28, 1),
        29,
        ...tar(16, 5),
        ...tar(19, 11),
        ...b(7),
        ...b(50),
        42,
        3,
        0,
        ...tar(42, 11),
        ...tar(43, 11),
        18,
        1,
        0,
        ...b(3),
        0xff,
        0xff,
        9,
        0,
        23,
        1,
        0,
        99,
        0,
        0xfe,
        0xff,
        0,
    ]);
    const t = await checked(eventRecording(raw));
    expect(t.preview.map((o) => o.action)).toEqual([
        {
            kind: 'formation-mission',
            mission: 29,
            unit: { id: 28, rtti: 1 },
            target: { id: 16, rtti: 5 },
            destination: { id: 19, rtti: 11 },
            speed: 7,
            maxSpeed: 50,
        },
        { kind: 'two-targets', from: { id: 42, rtti: 11 }, to: { id: 43, rtti: 11 } },
        { kind: 'special-place', index: 3, x: -1, y: 9 },
        { kind: 'sell-cell', x: 99, y: -2 },
    ]);
});
