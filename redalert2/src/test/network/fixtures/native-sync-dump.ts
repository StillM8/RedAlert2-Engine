/**
 * Independently authored diagnostic text shapes, artificial values only.
 * The arithmetic below makes arbitrary fixture words, not native CRCs;
 * these strings are not a native capture or reconstructed owner record.
 */
export function authoredSyncDump(o: {
    version?: string;
    build?: string;
    internal?: number;
    frames?: number;
    frame?: number;
    seed?: number;
    random?: number;
    omitSeed?: boolean;
    ringDelta?: number;
    objects?: string[];
    extra?: string[];
    newline?: string;
} = {}) {
    return [
        'Fixture sync diagnostic',
        'Version ' + (o.version ?? 'fixture-release'),
        'Internal Version ' + (o.internal ?? 19),
        'Fixture Build: ' + (o.build ?? 'authored-build'),
        'Frames: ' + (o.frames ?? 710),
        'Game Speed Setting: 4',
        ...Array.from({ length: 256 }, (_, index) =>
            'CRC[' + index + '] = ' + ((index * 37 + 9 + (o.ringDelta ?? 0)) >>> 0).toString(16).padStart(8, '0')),
        'Frame: ' + (o.frame ?? 31),
        ...(!o.omitSeed ? ['Random Seed: ' + (o.seed ?? 17)] : []),
        ...(o.random === undefined ? [] : ['Random Number: ' + o.random]),
        'CRC: 0x01234567',
        '***** House Type CRCs *****',
        'Index CRC',
        '0 000000ab',
        '2 000000cd',
        '***** Future Unsupported CRC Group *****',
        'Index CRC',
        '0 abcdef12',
        '***** Unit CRCs *****',
        'Index CRC',
        '4 12345678',
        '9 22222222',
        ...(o.objects ?? [
            'Object 7: fixture Unit (Type: 4 (SYNTH-A)) Owner: synthetic-private-house (3)',
            'Coord: -2,7 Facing: 10 UnknownField: 123 Mission: 8 Type: 4 (SYNTH-A) Speed: 12',
            // A repeated printed ordinal is a separate descriptor occurrence.
            'Object 7: fixture Building (Type: 6 (SYNTH-B)) Owner: synthetic-private-house (3)',
            'Coord: 19,20 Facing: 3 Mission: 0 Type: 6 (SYNTH-B)',
            'Object 8: fixture UnknownKind (Type: 8 (SYNTH-C)) Owner: private-label',
        ]),
        ...(o.extra ?? []),
    ].join(o.newline ?? '\n') + (o.newline ?? '\n');
}
