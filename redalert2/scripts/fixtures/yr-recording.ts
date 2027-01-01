/** Authored XNA/YRRP v1 file assembled field-by-field, using the standard library compressor.
 * Not captured from an original game and NOT an event-stream encoder. No proprietary bytes.
 */
import { deflateRawSync } from 'node:zlib';
const u32 = (n: number) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(n);
    return b;
};
const u64 = (n: bigint) => {
    const b = Buffer.alloc(8);
    b.writeBigUInt64LE(n);
    return b;
};
export function yrRecording(
    ini = '',
    map: Uint8Array = new Uint8Array(),
    opts: {
        clean?: boolean;
        frames?: number;
        speed?: number;
        epoch?: bigint;
        extension?: number;
        tail?: Uint8Array;
    } = {},
) {
    const raw = Buffer.from(ini, 'utf8'),
        ci = raw.length ? deflateRawSync(raw) : Buffer.alloc(0),
        cm = map.length ? deflateRawSync(map) : Buffer.alloc(0);
    const extra = opts.extension ?? 0;
    // These are authored metadata fixtures, not captured engine state. Match
    // the intended multiplayer sample phase for a generated-map fixture.
    const start = Buffer.alloc(1020);
    start.writeUInt32LE(map.length && !/IsSinglePlayer\s*=\s*(?:yes|true|1)/i.test(ini) ? 4 : 0);
    return Buffer.concat([
        Buffer.from('YRRP'),
        u32(1),
        u32(1096 + extra),
        start,
        u32(ci.length),
        u32(cm.length),
        u32(opts.speed ?? 3),
        u64(opts.epoch ?? 1735689600n),
        u32(opts.frames ?? 304),
        u32(opts.clean === false ? 0 : 1),
        Buffer.alloc(24),
        u32(raw.length),
        u32(map.length),
        Buffer.alloc(4),
        Buffer.alloc(extra, 0xab),
        ci,
        cm,
        opts.tail ?? Buffer.from([11, 22, 33, 44]),
    ]);
}
export const generatedMap = Buffer.from(
    '[Map]\r\nTheater=TEMPERATE\r\n[FixtureRule]\r\nCost=880\r\n',
    'utf8',
);
export function withRecordedPackage(ini: string, guest = false) {
    const files = guest
        ? '0=RULES=Fixture.INI|' + 'B'.repeat(40) + '\n1=Data/teams.ini|' + 'a'.repeat(40)
        : '0=Data\\teams.ini|' + 'A'.repeat(40) + '\n1=rules=fixture.ini|' + 'b'.repeat(40);
    return (
        ini.replace(
            '[Settings]',
            '[Settings]\nGamePackageVersion=YR Synthetic 1.2\nEnableReplayRecording=true',
        ) +
        '\n[ReplayFileHashes]\n' +
        files +
        '\n'
    );
}


/** Authored extension to the existing literal pinned-writer fixture's
 * frame-zero camera/selection prefix. Native FrameWriter::Reset uses
 * LastRecordedGameSpeed=-1; a capture at frame0 with speed5 emits tag4.
 * This literal TLV is independent of the project decoder. No stock data. */
export function withAuthoredFrameZeroSpeed(raw: Uint8Array, speed = 5) {
    const initial = Uint8Array.of(3, 0x34, 0x12, 0, 1, 2, 0, 0, 2, 1, 0, 0);
    if (!initial.every((value, i) => raw[i] === value))
        throw new Error("Expected authored writer's frame-zero camera and selection bytes.");
    const at = initial.length - 1; // just before the block-list end
    return Uint8Array.of(...raw.subarray(0, at), 4, 1, speed, 10, 1, 0, ...raw.subarray(at));
}
