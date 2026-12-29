import { expect,test } from 'bun:test';
import { deflateRawSync } from 'node:zlib';
import { mkdtemp,writeFile,rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { nativeMoveStopBytes,nativeAttackBytes } from '../../../scripts/fixtures/yr-events';
import { yrRecording } from '../../../scripts/fixtures/yr-recording';
import { readNativeEvents } from '../../network/cncnet/CnCNetNativeEvents';
import { readNativeRecording } from '../../network/cncnet/CnCNetNativeReplay';
import { bindNativeStops,encodeBoundStopActions } from '../../network/cncnet/CnCNetNativeStopPlan';
import { stopLaunch,stopMapText,stopBindings,playIndependentStopOracle,playNativeStopRehearsal } from '../helpers/CnCNetNativeStopScenario';
const generated=new TextEncoder().encode(stopMapText());
const tape=(raw:Uint8Array=nativeMoveStopBytes)=>yrRecording(stopLaunch,generated,{frames:180,tail:deflateRawSync(raw)});
const blob=(raw:Uint8Array=nativeMoveStopBytes)=>new Blob([Uint8Array.from(tape(raw))]);
async function decoded(raw?:Uint8Array) {
    const f=blob(raw),s=await readNativeRecording(f),t=await readNativeEvents(f,undefined,'stop-orders');
    if(s.kind!=='setup'||t.kind!=='timeline')throw new Error('Unexpected fixture version');
    return {s,t};
}
test('upstream Move/Stop recording reaches real movement task cancellation, matches independent ordinary project control',async()=>{
    const oracle=playIndependentStopOracle();
    const {stopPlan,movePlan,match}=await playNativeStopRehearsal(blob(),generated);
    expect(stopPlan.otherEvents).toBe(2);expect(movePlan.otherEvents).toBe(3);
    expect(stopPlan.orders.map(o=>[o.capturedFrame,o.scheduledFrame,o.nativeHouse,o.enginePlayer,o.nativeObject,o.engineObject]))
        .toEqual([[8,9,1,0,66051,1],[17,18,0,1,66051,1],[108,109,1,0,66051,1]]);
    expect(movePlan.orders.map(o=>[o.capturedFrame,o.scheduledFrame,o.destination.x,o.destination.y])).toEqual([[4,6,29,25],[100,105,22,20]]);
    expect(match).toEqual(oracle);expect(match.payloads).toHaveLength(10);
    expect(match.trace).toHaveLength(181);
    expect(match.checkpoints).toEqual([
        [0,20,22,0,0,24,22,26,24],[6,20,22,0,0,24,22,26,24],
        [9,20,22,1,1,24,22,26,24],[10,20,22,1,1,24,22,26,24],
        [17,20,22,1,1,24,22,26,24],[18,20,22,1,1,24,22,26,24],
        [19,20,22,0,1,24,22,26,24],[40,21,23,0,0,24,22,26,24],
        [100,21,23,0,0,24,22,26,24],[105,21,23,0,0,24,22,26,24],
        [109,21,23,1,1,24,22,26,24],[110,21,22,1,1,24,22,26,24],
        [180,22,20,0,0,24,22,26,24],
    ]);
    // Wrong-owner Stop does not cancel active path; right-owner Stop removes
    // its active movement task, allows an in-progress tile step to finish,
    // then holds the intermediate cell until an explicit later Move.
    expect(match.trace.slice(9,19).every(r=>r[3]===1)).toBe(true);
    expect(match.trace.slice(40,106).every(r=>r[1]===21&&r[2]===23&&r[3]===0&&r[4]===0)).toBe(true);
    expect(match.trace.slice(109,111).every(r=>r[3]===1)).toBe(true);
    expect(match.trace.every(r=>r.slice(5).join(',')==='24,22,26,24')).toBe(true);
    expect(encodeBoundStopActions(stopPlan.orders[1]).map(a=>[...a.bytes])).toEqual([[1,0,0,0],[11,0]]);
});
test('Stop projection requires complete subset, verified multiplayer setup, exact map and explicit ordinary ground role',async()=>{
    const {s,t}=await decoded();
    expect(t.stopOrderCount).toBe(3);
    expect(()=>bindNativeStops(s,t,stopBindings,Uint8Array.of(0))).toThrow('Generated map differs');
    expect(()=>bindNativeStops({...s,launch:undefined},t,stopBindings,generated)).toThrow('multiplayer');
    expect(()=>bindNativeStops(s,{...t,clean:false},stopBindings,generated)).toThrow('cleanly');
    expect(()=>bindNativeStops(s,{...t,preview:t.preview.slice(1)},stopBindings,generated)).toThrow('complete bounded');
    expect(()=>bindNativeStops(s,{...t,stopOrderCount:1025},stopBindings,generated)).toThrow('complete bounded');
    expect(()=>bindNativeStops(s,t,{...stopBindings,seed:78},generated)).toThrow('package, map or seed');
    expect(()=>bindNativeStops(s,t,{...stopBindings,houses:[stopBindings.houses[0]]},generated)).toThrow('Missing explicit');
    expect(()=>bindNativeStops(s,t,{...stopBindings,objects:[{...stopBindings.objects[0],ordinaryGroundMover:false} as any]},generated)).toThrow('unqualified');
    expect(()=>bindNativeStops(s,t,{...stopBindings,objects:[...stopBindings.objects,stopBindings.objects[0]]},generated)).toThrow('duplicate');
});
test('rejects nonempty target/destination/follow, planned and formation Stop, unsupported RTTI; native IDLE is not guessed',async()=>{
    const {s,t}=await decoded(),first=t.preview[0];
    if(first.action.kind!=='mission')throw new Error('Bad fixture');
    const changed=(change:Record<string,unknown>)=>({...t,preview:[{...first,action:{...first.action,...change}},...t.preview.slice(1)]} as typeof t);
    for(const f of [{planning:1},{target:{id:66051,rtti:52}},{destination:{id:25029,rtti:11}},{follow:{id:66051,rtti:52}}])
        expect(()=>bindNativeStops(s,changed(f),stopBindings,generated)).toThrow('Unsupported native Stop variant');
    expect(()=>bindNativeStops(s,changed({unit:{id:66051,rtti:1}}),stopBindings,generated)).toThrow('generic object');
    const formation=Uint8Array.from([2,1,0,5,0,0,3,2,1,0,52,13,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]);
    const f=await decoded(formation);
    expect(f.t.stopOrderCount).toBe(1);
    expect(()=>bindNativeStops(f.s,f.t,stopBindings,generated)).toThrow('Unsupported native Stop variant');
    const idle=await decoded(Uint8Array.from([2,1,0,6,0,0,3,2,1,0,52,0]));
    expect(idle.t.stopOrderCount).toBe(0);
    expect(()=>bindNativeStops(idle.s,idle.t,stopBindings,generated)).toThrow('complete bounded');
});
test('complete Stop collector ignores ordinary preview saturation and other mission types; more than 1024 is inconclusive',async()=>{
    const pre=Uint8Array.from(Array.from({length:80},()=>[2,1,0,3,0,0,2,0,0,0]).flat());
    const mixed=Buffer.concat([pre,nativeAttackBytes.subarray(0,-1),nativeMoveStopBytes]);
    const late=await decoded(mixed);
    expect(late.t.stopOrderCount).toBe(3);expect(late.t.preview).toHaveLength(3);
    expect(bindNativeStops(late.s,late.t,stopBindings,generated).otherEvents).toBe(85);
    const move=await readNativeEvents(blob(mixed),undefined,'move-orders'),attack=await readNativeEvents(blob(mixed),undefined,'attack-orders');
    expect(move.kind==='timeline'&&move.moveOrderCount).toBe(2);
    expect(attack.kind==='timeline'&&attack.attackOrderCount).toBe(3);
    const body=[3,2,1,0,52,13,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
    const over=await decoded(Uint8Array.from([...Array.from({length:1025},()=>[2,1,0,4,0,0,...body]).flat(),0]));
    expect(over.t.stopOrderCount).toBe(1025);expect(over.t.preview).toHaveLength(1024);
    expect(()=>bindNativeStops(over.s,over.t,stopBindings,generated)).toThrow('complete bounded');
});
test('native-stop-plan CLI emits explicit singleton Stop action pairs; mismatched map returns no partial output',async()=>{
    const root=await mkdtemp(join(tmpdir(),'ra2-native-stop-'));
    try{
        const paths=['fixture.yrrp','bindings.json','spawnmap.ini'].map(x=>join(root,x));
        await Promise.all([writeFile(paths[0],tape()),writeFile(paths[1],JSON.stringify(stopBindings)),writeFile(paths[2],generated)]);
        const run=async()=>{
            const p=Bun.spawn([process.execPath,new URL('../../../scripts/qualify-cncnet-replay.ts',import.meta.url).pathname,'native-stop-plan',...paths],{stdout:'pipe',stderr:'pipe'});
            return {code:await p.exited,out:await new Response(p.stdout).text(),err:await new Response(p.stderr).text()};
        };
        const yes=await run();expect(yes.code).toBe(0);
        const parsed=JSON.parse(yes.out);expect(parsed.orders).toHaveLength(3);expect(parsed.otherEvents).toBe(2);
        expect(parsed.orders[1].engineActions).toEqual([
            {engineAction:8,enginePlayer:1,engineBytes:[1,0,0,0]},
            {engineAction:9,enginePlayer:1,engineBytes:[11,0]},
        ]);
        await writeFile(paths[2],'changed');
        const bad=await run();expect(bad.code).toBe(2);expect(bad.out).toBe('');expect(bad.err).toContain('Generated map differs');
    }finally{await rm(root,{recursive:true,force:true});}
},15000);
