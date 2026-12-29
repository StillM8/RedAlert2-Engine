import { expect,test } from 'bun:test';
import { readFile,mkdtemp,writeFile,rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { yrRecording,generatedMap,withRecordedPackage } from '../../../scripts/fixtures/yr-recording';
import { readNativeRecording,compareNativeSetups } from '../../network/cncnet/CnCNetNativeReplay';
import { nativeSamplePhase,MP_PHASE } from '../../network/cncnet/CnCNetNativeHouseParity';

const ini=async(name:string,guest=false)=>withRecordedPackage(await readFile(new URL('fixtures/cncnet-'+name+'.ini',import.meta.url),'utf8'),guest);
// Independent authored header values according to pinned packed offsets. No
// native executable, native RNG emulation, seal or authenticated data involved.
const words=Array.from({length:250},(_,i)=>(0x9e3779b9*i)>>>0);
function fixture(ini:string,opts:Parameters<typeof yrRecording>[2]={}){
    const b=yrRecording(ini,generatedMap,opts);
    b.writeUInt32LE(4,12);b.writeInt32LE(912,16);b.writeInt32LE(-104,20);
    b.writeInt32LE(13,24);b.writeInt32LE(249,28);
    words.forEach((w,i)=>b.writeUInt32LE(w,32+i*4));
    return b;
}
const read=async(bytes:Uint8Array)=>{
    const s=await readNativeRecording(new Blob([Uint8Array.from(bytes)]));
    if(s.kind!=='setup')throw Error('Expected v1 setup');return s;
};
const change=(b:Buffer,at:number,value:number)=>{
    const copy=Buffer.from(b);copy.writeUInt32LE(value>>>0,at);return copy;
};
test('extracts exact fixed native start fields, including signed seed and full unsigned RNG table',async()=>{
    const a=await read(fixture(await ini('host'),{extension:37}));
    expect(a.recordedStart).toEqual({gameMode:4,uniqueIdCounter:912,seed:-104,randomNext1:13,randomNext2:249,
        randomizerTable:words,gameSpeed:3});
    expect(a.seed).toBe(104); // embedded launch seed is independent metadata
});

test('setup and identical map can disagree in each recorded start field despite unchanged launch metadata',async()=>{
    const a=await read(fixture(await ini('host'))),b=fixture(await ini('guest',true));
    expect(compareNativeSetups(a,await read(b))).toEqual({different:[],unchecked:[]});
    for(const [offset,value,label] of [
        [12,3,'native game mode'],[16,913,'native initial object counter'],[20,104,'native initial engine seed'],
        [24,14,'native initial RNG cursors'],[28,248,'native initial RNG cursors'],
        [32,9,'native initial RNG table'],[32+249*4,6,'native initial RNG table'],
        [1040,2,'native recorded game speed']
    ] as const){
        const changed=await read(change(b,offset,value));
        expect(changed.seed).toBe(a.seed);
        const result=compareNativeSetups(a,changed);
        expect(result.different).toEqual([label]);expect(result.unchecked).toEqual([]);
    }
});
test('metadata inspection survives unknown mode or invalid signed counters/cursors/speed, but no all-fields agreement',async()=>{
    const a=await read(fixture(await ini('host'))),b=fixture(await ini('guest',true));
    for(const [offset,value] of [[12,9],[16,0xffffffff],[24,250],[24,0xffffffff],[28,250],[1040,7]]){
        const changed=await read(change(b,offset,value));
        expect(changed.launch?.seed).toBe(104);
        expect(changed.recordedStart).toBeUndefined();
        expect(compareNativeSetups(a,changed).unchecked).toContain('native initial simulation state');
    }
    expect(compareNativeSetups(a,{...a,recordedStart:undefined}).unchecked).toContain('native initial simulation state');
});
test('header samples phase is not inferred solely from multiplayer-looking launch file',async()=>{
    const a=fixture(await ini('host'));
    for(const mode of [3,4])expect(nativeSamplePhase(await read(change(a,12,mode)))).toBe(MP_PHASE);
    for(const mode of [0,5,9]){
        const other=await read(change(a,12,mode));expect(other.launch).toBeDefined();
        expect(nativeSamplePhase(other)).toBe('unverified');
        if(mode!==9)expect(compareNativeSetups(other,other).unchecked).toContain('native header mode versus multiplayer launch');
    }
});
test('two peer files may end at different times and carry different tails without differing recorded start',async()=>{
    const a=await read(fixture(await ini('host'),{frames:30,clean:false,epoch:123n,tail:Buffer.from('one')}));
    const b=await read(fixture(await ini('guest',true),{frames:31,epoch:456n,tail:Buffer.from('two')}));expect(compareNativeSetups(a,b)).toEqual({different:[],unchecked:[]});
});
test('native-setup CLI detects a final RNG word difference on local files and reports no commands comparison',async()=>{
    const dir=await mkdtemp(join(tmpdir(),'native-start-'));
    try{
        const a=join(dir,'a.yrrp'),b=join(dir,'b.yrrp');
        await writeFile(a,fixture(await ini('host')));
        await writeFile(b,change(fixture(await ini('guest',true)),32+249*4,7));
        const p=Bun.spawn([process.execPath,'scripts/qualify-cncnet-replay.ts','native-setup',a,b],{stdout:'pipe',stderr:'pipe'});
        const [code,out]=await Promise.all([p.exited,new Response(p.stdout).text()]);
        expect(code).toBe(1);expect(out).toContain('Setup differs: native initial RNG table.');
        expect(out).toContain('Commands and simulation were not compared.');
        expect(out).not.toContain('Recorded setup agrees.');
    }finally{await rm(dir,{recursive:true,force:true});}
});
