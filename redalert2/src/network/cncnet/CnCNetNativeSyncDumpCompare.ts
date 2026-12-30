/**
 * Structural diagnostic comparison. A native dump cannot establish its own
 * match, content, capture phase, stable identities or authenticity. Explicit
 * independent capture bindings are mandatory before comparing selected state
 * fields. Even agreement is not a simulation parity result.
 */
import {
    isReadNativeSyncDump, NATIVE_SYNC_DUMP_MAX_OBJECTS,
    type NativeSyncDump, type NativeSyncObjectDescriptor, type NativeSyncSecondaryState,
} from './CnCNetNativeSyncDump';

export type NativeSyncCapturePhase =
    | 'multiplayer-post-logic-pre-orders'
    | 'single-player-post-orders';

export interface NativeSyncCaptureBinding {
    /** Exact local dump bytes, verified against the reader's SHA-256. */
    dumpSha256: string;
    /** Independently established match/setup/content/roster identities. */
    matchSha256: string;
    effectiveSetupSha256: string;
    effectiveMapSha256: string;
    rosterSha256: string;
    nativeBinarySha256: string;
    /** Independent capture-observation evidence, not a label from the dump. */
    captureEvidenceSha256: string;
    version: string;
    internalVersion: number;
    build: string;
    seed: number;
    frame: number;
    framesHeader: number;
    phase: NativeSyncCapturePhase;
}

export interface NativeSyncOwnerBinding {
    /** Opaque independently identified house key; never a parser local ID. */
    identity: string;
    leftOwnerOccurrence: number;
    rightOwnerOccurrence: number;
}

export interface NativeSyncObjectBinding {
    /** Independently identified object. No automatic ordinal/address matching. */
    identity: string;
    leftDescriptorOccurrence: number;
    rightDescriptorOccurrence: number;
    /** Both optional state occurrences must be independently linked. */
    leftSecondaryOccurrence?: number;
    rightSecondaryOccurrence?: number;
}

export interface NativeSyncComparisonBinding {
    format: 'native-sync-dump-independent-binding-1';
    left: NativeSyncCaptureBinding;
    right: NativeSyncCaptureBinding;
    owners: NativeSyncOwnerBinding[];
    objects: NativeSyncObjectBinding[];
}

type Blocker =
    | 'independent-capture-binding-required'
    | 'invalid-capture-binding'
    | 'dump-content-binding-mismatch'
    | 'match-map-setup-roster-or-binary-mismatch'
    | 'version-declaration-mismatch'
    | 'seed-mismatch'
    | 'frame-declaration-mismatch'
    | 'phase-mismatch'
    | 'speed-declaration-mismatch'
    | 'independent-identity-mapping-missing-or-invalid';

type ComparableField =
    | 'category' | 'type-index' | 'type-label' | 'owner'
    | 'coord' | 'facing' | 'mission' | 'secondary-type-index'
    | 'secondary-type-label' | 'speed';

interface StructuralComparison {
    /** Compare stored indices, never native simulation frame numbers. */
    indexedDiagnosticCrcs: { compared: number; different: number };
    classSectionOrderMatches: boolean;
    declaredVersionMatches: boolean;
    declaredFramesMatch: boolean;
    declaredFrameMatches: boolean;
    descriptorOccurrences: readonly [number, number];
    secondaryOccurrences: readonly [number, number];
}

export interface NativeSyncDumpComparison {
    kind: 'incomparable' | 'structural-only' | 'same-phase-difference';
    reason?: Blocker;
    structural: StructuralComparison;
    /** Only selected, externally mapped occurrences. Not full snapshot coverage. */
    mappedDescriptorsCompared: number;
    mappedSecondaryCompared: number;
    mappedSpeedsCompared: number;
    /** Index in supplied binding list, not an object identifier or a raw value. */
    firstDifference?: { bindingIndex: number; field: ComparableField };
    scope: 'static native diagnostic observations; not native replay or simulation parity';
}

const SCOPE = 'static native diagnostic observations; not native replay or simulation parity' as const;
const hash = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const opaque = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 192 &&
    v.trim() === v && !/[\x00-\x1f\x7f]/.test(v);
const int = (v: unknown, lo: number, hi: number): v is number =>
    typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi;
const plain = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === 'object' && !Array.isArray(v);

function validCapture(v: unknown): v is NativeSyncCaptureBinding {
    if (!plain(v)) return false;
    return ['dumpSha256', 'matchSha256', 'effectiveSetupSha256', 'effectiveMapSha256',
        'rosterSha256', 'nativeBinarySha256', 'captureEvidenceSha256'].every(k => hash(v[k])) &&
        opaque(v.version) && opaque(v.build) && int(v.internalVersion, 0, 0xffffffff) &&
        int(v.seed, -0x80000000, 0xffffffff) && int(v.frame, 0, 0xffffffff) &&
        int(v.framesHeader, 0, 0xffffffff) &&
        (v.phase === 'multiplayer-post-logic-pre-orders' || v.phase === 'single-player-post-orders');
}
function versionMatches(d: NativeSyncDump, c: NativeSyncCaptureBinding) {
    return d.header.version === c.version && d.header.internalVersion === c.internalVersion &&
        d.header.build === c.build;
}
function matchesSeed(d: NativeSyncDump, c: NativeSyncCaptureBinding) {
    // A separately verified setup provides the seed. An explicitly declared
    // seed must agree. A random scalar is NEVER promoted to initial seed.
    return d.header.declaredSeed === undefined || d.header.declaredSeed.value === c.seed;
}
function frameMatches(d: NativeSyncDump, c: NativeSyncCaptureBinding) {
    return d.header.frame === c.frame && d.header.frames === c.framesHeader;
}

function structures(left: NativeSyncDump, right: NativeSyncDump): StructuralComparison {
    const rightCrc = new Map(right.crcRing.map(r => [r.index, r.crc]));
    let compared = 0, different = 0;
    for (const row of left.crcRing) {
        if (!rightCrc.has(row.index)) continue;
        compared++;
        if (row.crc !== rightCrc.get(row.index)) different++;
    }
    return {
        indexedDiagnosticCrcs: { compared, different },
        classSectionOrderMatches: left.classTables.length === right.classTables.length &&
            left.classTables.every((t, i) => t.section === right.classTables[i].section),
        declaredVersionMatches: left.header.version === right.header.version &&
            left.header.internalVersion === right.header.internalVersion && left.header.build === right.header.build,
        declaredFramesMatch: left.header.frames === right.header.frames,
        declaredFrameMatches: left.header.frame === right.header.frame,
        descriptorOccurrences: [left.descriptors.length, right.descriptors.length],
        secondaryOccurrences: [left.secondaryStates.length, right.secondaryStates.length],
    };
}

type MappedPair = {
    left: NativeSyncObjectDescriptor;
    right: NativeSyncObjectDescriptor;
    sameOwner: boolean;
    leftSecondary?: NativeSyncSecondaryState;
    rightSecondary?: NativeSyncSecondaryState;
};

function mappedPairs(left: NativeSyncDump, right: NativeSyncDump, witness: NativeSyncComparisonBinding): MappedPair[] | undefined {
    if (!Array.isArray(witness.owners) || witness.owners.length < 1 || witness.owners.length > 128 ||
        !Array.isArray(witness.objects) || witness.objects.length < 1 || witness.objects.length > NATIVE_SYNC_DUMP_MAX_OBJECTS)
        return undefined;
    const leftOwners = new Map<number, string>(), rightOwners = new Map<number, string>();
    const ownerIdentities = new Set<string>();
    for (const b of witness.owners) {
        if (!plain(b) || !opaque(b.identity) || ownerIdentities.has(b.identity) ||
            !int(b.leftOwnerOccurrence, 0, left.owners.length - 1) ||
            !int(b.rightOwnerOccurrence, 0, right.owners.length - 1) ||
            leftOwners.has(b.leftOwnerOccurrence) || rightOwners.has(b.rightOwnerOccurrence))
            return undefined;
        ownerIdentities.add(b.identity);
        leftOwners.set(b.leftOwnerOccurrence, b.identity);
        rightOwners.set(b.rightOwnerOccurrence, b.identity);
    }
    const identities = new Set<string>(), ld = new Set<number>(), rd = new Set<number>();
    const ls = new Set<number>(), rs = new Set<number>();
    const mapped: MappedPair[] = [];
    for (const b of witness.objects) {
        if (!plain(b) || !opaque(b.identity) || identities.has(b.identity) ||
            !int(b.leftDescriptorOccurrence, 0, left.descriptors.length - 1) ||
            !int(b.rightDescriptorOccurrence, 0, right.descriptors.length - 1) ||
            ld.has(b.leftDescriptorOccurrence) || rd.has(b.rightDescriptorOccurrence))
            return undefined;
        const a = left.descriptors[b.leftDescriptorOccurrence], z = right.descriptors[b.rightDescriptorOccurrence];
        const ownerA = leftOwners.get(a.ownerOccurrence), ownerZ = rightOwners.get(z.ownerOccurrence);
        if (ownerA === undefined || ownerZ === undefined) return undefined;
        const pair: MappedPair = { left: a, right: z, sameOwner: ownerA === ownerZ };
        if (b.leftSecondaryOccurrence !== undefined || b.rightSecondaryOccurrence !== undefined) {
            if (!int(b.leftSecondaryOccurrence, 0, left.secondaryStates.length - 1) ||
                !int(b.rightSecondaryOccurrence, 0, right.secondaryStates.length - 1) ||
                ls.has(b.leftSecondaryOccurrence) || rs.has(b.rightSecondaryOccurrence))
                return undefined;
            const sa = left.secondaryStates[b.leftSecondaryOccurrence], sz = right.secondaryStates[b.rightSecondaryOccurrence];
            // Do not associate on type alone. The caller supplied the actual
            // independent linkage; this merely rejects inconsistent linkages.
            if (sa.typeIndex !== a.typeIndex || sa.typeLabel !== a.typeLabel ||
                sz.typeIndex !== z.typeIndex || sz.typeLabel !== z.typeLabel)
                return undefined;
            ls.add(b.leftSecondaryOccurrence);
            rs.add(b.rightSecondaryOccurrence);
            pair.leftSecondary = sa;
            pair.rightSecondary = sz;
        }
        identities.add(b.identity);
        ld.add(b.leftDescriptorOccurrence);
        rd.add(b.rightDescriptorOccurrence);
        mapped.push(pair);
    }
    return mapped;
}

/**
 * Binding is explicitly supplied by a separate verified capture/setup/identity
 * workflow. This function validates its structure and content linkage; it
 * cannot authenticate the real-world claim that such verification happened.
 * Without it, even identical dump bytes remain incomparable.
 */
export function compareNativeSyncDumps(
    left: NativeSyncDump, right: NativeSyncDump, binding?: unknown,
): NativeSyncDumpComparison {
    if (!isReadNativeSyncDump(left) || !isReadNativeSyncDump(right))
        throw new Error('Compare content-bound native sync dump reader results, not constructed snapshots.');
    const structural = structures(left, right);
    const no = (reason: Blocker): NativeSyncDumpComparison => ({
        kind: 'incomparable', reason, structural, mappedDescriptorsCompared: 0,
        mappedSecondaryCompared: 0, mappedSpeedsCompared: 0, scope: SCOPE,
    });
    if (binding === undefined) return no('independent-capture-binding-required');
    if (!plain(binding) || binding.format !== 'native-sync-dump-independent-binding-1' ||
        !validCapture(binding.left) || !validCapture(binding.right))
        return no('invalid-capture-binding');
    const a = binding.left, b = binding.right;
    if (a.dumpSha256 !== left.sourceSha256 || b.dumpSha256 !== right.sourceSha256)
        return no('dump-content-binding-mismatch');
    if (a.matchSha256 !== b.matchSha256 || a.effectiveSetupSha256 !== b.effectiveSetupSha256 ||
        a.effectiveMapSha256 !== b.effectiveMapSha256 || a.rosterSha256 !== b.rosterSha256 ||
        a.nativeBinarySha256 !== b.nativeBinarySha256)
        return no('match-map-setup-roster-or-binary-mismatch');
    if (!versionMatches(left, a) || !versionMatches(right, b) || !structural.declaredVersionMatches)
        return no('version-declaration-mismatch');
    if (a.seed !== b.seed || !matchesSeed(left, a) || !matchesSeed(right, b))
        return no('seed-mismatch');
    if (!frameMatches(left, a) || !frameMatches(right, b) || a.frame !== b.frame || a.framesHeader !== b.framesHeader)
        return no('frame-declaration-mismatch');
    if (a.phase !== b.phase) return no('phase-mismatch');
    const speedA = left.header.gameSpeed, speedB = right.header.gameSpeed;
    if ((speedA === undefined) !== (speedB === undefined) ||
        (speedA && speedB && (speedA.label !== speedB.label || speedA.value !== speedB.value)))
        return no('speed-declaration-mismatch');
    const pairs = mappedPairs(left, right, binding as unknown as NativeSyncComparisonBinding);
    if (!pairs) return no('independent-identity-mapping-missing-or-invalid');
    let mappedDescriptorsCompared = 0, mappedSecondaryCompared = 0, mappedSpeedsCompared = 0;
    let firstDifference: NativeSyncDumpComparison['firstDifference'];
    const check = (bindingIndex: number, field: ComparableField, matches: boolean) => {
        if (!matches && firstDifference === undefined) firstDifference = { bindingIndex, field };
    };
    for (const [index, pair] of pairs.entries()) {
        const x = pair.left, y = pair.right, sx = pair.leftSecondary, sy = pair.rightSecondary;
        mappedDescriptorsCompared++;
        check(index, 'category', x.category === y.category);
        check(index, 'type-index', x.typeIndex === y.typeIndex);
        check(index, 'type-label', x.typeLabel === y.typeLabel);
        check(index, 'owner', pair.sameOwner);
        if (sx && sy) {
            mappedSecondaryCompared++;
            check(index, 'coord', sx.coord[0] === sy.coord[0] && sx.coord[1] === sy.coord[1]);
            check(index, 'facing', sx.facing === sy.facing);
            check(index, 'mission', sx.mission === sy.mission);
            check(index, 'secondary-type-index', sx.typeIndex === sy.typeIndex);
            check(index, 'secondary-type-label', sx.typeLabel === sy.typeLabel);
            if (sx.speed !== undefined && sy.speed !== undefined) {
                mappedSpeedsCompared++;
                check(index, 'speed', sx.speed === sy.speed);
            }
            // One unavailable speed is not zero, nor is absence a state
            // difference. Count only actual common observations.
        }
    }
    return {
        kind: firstDifference ? 'same-phase-difference' : 'structural-only',
        structural, mappedDescriptorsCompared, mappedSecondaryCompared, mappedSpeedsCompared,
        firstDifference, scope: SCOPE,
    };
}
