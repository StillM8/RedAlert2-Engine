import { expect,test } from 'bun:test';
import { deflateRawSync } from 'node:zlib';
import { mkdtemp,writeFile,rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { nativeMoveBytes } from '../../../scripts/fixtures/yr-events';
import { yrRecording } from '../../../scripts/fixtures/yr-recording';
import { readNativeEvents } from '../../network/cncnet/CnCNetNativeEvents';
import { readNativeRecording } from '../../network/cncnet/CnCNetNativeReplay';
import { bindNativeMoves,encodeBoundMoveActions } from '../../network/cncnet/CnCNetNativeMovePlan';
import { moveLaunch,moveMapText,moveBindings,playIndependentMoveOracle,playNativeMoveRehearsal } from '../helpers/CnCNetNativeMoveScenario';
const generated=new TextEncoder().encode(moveMapText());
const tape=(raw:Uint8Array=nativeMoveBytes,clean=true,ini=moveLaunch)=>
    yrRecording(ini,generated,{frames:180,clean,tail:deflateRawSync(raw)});
const blob=(raw:Uint8Array=nativeMoveBytes,clean=true,ini=moveLaunch)=>new Blob([Uint8Array.from(tape(raw,clean,ini))]);
async function decoded(raw?:Uint8Array) {
    const f=blob(raw),s=await readNativeRecording(f),t=await readNativeEvents(f,undefined,'move-orders');
    if(s.kind!=='setup'||t.kind!=='timeline')throw new Error('Unexpected fixture version');
    return {s,t};
}
test('pinned writer ordinary move recording reaches real action factories and map movement, matches independent full project trace',async()=>{
    const oracle=playIndependentMoveOracle();
    const {plan,match}=await playNativeMoveRehearsal(blob(),generated);
    expect(plan.otherEvents).toBe(0);
    expect(plan.orders.map(o=>[o.capturedFrame,o.scheduledFrame,o.nativeHouse,o.enginePlayer,o.nativeObject,o.engineObject,o.nativeCell,o.destination.x,o.destination.y]))
        .toEqual([[4,6,0,1,66051,1,21021,21,21],[44,47,1,0,66051,1,23023,23,23],[100,105,0,1,66051,1,20022,22,20]]);
    expect(match).toEqual(oracle);
    expect(match.trace).toHaveLength(181);
    expect(match.checkpoints).toEqual([
        [0,20,22,24,22,26,24],[6,20,22,24,22,26,24],[46,21,21,24,22,26,24],
        [47,21,21,24,22,26,24],[100,21,21,24,22,26,24],[105,21,21,24,22,26,24],[180,22,20,24,22,26,24],
    ]);
    expect(match.trace.every(row=>row.slice(3).join(',')==='24,22,26,24')).toBe(true);
    expect(match.trace.slice(46,106).every(row=>row[1]===21&&row[2]===21)).toBe(true);
    expect(encodeBoundMoveActions(plan.orders[0]).map(a=>Array.from(a.bytes))).toEqual([[1,0,0,0],[0,5,21,0,21,0,0,0,0,0,0,1]]);
});
test('requires complete move-specific view, exact map, clean multiplayer setup, matching package and explicit ground identities',async()=>{
    const {s,t}=await decoded();
    expect(t.moveOrderCount).toBe(3);
    expect(()=>bindNativeMoves(s,t,moveBindings,Uint8Array.of(0))).toThrow('Generated map differs');
    expect(()=>bindNativeMoves({...s,launch:undefined},t,moveBindings,generated)).toThrow('multiplayer');
    expect(()=>bindNativeMoves(s,{...t,clean:false},moveBindings,generated)).toThrow('cleanly');
    expect(()=>bindNativeMoves(s,{...t,preview:t.preview.slice(1)},moveBindings,generated)).toThrow('complete bounded');
    expect(()=>bindNativeMoves(s,{...t,moveOrderCount:1025},moveBindings,generated)).toThrow('complete bounded');
    expect(()=>bindNativeMoves(s,t,{...moveBindings,seed:78},generated)).toThrow('package, map or seed');
    expect(()=>bindNativeMoves(s,t,{...moveBindings,objects:[{stock:66051,engine:1,ordinaryGroundMover:false} as any]},generated)).toThrow('unqualified move identity');
    expect(()=>bindNativeMoves(s,t,{...moveBindings,houses:[moveBindings.houses[0]]},generated)).toThrow('Missing explicit house');
    expect(()=>bindNativeMoves(s,t,{...moveBindings,groundCells:moveBindings.groundCells.slice(1)},generated)).toThrow('Missing independently verified ground destination');
    expect(()=>bindNativeMoves(s,t,{...moveBindings,groundCells:[...moveBindings.groundCells,moveBindings.groundCells[0]]},generated)).toThrow('duplicate');
    expect(()=>bindNativeMoves(s,t,{...moveBindings,objects:[...moveBindings.objects,{stock:123,engine:1,ordinaryGroundMover:true}]},generated)).toThrow('duplicate');
});
test('native Move rejects planning, follow, object targets, unsupported RTTI, out-of-bounds cell and formation variants',async()=>{
    const {s,t}=await decoded();
    const first=t.preview[0];
    if(first.action.kind!=='mission')throw new Error('Bad writer fixture');
    const changed=(change:Record<string,unknown>)=>({...t,preview:[{...first,action:{...first.action,...change}},...t.preview.slice(1)]} as typeof t);
    for(const alteration of [{planning:1},{follow:{id:66051,rtti:52}},{target:{id:21021,rtti:11}}])
        expect(()=>bindNativeMoves(s,changed(alteration),moveBindings,generated)).toThrow('Unsupported native Move variant');
    for(const alteration of [{unit:{id:66051,rtti:1}},{destination:{id:66051,rtti:52}}])
        expect(()=>bindNativeMoves(s,changed(alteration),moveBindings,generated)).toThrow('generic object');
    for(const id of [999,512000,-1,123799])
        expect(()=>bindNativeMoves(s,changed({destination:{id,rtti:11}}),moveBindings,generated)).toThrow('bounded map cell');
    // Separately authored packed formation Move (event 5 has no gap or planning byte).
    const formation=Uint8Array.from([2,1,0,5,0,0,
        3,2,1,0,52,2,0,0,0,0,0,0x1d,0x52,0,0,11,0,0,0,0,0,0,0,0,0]);
    const f=await decoded(formation);
    expect(f.t.moveOrderCount).toBe(1);
    expect(f.t.preview[0].action.kind).toBe('formation-mission');
    expect(()=>bindNativeMoves(f.s,f.t,moveBindings,generated)).toThrow('Unsupported native Move variant');
});
test('move collection is independent of ordinary preview saturation and fails closed above 1024 move commands',async()=>{
    const pre=Uint8Array.from(Array.from({length:80},()=>[2,1,0,3,0,0,2,0,0,0]).flat());
    const late=await decoded(Buffer.concat([pre,nativeMoveBytes]));
    expect(late.t.moveOrderCount).toBe(3);expect(late.t.preview).toHaveLength(3);
    expect(bindNativeMoves(late.s,late.t,moveBindings,generated).otherEvents).toBe(80);
    const body=[3,2,1,0,52,2,0,0,0,0,0,0,0x1d,0x52,0,0,11,0,0,0,0,0,0];
    const tooMany=Uint8Array.from([...Array.from({length:1025},()=>[2,1,0,4,0,0,...body]).flat(),0]);
    const over=await decoded(tooMany);
    expect(over.t.moveOrderCount).toBe(1025);expect(over.t.preview).toHaveLength(1024);
    expect(()=>bindNativeMoves(over.s,over.t,moveBindings,generated)).toThrow('complete bounded');
});
test('native-move-plan CLI verifies exact generated map and emits isolated action pairs, no partial plan on failure',async()=>{
    const root=await mkdtemp(join(tmpdir(),'ra2-native-move-'));
    try {
        const paths=['fixture.yrrp','bindings.json','spawnmap.ini'].map(x=>join(root,x));
        await Promise.all([writeFile(paths[0],tape()),writeFile(paths[1],JSON.stringify(moveBindings)),writeFile(paths[2],generated)]);
        const run=async()=>{
            const p=Bun.spawn([process.execPath,new URL('../../../scripts/qualify-cncnet-replay.ts',import.meta.url).pathname,'native-move-plan',...paths],{stdout:'pipe',stderr:'pipe'});
            return {code:await p.exited,out:await new Response(p.stdout).text(),err:await new Response(p.stderr).text()};
        };
        const yes=await run();expect(yes.code).toBe(0);
        const parsed=JSON.parse(yes.out);expect(parsed.orders).toHaveLength(3);
        expect(parsed.orders[0].engineActions).toEqual([
            {engineAction:8,enginePlayer:1,engineBytes:[1,0,0,0]},
            {engineAction:9,enginePlayer:1,engineBytes:[0,5,21,0,21,0,0,0,0,0,0,1]},
        ]);
        await writeFile(paths[2],'changed');
        const bad=await run();expect(bad.code).toBe(2);expect(bad.out).toBe('');expect(bad.err).toContain('Generated map differs');
    }finally{await rm(root,{recursive:true,force:true});}
},15000);
