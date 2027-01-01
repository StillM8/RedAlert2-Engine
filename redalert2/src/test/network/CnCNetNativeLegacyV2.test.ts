import { expect, test } from 'bun:test';
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { yrRecording, generatedMap, withRecordedPackage } from '../../../scripts/fixtures/yr-recording';
import { readNativeRecording, compareNativeSetups } from '../../network/cncnet/CnCNetNativeReplay';
import { readNativeEvents } from '../../network/cncnet/CnCNetNativeEvents';
import { compareNativeFrameHashes } from '../../network/cncnet/CnCNetNativeFrameHashes';

// Authored launch data uses the pinned V2 server's signed allocation range,
// not a live lobby or game recording. Common named slots reverse perspective
// in [Settings]/[Other1], while the tunnel is a separate positive socket.
const ini = async (name: 'host'|'guest') => withRecordedPackage(
    (await readFile(new URL('fixtures/cncnet-'+name+'.ini', import.meta.url),'utf8')).replace('Port=51521','Port=51520'),
    name==='guest',
);
const slots = (text:string, indigo:number|string=-1, gold:number|string=0) =>
    text.replace('Port=48010','Port='+indigo).replace('Port=48011','Port='+gold);
// Literal independent YRRP frame 0 and 1, CRC16 zero and ffff, no events or
// blocks, and end marker. Observations are not actual stock-state checksums.
const tail=deflateRawSync(Uint8Array.of(3,0,0,0,0,3,0xff,0xff,0,0,0));
const record=(text:string, map=generatedMap, opts:Parameters<typeof yrRecording>[2]={}) =>
    yrRecording(text,map,{frames:1,tail,...opts});
async function parse(data:Buffer, explicit=true) {
    const file=new Blob([Uint8Array.from(data)]);
    const s=await readNativeRecording(file,undefined,explicit?'legacy-v2':undefined);
    const t=await readNativeEvents(file,undefined,'state-hashes');
    if(s.kind!=='setup'||t.kind!=='timeline')throw Error('Expected authored YRRP v1');
    return {s,t};
}

test('explicit legacy V2 reads signed and zero slots in reverse recorder perspectives, never infers the mode',async()=>{
    const h=await ini('host'),g=await ini('guest');
    for(const [a,b] of [[-1,0],[-32768,32766]]) {
        const H=record(slots(h,a,b)),G=record(slots(g,a,b));
        expect((await parse(H,false)).s.launch).toBeUndefined();
        expect((await parse(G,false)).s.launch).toBeUndefined();
        const first=await parse(H),second=await parse(G);
        expect(first.s.launch?.session).toMatchObject({routingMode:'legacy-v2',port:a,tunnel:{port:51520}});
        expect(first.s.launch?.otherGamePorts).toEqual([b]);
        expect(second.s.launch?.session).toMatchObject({routingMode:'legacy-v2',port:b,tunnel:{port:51520}});
        expect(second.s.launch?.otherGamePorts).toEqual([a]);
        expect(compareNativeSetups(first.s,second.s)).toEqual({different:[],unchecked:[]});
        expect(compareNativeSetups(second.s,first.s)).toEqual({different:[],unchecked:[]});
        expect(compareNativeFrameHashes(first.s,first.t,second.s,second.t)).toMatchObject({kind:'match',compared:2,sharedEnd:1});
    }
    // In a three-player roster the two OtherN sections can also appear in
    // different order. Use each name's declared allocation, not its index.
    const blue=(n:number)=>`\n[Other${n}]\nName=Blue\nSide=2\nColor=6\nIsSpectator=False\nIp=0.0.0.0\nPort=-32768\n`;
    const thirdHost=await parse(record(slots(h).replace('PlayerCount=2','PlayerCount=3')+blue(2)));
    const thirdGuest=await parse(record(slots(g).replace('PlayerCount=2','PlayerCount=3').replace('[Other1]','[Other2]')+blue(1)));
    expect(thirdHost.s.launch?.players.map(x=>x.name)).toEqual(['Indigo','Gold','Blue']);
    expect(thirdGuest.s.launch?.players.map(x=>x.name)).toEqual(['Gold','Blue','Indigo']);
    expect(compareNativeSetups(thirdHost.s,thirdGuest.s)).toEqual({different:[],unchecked:[]});
    expect(compareNativeFrameHashes(thirdHost.s,thirdHost.t,thirdGuest.s,thirdGuest.t).kind).toBe('match');
    const normal=await parse(record(h),false);
    expect(normal.s.launch?.session.port).toBe(48010);
    expect(normal.s.launch?.session.routingMode).toBeUndefined();
    expect((await parse(record(h))).s.launch).toBeUndefined();
    const both=record(slots(h,11,12)),ordinary=await parse(both,false),legacy=await parse(both);
    expect(ordinary.s.launch).toBeDefined();expect(legacy.s.launch).toBeDefined();
    expect(compareNativeSetups(ordinary.s,legacy.s).different).toContain('recorded launch routing interpretation');
    expect(()=>compareNativeFrameHashes(ordinary.s,ordinary.t,legacy.s,legacy.t)).toThrow('recorded launch routing interpretation');
});

test('explicit V2 holds invalid and missing allocations and full setup and phase admission',async()=>{
    const h=slots(await ini('host')),g=slots(await ini('guest'));
    const first=await parse(record(h));
    for(const bad of [
        g.replace('Port=0','Port=-32769'),g.replace('Port=0','Port=32767'),g.replace('Port=-1','Port=32767'),
        g.replace('Port=0','Port=-0'),g.replace('Port=0','Port=+0'),g.replace('Port=0','Port=-1'),
        g.replace('Port=-1\n',''),g.replace('Port=0\n',''),g.replace('Port=51520','Port=0'),
        g.replace('[Tunnel]\nIp=127.0.0.1\nPort=51520\n',''),
        g.replace('PlayerCount=2','PlayerCount=3'),
    ]) {
        const candidate=await parse(record(bad));
        expect(candidate.s.launch).toBeUndefined();
        expect(compareNativeSetups(first.s,candidate.s).unchecked).toContain('full multiplayer launch settings');
        expect(()=>compareNativeFrameHashes(first.s,first.t,candidate.s,candidate.t)).toThrow('phase');
    }
    const checks:[Buffer,string][]=[
        [record(g.replace('Port=0','Port=1')),'Legacy V2 named allocated slots'],
        [record(g.replace('MapSHA1=a09d13a53fae234300781165099a302ada2e2339\n','')),'original map digest'],
        [record(g.replace('a09d13a53fae234300781165099a302ada2e2339','c'.repeat(40))),'original map digest'],
        [record(g,Buffer.from('different generated map')),'generated map bytes'],
        [record(g.replace('B'.repeat(40),'C'.repeat(40))),'recorded file list'],
        [record(g.replace(/\[ReplayFileHashes\][\s\S]*/,'')),'recorded file list'],
        [record(g.replace('Name=Gold','Name=Blue')),'human roster'],
        [record(g.replace('Seed=104','Seed=105')),'seed'],
        [record(g.replace('FrameSendRate=3','FrameSendRate=4')),'frame send rate'],
        [record(g,generatedMap,{speed:4}),'native recorded game speed'],
    ];
    for(const [bytes,label] of checks) {
        const candidate=await parse(bytes),c=compareNativeSetups(first.s,candidate.s);
        expect([...c.different,...c.unchecked].join(',')).toContain(label);
        expect(()=>compareNativeFrameHashes(first.s,first.t,candidate.s,candidate.t)).toThrow(label);
    }
    const unclean=await parse(record(g,generatedMap,{clean:false}));
    expect(()=>compareNativeFrameHashes(first.s,first.t,unclean.s,unclean.t)).toThrow('cleanly');
    const wrongPhase=record(g);wrongPhase.writeUInt32LE(5,12);
    const candidate=await parse(wrongPhase);
    expect(()=>compareNativeFrameHashes(first.s,first.t,candidate.s,candidate.t)).toThrow('phase');
    const missingMap=await parse(record(g,Buffer.alloc(0)));
    expect(compareNativeSetups(first.s,missingMap.s).unchecked).toContain('generated map bytes');
    expect(()=>compareNativeFrameHashes(first.s,first.t,missingMap.s,missingMap.t)).toThrow('phase');
});

test('actual local CLI opts into Legacy V2 for setup and state hashes only; default stays strict',async()=>{
    const dir=await mkdtemp(join(tmpdir(),'native-replay-v2-'));
    try {
        const host=await ini('host'),guest=await ini('guest');
        const h=join(dir,'a.yrrp'),g=join(dir,'b.yrrp');
        await writeFile(h,record(slots(host)));await writeFile(g,record(slots(guest)));
        const cli=fileURLToPath(new URL('../../../scripts/qualify-cncnet-replay.ts',import.meta.url));
        const run=async (...args:string[])=>{
            const p=Bun.spawn([process.execPath,cli,...args],{stdout:'pipe',stderr:'pipe'});
            return Promise.all([p.exited,new Response(p.stdout).text(),new Response(p.stderr).text()]);
        };
        const ordinary=await run('native-setup',h,g);
        expect(ordinary[0]).toBe(1);expect(ordinary[1]).toContain('full multiplayer launch settings');
        const unsupported=await run('native-state-compare',h,g);
        expect(unsupported[0]).toBe(2);expect(unsupported[2]).toContain('phase');
        const selected=await run('native-setup',h,g,'--legacy-v2');
        if(selected[0]!==0)console.log('CNC-YRRP-V2-RED',selected);
        expect(selected[0]).toBe(0);expect(selected[1]).toContain('Explicit Legacy V2');
        expect(selected[1]).toContain('Recorded setup agrees.');
        expect(selected[1]).toContain('Commands and simulation were not compared.');
        const hashes=await run('native-state-compare',h,g,'--legacy-v2');
        expect(hashes[0]).toBe(0);expect(hashes[1]).toContain('2 complete shared samples');
        expect(hashes[1]).toContain('not proof of simulation parity or authenticity');
        expect((await run('native-events',h,'--legacy-v2'))[0]).toBe(2);
        await writeFile(g,record(slots(guest).replace('Port=0','Port=1')));
        const mismatch=await run('native-state-compare',h,g,'--legacy-v2');
        expect(mismatch[0]).toBe(2);expect(mismatch[1]).toBe('');expect(mismatch[2]).toContain('Legacy V2 named allocated slots');
        await writeFile(g,record(slots(guest),Buffer.from('different generated map')));
        const wrongMap=await run('native-state-compare',h,g,'--legacy-v2');
        expect(wrongMap[0]).toBe(2);expect(wrongMap[1]).toBe('');expect(wrongMap[2]).toContain('generated map bytes');
        await writeFile(g,record(slots(guest).replace('Port=0\n','')));
        expect((await run('native-state-compare',h,g,'--legacy-v2'))[0]).toBe(2);
        await writeFile(g,record(slots(guest).replace('Port=0','Port=32767')));
        const invalid=await run('native-setup',g,'--legacy-v2');
        expect(invalid[0]).toBe(2);expect(invalid[1]).toBe('');expect(invalid[2]).toContain('Legacy V2');
        await writeFile(h,record(host));await writeFile(g,record(guest));
        expect((await run('native-setup',h,g))[0]).toBe(0);
        expect((await run('native-state-compare',h,g))[0]).toBe(0);
    } finally {await rm(dir,{recursive:true,force:true});}
},30000);
