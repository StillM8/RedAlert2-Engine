import { expect, test } from 'bun:test';
import { readNativeSyncDump, type NativeSyncDump } from '../../network/cncnet/CnCNetNativeSyncDump';
import {
    compareNativeSyncDumps, type NativeSyncCaptureBinding, type NativeSyncComparisonBinding,
} from '../../network/cncnet/CnCNetNativeSyncDumpCompare';
import { authoredSyncDump } from './fixtures/native-sync-dump';

const parse=(s:string)=>readNativeSyncDump(new TextEncoder().encode(s));
const syntheticHash=(n:string)=>n.repeat(64);
function context(d: NativeSyncDump): NativeSyncCaptureBinding {
    // Entirely authored binding values. No log-derived provenance is being
    // asserted, and these fixture strings are not a real capture attestation.
    return {
        dumpSha256:d.sourceSha256,
        matchSha256:syntheticHash('1'),effectiveSetupSha256:syntheticHash('2'),
        effectiveMapSha256:syntheticHash('3'),rosterSha256:syntheticHash('4'),
        nativeBinarySha256:syntheticHash('5'),captureEvidenceSha256:syntheticHash('6'),
        version:d.header.version,internalVersion:d.header.internalVersion,build:d.header.build,
        seed:17,frame:31,framesHeader:710,phase:'multiplayer-post-logic-pre-orders',
    };
}
function binding(a:NativeSyncDump,b:NativeSyncDump):NativeSyncComparisonBinding {
    return {
        format:'native-sync-dump-independent-binding-1',
        left:context(a),right:context(b),
        owners:[{identity:'independently-identified-fixture-house',leftOwnerOccurrence:0,rightOwnerOccurrence:0}],
        objects:[{identity:'independently-identified-fixture-unit',leftDescriptorOccurrence:0,rightDescriptorOccurrence:0,
            leftSecondaryOccurrence:0,rightSecondaryOccurrence:0}],
    };
}

test('identical parsed files without an independent capture/identity binding are incomparable',async()=>{
    const a=await parse(authoredSyncDump());
    const result=compareNativeSyncDumps(a,a);
    expect(result.kind).toBe('incomparable');
    expect(result.reason).toBe('independent-capture-binding-required');
    expect(result.mappedDescriptorsCompared).toBe(0);
    expect(result.structural.indexedDiagnosticCrcs).toEqual({compared:256,different:0});
    expect(result.structural.declaredFrameMatches).toBe(true);
});

test('stored diagnostic ring differences are not converted into frame differences',async()=>{
    const a=await parse(authoredSyncDump()),b=await parse(authoredSyncDump({ringDelta:1}));
    expect(compareNativeSyncDumps(a,b).structural.indexedDiagnosticCrcs).toEqual({compared:256,different:256});
    const result=compareNativeSyncDumps(a,b,binding(a,b));
    expect(result.kind).toBe('structural-only');
    expect(result.mappedDescriptorsCompared).toBe(1);
    expect(result.mappedSecondaryCompared).toBe(1);
    expect(result.firstDifference).toBeUndefined();
    expect(result.scope).toContain('not native replay or simulation parity');
});

test('externally bound same-phase selected coordinate difference only; no raw identities or state values',async()=>{
    const a=await parse(authoredSyncDump()),b=await parse(authoredSyncDump().replace('Coord: -2,7','Coord: -3,7'));
    const result=compareNativeSyncDumps(a,b,binding(a,b));
    expect(result.kind).toBe('same-phase-difference');
    expect(result.firstDifference).toEqual({bindingIndex:0,field:'coord'});
    const value=JSON.stringify(result);
    expect(value).not.toContain('synthetic-private-house');
    expect(value).not.toContain('independently-identified-fixture-unit');
    expect(value).not.toContain('SYNTH-A');
    expect(value).not.toContain(a.sourceSha256);
});

test('externally bound descriptors may have different printed ordinals; no implicit ordinal identity',async()=>{
    const a=await parse(authoredSyncDump()),b=await parse(authoredSyncDump().replace('Object 7: fixture Unit','Object 99: fixture Unit'));
    expect(compareNativeSyncDumps(a,b,binding(a,b)).kind).toBe('structural-only');
});

test('missing/unbound owner, duplicate and absent mapped occurrence or secondary coverage fail closed',async()=>{
    const a=await parse(authoredSyncDump()),b=await parse(authoredSyncDump());
    for(const make of [
        ()=>({...binding(a,b),owners:[]}),
        ()=>({...binding(a,b),objects:[]}),
        ()=>({...binding(a,b),objects:[{...binding(a,b).objects[0],leftDescriptorOccurrence:20}]}),
        ()=>({...binding(a,b),objects:[{...binding(a,b).objects[0],rightSecondaryOccurrence:undefined}]}),
        ()=>({...binding(a,b),objects:[{...binding(a,b).objects[0],rightSecondaryOccurrence:1}]}),
        ()=>({...binding(a,b),owners:[binding(a,b).owners[0],{...binding(a,b).owners[0],identity:'other-fixture-house'}]}),
        ()=>({...binding(a,b),objects:[binding(a,b).objects[0],{...binding(a,b).objects[0],identity:'other-fixture-object'}]}),
    ]) expect(compareNativeSyncDumps(a,b,make()).reason).toBe('independent-identity-mapping-missing-or-invalid');
});

test('content binding, map/setup/roster/binary/match identity and phase required',async()=>{
    const a=await parse(authoredSyncDump()),b=await parse(authoredSyncDump());
    const make=()=>binding(a,b);
    const x=make();x.left.dumpSha256=syntheticHash('f');
    expect(compareNativeSyncDumps(a,b,x).reason).toBe('dump-content-binding-mismatch');
    for(const field of ['matchSha256','effectiveSetupSha256','effectiveMapSha256','rosterSha256','nativeBinarySha256'] as const){
        const p=make();p.right[field]=syntheticHash('f');
        expect(compareNativeSyncDumps(a,b,p).reason).toBe('match-map-setup-roster-or-binary-mismatch');
    }
    const phased=make();phased.right.phase='single-player-post-orders';
    expect(compareNativeSyncDumps(a,b,phased).reason).toBe('phase-mismatch');
    expect(compareNativeSyncDumps(a,b,{...make(),left:{...make().left,effectiveMapSha256:undefined}}).reason)
        .toBe('invalid-capture-binding');
});

test('different declared versions, seed, Frames and Frame cannot be waived by binding labels',async()=>{
    const a=await parse(authoredSyncDump());
    const v=await parse(authoredSyncDump({version:'other-authored-version'}));
    expect(compareNativeSyncDumps(a,v,binding(a,v)).reason).toBe('version-declaration-mismatch');
    const seed=await parse(authoredSyncDump({seed:18}));
    expect(compareNativeSyncDumps(a,seed,binding(a,seed)).reason).toBe('seed-mismatch');
    const frame=await parse(authoredSyncDump({frame:32}));
    expect(compareNativeSyncDumps(a,frame,binding(a,frame)).reason).toBe('frame-declaration-mismatch');
    const frames=await parse(authoredSyncDump({frames:711}));
    expect(compareNativeSyncDumps(a,frames,binding(a,frames)).reason).toBe('frame-declaration-mismatch');
});

test('random scalar and unknown/missing speed are not seed/state equality shortcuts',async()=>{
    const a=await parse(authoredSyncDump({omitSeed:true,random:17}));
    const b=await parse(authoredSyncDump({omitSeed:true,random:18}).replace(' Speed: 12',''));
    const result=compareNativeSyncDumps(a,b,binding(a,b));
    expect(result.kind).toBe('structural-only');
    expect(result.mappedSecondaryCompared).toBe(1);
    expect(result.mappedSpeedsCompared).toBe(0);
    const invalid=binding(a,b);invalid.right.seed=18;
    expect(compareNativeSyncDumps(a,b,invalid).reason).toBe('seed-mismatch');
});

test('mismatching declared game-speed fields remain incomparable despite an equal declared setup witness',async()=>{
    const a=await parse(authoredSyncDump()),b=await parse(authoredSyncDump().replace('Game Speed Setting: 4','Game Speed Setting: 5'));
    expect(compareNativeSyncDumps(a,b,binding(a,b)).reason).toBe('speed-declaration-mismatch');
});
