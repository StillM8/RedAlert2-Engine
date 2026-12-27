import { expect,test } from 'bun:test';
import { readFile,mkdtemp,writeFile,rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { deflateRawSync } from 'node:zlib';
import { yrRecording,generatedMap,withRecordedPackage } from '../../../scripts/fixtures/yr-recording';
import { writerBytes,eventRecording } from '../../../scripts/fixtures/yr-events';
import { readNativeRecording } from '../../network/cncnet/CnCNetNativeReplay';
import { readNativeEvents,MAX_FRAME_HASH_SAMPLES } from '../../network/cncnet/CnCNetNativeEvents';
import { compareNativeFrameHashes,describeNativeFrameHashComparison } from '../../network/cncnet/CnCNetNativeFrameHashes';

const ini=async(name:'host'|'guest')=>withRecordedPackage(await readFile(new URL('fixtures/cncnet-'+name+'.ini',import.meta.url),'utf8'),name==='guest');
const varint=(n:number)=>{
    const out:number[]=[];
    do{const b=n%128;n=Math.floor(n/128);out.push(b+(n?128:0));}while(n);
    return out;
};
// Independently authored data for the pinned little-endian frame codec, not a
// native game capture or native hash algorithm.
type Row=readonly [frame:number,crc?:number];
function frames(rows:readonly Row[]){
    let last=-1;const out:number[]=[];
    for(const [frame,crc] of rows){
        out.push(...varint((frame-last)*2+(crc===undefined?0:1)));
        if(crc!==undefined)out.push(crc&255,crc>>>8);
        out.push(0,0); // no events or blocks
        last=frame;
    }
    return Uint8Array.from([...out,0]);
}
const blob=(bytes:Uint8Array)=>new Blob([Uint8Array.from(bytes)]);
async function fixture(name:'host'|'guest',rows:readonly Row[],opts:Parameters<typeof yrRecording>[2]={}){
    return yrRecording(await ini(name),generatedMap,{frames:rows.at(-1)?.[0]??0,tail:deflateRawSync(frames(rows)),...opts});
}
async function parse(bytes:Uint8Array){
    const f=blob(bytes),s=await readNativeRecording(f),t=await readNativeEvents(f,undefined,'state-hashes');
    if(s.kind!=='setup'||t.kind!=='timeline')throw Error('Expected v1');
    return {s,t};
}
test('read actual existing pinned-writer checksum bytes only on an explicit bounded checksum projection',async()=>{
    const f=blob(eventRecording(writerBytes));
    const preview=await readNativeEvents(f),t=await readNativeEvents(f,undefined,'state-hashes');
    if(t.kind!=='timeline'||preview.kind!=='timeline')throw Error('Expected timeline');
    expect(t.stateSamples).toBe(1);
    expect(t.stateHashSamples).toEqual([{frame:0,crc:0x1234}]);
    expect(preview.stateHashSamples).toBeUndefined();
});
test('authored explicit frame CRCs preserve unsigned zero and 0xffff and do not infer missing rows',async()=>{
    const {t}=await parse(await fixture('host',[[0,0],[1],[4,0xffff],[128,0x8012]]));
    expect(t.stateSamples).toBe(3);expect(t.stateHashSamples).toEqual([
        {frame:0,crc:0},{frame:4,crc:65535},{frame:128,crc:0x8012}
    ]);
});
test('local CLI compares same-setup peer captures and detects exact first differing observed frame',async()=>{
    const dir=await mkdtemp(join(tmpdir(),'native-crc-'));
    try{
        const a=join(dir,'a.yrrp'),b=join(dir,'b.yrrp');
        await writeFile(a,await fixture('host',[[0,0],[1,1],[2,65535],[3,44]]));
        await writeFile(b,await fixture('guest',[[0,0],[1,2],[2,65535]]));
        const run=()=>{
            const p=Bun.spawn([process.execPath,'scripts/qualify-cncnet-replay.ts','native-state-compare',a,b],{stdout:'pipe',stderr:'pipe'});
            return Promise.all([p.exited,new Response(p.stdout).text()]);
        };
        const [code,out]=await run();
        expect(code).toBe(1);expect(out).toContain('First recorded state-checksum difference at frame 1');
        expect(out).toContain('0x0001 vs 0x0002');expect(out).toContain('not proof of simulation parity');
        await writeFile(b,await fixture('guest',[[0,0],[1,1],[2,65535]]));
        const [same,matched]=await run();
        expect(same).toBe(0);expect(matched).toContain('3 complete shared samples through shared frame 2');
        await writeFile(b,await fixture('guest',[[0,0],[1],[2,65535]]));
        const [partial,inconclusive]=await run();
        expect(partial).toBe(1);expect(inconclusive).toContain('comparison inconclusive');
        expect(inconclusive).toContain('First frame without both checksums: 1');
    }finally{await rm(dir,{recursive:true,force:true});}
});

test('compare complete shared interval despite different close times; no comparison beyond it',async()=>{
    const a=await parse(await fixture('host',[[0,0],[1,11],[2,22],[3,33]]));
    const b=await parse(await fixture('guest',[[0,0],[1,11],[2,22]],{epoch:123n}));
    const result=compareNativeFrameHashes(a.s,a.t,b.s,b.t);
    expect(result).toMatchObject({kind:'match',sharedEnd:2,compared:3});
    expect(result.firstUnobservedFrame).toBeUndefined();expect(result.firstDifference).toBeUndefined();
    expect(describeNativeFrameHashComparison(result)).toContain('not proof of simulation parity or authenticity');
    // Reverse local recorder roles without changing observed comparison.
    expect(compareNativeFrameHashes(b.s,b.t,a.s,a.t)).toEqual(result);
});
test('gap is inconclusive even if all shared samples match; earliest shared mismatch still meaningful',async()=>{
    const a=await parse(await fixture('host',[[0,0],[1,1],[2,2],[3,3],[4,4]]));
    const b=await parse(await fixture('guest',[[0,0],[2],[3,3],[4,4]]));
    const gap=compareNativeFrameHashes(a.s,a.t,b.s,b.t);
    expect(gap).toMatchObject({kind:'inconclusive',compared:3,firstUnobservedFrame:1,sharedEnd:4});
    const late=await parse(await fixture('guest',[[0,0],[2],[3,33],[4,4]]));
    const diff=compareNativeFrameHashes(a.s,a.t,late.s,late.t);
    expect(diff).toMatchObject({kind:'different',compared:3,firstUnobservedFrame:1,firstDifference:{frame:3,first:3,second:33}});
    const sparseA=await parse(await fixture('host',[[1,1],[4,4]])),sparseB=await parse(await fixture('guest',[[1,1],[4,4]]));
    expect(compareNativeFrameHashes(sparseA.s,sparseA.t,sparseB.s,sparseB.t))
        .toMatchObject({kind:'inconclusive',compared:2,firstUnobservedFrame:0});
});
test('empty/absent hash, incomplete projection, invalid range or forged sample reject positive comparison',async()=>{
    const a=await parse(await fixture('host',[[0,0],[1,11]]));
    const b=await parse(await fixture('guest',[[0,0],[1,11]]));
    for(const corrupted of [
        {...b.t,stateHashSamples:undefined},{...b.t,stateHashSamples:[]},
        {...b.t,lastFrame:0},{...b.t,lastFrame:2},
        {...b.t,stateHashSamples:[{frame:0,crc:0},{frame:0,crc:11}]},
        {...b.t,stateHashSamples:[{frame:0,crc:0},{frame:1,crc:65536}]},
        {...b.t,stateHashSamples:[{frame:0,crc:0},{frame:2,crc:11}]},
    ])expect(compareNativeFrameHashes(a.s,a.t,b.s,corrupted).kind).toBe('inconclusive');
    const bad=await parse(await fixture('guest',[[0],[1]],{frames:1}));
    expect(compareNativeFrameHashes(a.s,a.t,bad.s,bad.t)).toMatchObject({kind:'inconclusive',compared:0});
    const empty=await parse(await fixture('guest',[]));
    expect(compareNativeFrameHashes(a.s,a.t,empty.s,empty.t)).toMatchObject({kind:'inconclusive',compared:0});
});
test('requires both clean, same known startup evidence and same native multiplayer sample phase',async()=>{
    const a=await parse(await fixture('host',[[0,0],[1,11]]));
    const b=await parse(await fixture('guest',[[0,0],[1,11]]));
    const noHeader=await parse(await fixture('guest',[[0,0],[1,11]],{clean:false}));
    expect(()=>compareNativeFrameHashes(a.s,a.t,noHeader.s,noHeader.t)).toThrow('cleanly');
    const wrong=await fixture('guest',[[0,0],[1,11]]);
    wrong.writeUInt32LE(5,12);const skirmish=await parse(wrong);
    expect(()=>compareNativeFrameHashes(a.s,a.t,skirmish.s,skirmish.t)).toThrow('phase');
    wrong.writeUInt32LE(4,12);wrong.writeUInt32LE(99,32+249*4);const changed=await parse(wrong);
    expect(()=>compareNativeFrameHashes(a.s,a.t,changed.s,changed.t)).toThrow('native initial RNG table');
    a.s.trackedFiles=undefined;
    expect(()=>compareNativeFrameHashes(a.s,a.t,b.s,b.t)).toThrow('recorded file list');
});
test('checksum projection stops rather than returning a silent truncated comparison',async()=>{
    const rows=Array.from({length:MAX_FRAME_HASH_SAMPLES+1},(_,i)=>[i,0] as const);
    const f=blob(await fixture('host',rows));
    await expect(readNativeEvents(f,undefined,'state-hashes')).rejects.toThrow('180000 samples');
});
