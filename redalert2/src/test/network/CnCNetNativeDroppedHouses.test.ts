import { expect, test } from 'bun:test';
import { deflateRawSync } from 'node:zlib';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { yrRecording, generatedMap } from '../../../scripts/fixtures/yr-recording';
import { nativeTargetBytes, nativeMoveBytes, nativeAttackBytes, nativeMoveStopBytes } from '../../../scripts/fixtures/yr-events';
import { readNativeEvents } from '../../network/cncnet/CnCNetNativeEvents';
import { readNativeRecording } from '../../network/cncnet/CnCNetNativeReplay';
import { bindNativeTargets, type TargetBindings } from '../../network/cncnet/CnCNetNativeTargetPlan';
import { bindNativeMoves } from '../../network/cncnet/CnCNetNativeMovePlan';
import { bindNativeAttacks } from '../../network/cncnet/CnCNetNativeAttackPlan';
import { bindNativeStops } from '../../network/cncnet/CnCNetNativeStopPlan';
import { moveLaunch, moveMapText, moveBindings } from '../helpers/CnCNetNativeMoveScenario';
import { attackLaunch, attackMapText, attackBindings } from '../helpers/CnCNetNativeAttackScenario';
import { stopLaunch, stopMapText, stopBindings } from '../helpers/CnCNetNativeStopScenario';

type Projection = Parameters<typeof readNativeEvents>[2];
const blob=(bytes:Uint8Array)=>new Blob([Uint8Array.from(bytes)]);
const tape=(raw:Uint8Array,ini='',map?:Uint8Array,frames=0)=>
    yrRecording(ini,map,{frames,tail:deflateRawSync(raw)});
const frame=(delta:number,block:number[])=>[delta*2,0,9,block.length,...block,0];
const data=(b:number[])=>tape(Uint8Array.from(b));
const parse=async(bytes:Uint8Array,projection:Projection='preview')=>{
    const t=await readNativeEvents(blob(bytes),undefined,projection);
    if(t.kind!=='timeline')throw Error('Expected timeline');
    return t;
};

// Independently authored frame-0 block from the documented varint layout.
// Keep the upstream-writer fixture's original capture numbers: its initial
// one-byte delta is now measured from frame 0 instead of frame -1.
const withDrop=(otherwise:Uint8Array,house:number)=>{
    if(otherwise[0]<=2 || otherwise[0]>=128)throw Error('Unexpected writer fixture');
    return Uint8Array.from([...frame(1,[1,house,0]),otherwise[0]-2,...otherwise.slice(1)]);
};
const projections:Projection[]=['preview','target-orders','move-orders','attack-orders','stop-orders','house-samples'];

test('reads out-of-event-stream drop records in every projection without manufacturing gameplay events',async()=>{
    const bytes=data([
        ...frame(1,[1,3,0]),
        ...frame(6,[2,4,2,0xac,2,4]), // at capture 6: house 4 flagged frame 2, house 300 at frame 4
        0
    ]);
    for(const projection of projections){
        const t=await parse(bytes,projection);
        expect(t.droppedHouses).toEqual([
            {capture:0,house:3,flaggedFrame:0},{capture:6,house:4,flaggedFrame:2},{capture:6,house:300,flaggedFrame:4},
        ]);
        expect(t.droppedHouseCount).toBe(3);
        expect(t.events).toBe(0);expect(t.histogram).toEqual([]);
    }
});

test('rejects malformed known drop block even in narrow order views; unknown additive tags stay opaque',async()=>{
    const malformed=[
        [], [33], [1,3], [1,3,0,0],
        [1,0x80,0x80,0x80,0x80,8,0], // house exceeds signed positive 32-bit
        [1,3,0x80,0x80,0x80,0x80,8], // flagged frame exceeds signed positive 32-bit
    ];
    for(const b of malformed)for(const projection of projections)
        await expect(parse(data([...frame(1,b),0]),projection)).rejects.toThrow();
    // Valid empty block as accepted by the pinned reader, plus unknown tag 11.
    const t=await parse(data([2,0,9,1,0,11,2,0xff,0xff,0,0]));
    expect(t.droppedHouseCount).toBe(0);expect(t.droppedHouses).toEqual([]);
});

test('counts all lifecycle records beyond bounded visible preview',async()=>{
    const block=[32,...Array.from({length:32},(_,i)=>[i,0]).flat()];
    const t=await parse(data([...frame(1,block),...frame(1,[1,1,1]),0]));
    expect(t.droppedHouseCount).toBe(33);
    expect(t.droppedHouses).toHaveLength(32);
    expect(t.droppedHouses.at(-1)).toEqual({capture:0,house:31,flaggedFrame:0});
});

const targetIni='[Settings]\nGamePackageVersion=Fixture 1.0\nUIMapName=Fixture Twin Yard\nSeed=77';
const targets:TargetBindings={format:'ra2-native-targets-1',map:'Fixture Twin Yard',package:'Fixture 1.0',seed:77,
    houses:[{stock:3,engine:1}],objects:[{stock:66051,engine:2}]};
const enc=(s:string)=>new TextEncoder().encode(s);
const cases=[
    {projection:'target-orders' as const,raw:nativeTargetBytes,ini:targetIni,map:generatedMap,frames:15,house:3,
        plan:(s:any,t:any,m:Uint8Array)=>bindNativeTargets(s,t,targets)},
    {projection:'move-orders' as const,raw:nativeMoveBytes,ini:moveLaunch,map:enc(moveMapText()),frames:180,house:0,
        plan:(s:any,t:any,m:Uint8Array)=>bindNativeMoves(s,t,moveBindings,m)},
    {projection:'attack-orders' as const,raw:nativeAttackBytes,ini:attackLaunch,map:enc(attackMapText()),frames:180,house:0,
        plan:(s:any,t:any,m:Uint8Array)=>bindNativeAttacks(s,t,attackBindings,m)},
    {projection:'stop-orders' as const,raw:nativeMoveStopBytes,ini:stopLaunch,map:enc(stopMapText()),frames:180,house:0,
        plan:(s:any,t:any,m:Uint8Array)=>bindNativeStops(s,t,stopBindings,m)},
];
for(const c of cases)test(c.projection+' rejects actual authored lifecycle change instead of using normal-order-only roster',async()=>{
    const reference=tape(c.raw,c.ini,c.map,c.frames),changed=tape(withDrop(c.raw,c.house),c.ini,c.map,c.frames);
    const s=await readNativeRecording(blob(reference));
    const t=await parse(reference,c.projection),d=await parse(changed,c.projection);
    expect(t.preview).toEqual(d.preview);expect(t.events).toBe(d.events);
    expect(c.plan(s,t,c.map).orders.length).toBeGreaterThan(0);
    expect(()=>c.plan(s,d,c.map)).toThrow('dropped-house');
    expect(()=>c.plan(s,{...t,droppedHouseCount:undefined},c.map)).toThrow('dropped-house');
    expect(()=>c.plan(s,{...t,droppedHouses:undefined},c.map)).toThrow('dropped-house');
    expect(()=>c.plan(s,{...d,droppedHouseCount:0},c.map)).toThrow('dropped-house');
});

test('actual CLI reads a complete local file and reports lifecycle inputs without executing them',async()=>{
    const d=await mkdtemp(join(tmpdir(),'native-drop-'));
    try{
        const path=join(d,'fixture.yrrp');
        const bindings=join(d,'bindings.json'),map=join(d,'map.ini');
        await writeFile(path,tape(withDrop(nativeMoveBytes,0),moveLaunch,enc(moveMapText()),180));
        await writeFile(bindings,JSON.stringify(moveBindings));await writeFile(map,enc(moveMapText()));
        const p=Bun.spawn([process.execPath,'scripts/qualify-cncnet-replay.ts','native-events',path],
            {stdout:'pipe',stderr:'pipe'});
        const [code,out]=await Promise.all([p.exited,new Response(p.stdout).text()]);
        expect(code).toBe(0);
        expect(out).toContain('Frame 0 / house 0 / flagged frame 0');
        expect(out).toContain('1 dropped-house records');
        expect(out).toContain('not implemented in project order rehearsals');
        const plan=Bun.spawn([process.execPath,'scripts/qualify-cncnet-replay.ts','native-move-plan',path,bindings,map],
            {stdout:'pipe',stderr:'pipe'});
        const [blocked,result,error]=await Promise.all([plan.exited,new Response(plan.stdout).text(),new Response(plan.stderr).text()]);
        expect(blocked).toBe(2);expect(result).toBe('');expect(error).toContain('dropped-house lifecycle input');
    }finally{await rm(d,{recursive:true,force:true});}
});

const withSelectionTrigger=(otherwise:Uint8Array,objectId:number)=>{
    if(otherwise[0]<=2 || otherwise[0]>=128 || objectId>127)throw Error('Unexpected writer fixture');
    return Uint8Array.from([2,0,5,2,1,objectId,0,otherwise[0]-2,...otherwise.slice(1)]);
};
for(const c of cases)test(c.projection+' refuses a native selection-trigger even when ordinary projected commands match',async()=>{
    const reference=tape(c.raw,c.ini,c.map,c.frames),changed=tape(withSelectionTrigger(c.raw,73),c.ini,c.map,c.frames);
    const s=await readNativeRecording(blob(reference));
    const t=await parse(reference,c.projection),d=await parse(changed,c.projection);
    expect(t.preview).toEqual(d.preview);expect(t.events).toBe(d.events);
    expect(c.plan(s,t,c.map).orders.length).toBeGreaterThan(0);
    expect(t.selectionTriggerCount).toBe(0);expect(d.selectionTriggerCount).toBe(1);
    expect(()=>c.plan(s,d,c.map)).toThrow('selection-trigger');
    expect(()=>c.plan(s,{...t,selectionTriggerCount:undefined},c.map)).toThrow('selection-trigger');
});
test('CLI refuses a native selection-trigger hidden from normal event count',async()=>{
    const d=await mkdtemp(join(tmpdir(),'native-selection-trigger-'));
    try{
        const path=join(d,'fixture.yrrp'),bindings=join(d,'bindings.json'),map=join(d,'map.ini');
        await writeFile(path,tape(withSelectionTrigger(nativeMoveBytes,73),moveLaunch,enc(moveMapText()),180));
        await writeFile(bindings,JSON.stringify(moveBindings));await writeFile(map,enc(moveMapText()));
        const preview=Bun.spawn([process.execPath,'scripts/qualify-cncnet-replay.ts','native-events',path],
            {stdout:'pipe',stderr:'pipe'});
        const [previewCode,previewOut]=await Promise.all([preview.exited,new Response(preview.stdout).text()]);
        expect(previewCode).toBe(0);expect(previewOut).toContain('1 selection-trigger inputs outside the normal event queue');
        const plan=Bun.spawn([process.execPath,'scripts/qualify-cncnet-replay.ts','native-move-plan',path,bindings,map],
            {stdout:'pipe',stderr:'pipe'});
        const [code,out,error]=await Promise.all([plan.exited,new Response(plan.stdout).text(),new Response(plan.stderr).text()]);
        expect(code).toBe(2);expect(out).toBe('');expect(error).toContain('selection-trigger');
    }finally{await rm(d,{recursive:true,force:true});}
});

test('selection-trigger counts distinguish tag2 and tag5, across all non-strict projections',async()=>{
    // Frame 0: harmless selection and two uint32-ID trigger springs; frame 1: one more.
    const raw=[2,0,2,2,1,73,5,7,2,73,255,255,255,255,15,0,2,0,5,2,1,73,0,0];
    for(const projection of [...projections,'state-hashes'] as Projection[]){
        const result=await parse(data(raw),projection);
        expect(result.selectionTriggerCount).toBe(3);expect(result.events).toBe(0);
    }
});
test('malformed native selection-trigger blocks fail closed without reading past their length',async()=>{
    for(const raw of [[],[0],[129,32],[1],[1,73,0],[1,128,128,128,128,16]])
        for(const projection of [...projections,'state-hashes'] as Projection[])
            await expect(parse(data([2,0,5,raw.length,...raw,0,0]),projection)).rejects.toThrow();
});
