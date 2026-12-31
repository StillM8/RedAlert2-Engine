import { expect, test } from 'bun:test';
import {
    NATIVE_SYNC_DUMP_MAX_BYTES,
    NATIVE_SYNC_DUMP_MAX_LINE_BYTES,
    NATIVE_SYNC_DUMP_MAX_LINES,
    NATIVE_SYNC_DUMP_MAX_OBJECTS,
    NATIVE_SYNC_DUMP_MAX_CLASS_ROWS,
    readNativeSyncDump,
    summarizeNativeSyncDump,
} from '../../network/cncnet/CnCNetNativeSyncDump';
import { compareNativeSyncDumps } from '../../network/cncnet/CnCNetNativeSyncDumpCompare';
import { authoredSyncDump } from './fixtures/native-sync-dump';

const enc = (value: string) => new TextEncoder().encode(value);

test('reads complete native-shaped synthetic structural fields without invented associations or IDs', async () => {
    const d=await readNativeSyncDump(enc(authoredSyncDump({ newline:'\r\n', random:19 })));
    expect(d.header.frames).toBe(710);
    expect(d.header.frame).toBe(31);
    expect(d.header.version).toBe('fixture-release');
    expect(d.header.gameSpeed?.value).toBe(4);
    expect(d.header.declaredSeed?.value).toBe(17);
    expect(d.header.randomScalar?.value).toBe(19);
    expect(d.header.scalarCrc).toBe(0x01234567);
    expect(d.crcRing.length).toBe(256);
    expect(d.crcRing[255].index).toBe(255);
    expect(d.crcRing[255].crc).toBe(255*37+9);
    expect(d.classTables.map(t=>[t.section,t.rows.length])).toEqual([
        ['house type crcs',2],['unit crcs',2],
    ]);
    expect(d.owners.length).toBe(1);
    expect(d.owners[0].reportedSlot).toBe(3);
    expect(d.descriptors.map(r=>[r.occurrence,r.reportedOrdinal,r.category])).toEqual([
        [0,7,'unit'],[1,7,'building'],
    ]);
    expect(d.unsupportedObjectRows).toBe(1);
    expect(d.secondaryStates[0].coord).toEqual([-2,7]);
    expect(d.secondaryStates[0].facing).toBe(10);
    expect(d.secondaryStates[0].mission).toBe(8);
    expect(d.secondaryStates[0].speed).toBe(12);
    expect(d.secondaryStates[0].unsupportedFieldCount).toBe(1);
    expect(d.secondaryStates[1].speed).toBeUndefined();
    expect('descriptorId' in d.secondaryStates[0]).toBe(false);
    expect('health' in d.descriptors[0]).toBe(false);
    expect('credits' in d.owners[0]).toBe(false);
    expect('rngTable' in d.header).toBe(false);
    expect(d.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(Object.isFrozen(d)).toBe(true);
    expect(Object.isFrozen(d.secondaryStates[0].coord)).toBe(true);
});

test('redacted structural summary exposes counts and unavailable fields only', async () => {
    const d=await readNativeSyncDump(enc(authoredSyncDump()));
    const summary=summarizeNativeSyncDump(d),text=JSON.stringify(summary);
    expect(summary.indexedCrcValues).toBe(256);
    expect(summary.descriptorOccurrences).toBe(2);
    expect(summary.secondaryOccurrences).toBe(2);
    expect(summary.speedOccurrences).toBe(1);
    expect(summary.unavailable).toContain('stable-object-identity');
    expect(summary.unavailable).toContain('house-economy');
    expect(summary.unavailable).toContain('health');
    for(const token of ['synthetic-private-house','private-label','fixture-release',
        'authored-build','SYNTH-A',d.sourceSha256,'01234567','reportedOrdinal'])
        expect(text).not.toContain(token);
});

test('separate random scalar is not interpreted as an initial seed', async () => {
    const d=await readNativeSyncDump(enc(authoredSyncDump({ omitSeed:true,random:123 })));
    expect(d.header.declaredSeed).toBeUndefined();
    expect(d.header.randomScalar?.value).toBe(123);
    expect(summarizeNativeSyncDump(d).declarations.declaredSeed).toBe(false);
});

test('unknown class section closes previous table rather than importing its numeric rows', async () => {
    const d=await readNativeSyncDump(enc(authoredSyncDump()));
    expect(d.classTables[0].rows.map(r=>r.index)).toEqual([0,2]);
    expect(d.classTables[1].rows.map(r=>r.index)).toEqual([4,9]);
    expect(d.unsupportedSectionCount).toBe(1);
});

test('strictly rejects incomplete, duplicate, malformed and out-of-range diagnostic ring indices', async () => {
    const original=authoredSyncDump();
    for (const bad of [
        original.replace(/^CRC\[255\].*\n/m,''),
        original.replace('CRC[255]','CRC[2]'),
        original.replace('CRC[255]','CRC[256]'),
        original.replace(/^CRC\[255\].*$/m,'CRC[255] = not-a-word'),
        original.replace(/^CRC\[255\].*$/m,'CRC[255] = 100000000'),
    ]) await expect(readNativeSyncDump(enc(bad))).rejects.toThrow();
});

test('rejects malformed or missing declared header, separately requires Frame and Frames', async () => {
    for (const bad of [
        authoredSyncDump().replace(/^Version .*\n/m,''),
        authoredSyncDump().replace(/^Frame: .*\n/m,''),
        authoredSyncDump().replace(/^Frames: .*\n/m,''),
        authoredSyncDump().replace('Frame: 31','Frame: nope'),
        authoredSyncDump().replace('Internal Version 19','Internal Version 4294967296'),
        authoredSyncDump({extra:['Frame: 32']}),
    ]) await expect(readNativeSyncDump(enc(bad))).rejects.toThrow();
});

test('class table duplicate/invalid rows and absent columns fail closed', async () => {
    const original=authoredSyncDump();
    for(const bad of [
        original.replace('2 000000cd','0 000000cd'),
        original.replace('2 000000cd','2 broken'),
        original.replace('2 000000cd','4294967296 000000cd'),
        original.replace('***** House Type CRCs *****\nIndex CRC','***** House Type CRCs *****'),
        original.replace('***** Unit CRCs *****','***** House Type CRCs *****'),
    ]) await expect(readNativeSyncDump(enc(bad))).rejects.toThrow();
});

test('typed state refuses missing, malformed, duplicate or overflowed mandatory fields', async () => {
    for(const row of [
        'Coord: 1,2 Mission: 3 Type: 4 (SYNTH-A)',
        'Coord: 1,2 Facing: 3 Facing: 4 Mission: 5 Type: 4 (SYNTH-A)',
        'Coord: 1,2147483648 Facing: 3 Mission: 4 Type: 4 (SYNTH-A)',
        'Coord: 1,2 Facing: 3 Mission: 4 Type: nope',
        'Coord: 1,2 Facing: 3 Mission: 4 Type: 4 (SYNTH-A) Speed: 3 Speed: 4',
    ]) await expect(readNativeSyncDump(enc(authoredSyncDump({objects:[row]})))).rejects.toThrow();
});

test('bounds bytes, byte-per-line, lines, control characters and invalid UTF8 before interpretation', async () => {
    await expect(readNativeSyncDump(new Uint8Array(NATIVE_SYNC_DUMP_MAX_BYTES+1))).rejects.toThrow();
    await expect(readNativeSyncDump(enc('x'.repeat(NATIVE_SYNC_DUMP_MAX_LINE_BYTES+1)))).rejects.toThrow();
    await expect(readNativeSyncDump(enc('\n'.repeat(NATIVE_SYNC_DUMP_MAX_LINES)))).rejects.toThrow();
    await expect(readNativeSyncDump(Uint8Array.of(0xff,0xfe))).rejects.toThrow();
    await expect(readNativeSyncDump(enc('a\x00b'))).rejects.toThrow();
    await expect(readNativeSyncDump(enc('a\rb'))).rejects.toThrow();
});

test('comparison cannot treat fabricated parser structures as content-bound snapshots', async () => {
    const d=await readNativeSyncDump(enc(authoredSyncDump()));
    expect(()=>compareNativeSyncDumps({...d},d)).toThrow(/reader results/);
});

test('counts unsupported rows toward bounded object/secondary/class capacities', async () => {
    const objects=Array.from({length:NATIVE_SYNC_DUMP_MAX_OBJECTS+1},(_,i)=>"Object "+i+": synthetic unsupported");
    await expect(readNativeSyncDump(enc(authoredSyncDump({objects})))).rejects.toThrow(/object descriptor limit/);
    const secondary=Array.from({length:NATIVE_SYNC_DUMP_MAX_OBJECTS+1},()=>"Coord: 1,2 Facing: 3 Mission: 4 Type: 4 (SYNTH)");
    await expect(readNativeSyncDump(enc(authoredSyncDump({objects:secondary})))).rejects.toThrow(/secondary state row limit/);
    const classRows=Array.from({length:NATIVE_SYNC_DUMP_MAX_CLASS_ROWS+1},(_,i)=>i+" 1");
    const source=authoredSyncDump().replace('0 000000ab\n2 000000cd',classRows.join('\n'));
    await expect(readNativeSyncDump(enc(source))).rejects.toThrow(/class CRC row limit/);
});
