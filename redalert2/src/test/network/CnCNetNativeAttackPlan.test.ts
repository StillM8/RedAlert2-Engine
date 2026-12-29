import { expect,test } from 'bun:test';
import { deflateRawSync } from 'node:zlib';
import { mkdtemp,writeFile,rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { nativeAttackBytes,nativeMoveBytes } from '../../../scripts/fixtures/yr-events';
import { yrRecording } from '../../../scripts/fixtures/yr-recording';
import { readNativeEvents } from '../../network/cncnet/CnCNetNativeEvents';
import { readNativeRecording } from '../../network/cncnet/CnCNetNativeReplay';
import { bindNativeAttacks,encodeBoundAttackActions } from '../../network/cncnet/CnCNetNativeAttackPlan';
import { attackLaunch,attackMapText,attackBindings,playIndependentAttackOracle,playNativeAttackRehearsal } from '../helpers/CnCNetNativeAttackScenario';
const generated=new TextEncoder().encode(attackMapText());
const tape=(raw:Uint8Array=nativeAttackBytes)=>yrRecording(attackLaunch,generated,{frames:180,tail:deflateRawSync(raw)});
const blob=(raw:Uint8Array=nativeAttackBytes)=>new Blob([Uint8Array.from(tape(raw))]);
async function decoded(raw?:Uint8Array) {
    const f=blob(raw),s=await readNativeRecording(f),t=await readNativeEvents(f,undefined,'attack-orders');
    if(s.kind!=='setup'||t.kind!=='timeline')throw new Error('Unexpected fixture version');
    return {s,t};
}
test('upstream-writer ordinary target Attack records match independent fictional RTS action API, damage and actual project turns',async()=>{
    const oracle=playIndependentAttackOracle();
    const {plan,match}=await playNativeAttackRehearsal(blob(),generated);
    expect(plan.otherEvents).toBe(0);
    expect(plan.orders.map(o=>[o.capturedFrame,o.scheduledFrame,o.nativeHouse,o.enginePlayer,o.nativeAttacker,o.engineAttacker,o.nativeTarget,o.engineTarget,o.targetCell.x,o.targetCell.y]))
        .toEqual([[4,6,1,0,66051,6,131844,1,27,22],[44,47,0,1,66051,6,131844,1,27,22],[100,105,0,1,66051,6,131845,2,26,25]]);
    expect(match).toEqual(oracle);expect(match.trace).toHaveLength(181);
    expect(match.checkpoints).toEqual([
        [0,2000,2000,2000,0,20,22,24,19,27,24],[6,2000,2000,2000,0,20,22,24,19,27,24],
        [46,2000,2000,2000,0,20,22,24,19,27,24],[47,2000,2000,2000,0,20,22,24,19,27,24],
        [100,1967,2000,2000,3,20,22,24,19,27,24],[105,1967,2000,2000,3,20,22,24,19,27,24],
        [180,1967,1956,2000,7,20,22,24,19,27,24],
    ]);
    expect(match.trace.slice(0,48).every(r=>r[1]===2000&&r[2]===2000&&r[4]===0)).toBe(true);
    expect(match.trace.slice(0,106).every(r=>r[2]===2000)).toBe(true);
    expect(match.trace.every(r=>r[3]===2000&&r.slice(5).join(',')==='20,22,24,19,27,24')).toBe(true);
    expect(encodeBoundAttackActions(plan.orders[1]).map(a=>[...a.bytes])).toEqual([[6,0,0,0],[2,4,27,0,22,0,0,1,0,0,0]]);
});
test('attack projection requires exact generated map, clean multiplayer setup, complete subset and explicit stationary target/actor roles',async()=>{
    const {s,t}=await decoded();
    expect(t.attackOrderCount).toBe(3);
    expect(()=>bindNativeAttacks(s,t,attackBindings,Uint8Array.of(0))).toThrow('Generated map differs');
    expect(()=>bindNativeAttacks({...s,launch:undefined},t,attackBindings,generated)).toThrow('multiplayer');
    expect(()=>bindNativeAttacks(s,{...t,clean:false},attackBindings,generated)).toThrow('cleanly');
    expect(()=>bindNativeAttacks(s,{...t,preview:t.preview.slice(1)},attackBindings,generated)).toThrow('complete bounded');
    expect(()=>bindNativeAttacks(s,{...t,attackOrderCount:1025},attackBindings,generated)).toThrow('complete bounded');
    expect(()=>bindNativeAttacks(s,t,{...attackBindings,package:'wrong'},generated)).toThrow('package, map or seed');
    expect(()=>bindNativeAttacks(s,t,{...attackBindings,attackers:[{...attackBindings.attackers[0],ordinaryGroundAttacker:false} as any]},generated)).toThrow('unqualified');
    expect(()=>bindNativeAttacks(s,t,{...attackBindings,houses:[attackBindings.houses[0]]},generated)).toThrow('Missing explicit');
    expect(()=>bindNativeAttacks(s,t,{...attackBindings,targets:attackBindings.targets.slice(1)},generated)).toThrow('Missing explicit');
    expect(()=>bindNativeAttacks(s,t,{...attackBindings,targets:[{...attackBindings.targets[0],stationaryGroundTarget:false} as any]},generated)).toThrow('unqualified');
    expect(()=>bindNativeAttacks(s,t,{...attackBindings,targets:[{...attackBindings.targets[0],x:512}]},generated)).toThrow('unqualified');
    expect(()=>bindNativeAttacks(s,t,{...attackBindings,targets:[{...attackBindings.targets[0],engine:6}]},generated)).toThrow('Overlapping');
    expect(()=>bindNativeAttacks(s,t,{...attackBindings,targets:[...attackBindings.targets,attackBindings.targets[0]]},generated)).toThrow('duplicate');
});
test('rejects planned/follow/nonempty destination, cell targets, self and unsupported RTTI, and packed formation Attack',async()=>{
    const {s,t}=await decoded(), first=t.preview[0];
    if(first.action.kind!=='mission')throw new Error('Bad fixture');
    const changed=(change:Record<string,unknown>)=>({...t,preview:[{...first,action:{...first.action,...change}},...t.preview.slice(1)]} as typeof t);
    for(const variant of [{planning:2},{follow:{id:66051,rtti:52}},{destination:{id:22027,rtti:11}}])
        expect(()=>bindNativeAttacks(s,changed(variant),attackBindings,generated)).toThrow('Unsupported native Attack variant');
    for(const variant of [{target:{id:22027,rtti:11}},{target:{id:66051,rtti:52}},{unit:{id:66051,rtti:1}}])
        expect(()=>bindNativeAttacks(s,changed(variant),attackBindings,generated)).toThrow('distinct generic object');
    const form=Uint8Array.from([2,1,0,5,0,0,
        3,2,1,0,52,1,4,3,2,0,52,0,0,0,0,0,0,0,0,0,0,0,0,0,0]);
    const f=await decoded(form);
    expect(f.t.attackOrderCount).toBe(1);
    expect(f.t.preview[0].action.kind).toBe('formation-mission');
    expect(()=>bindNativeAttacks(f.s,f.t,attackBindings,generated)).toThrow('Unsupported native Attack variant');
});
test('dedicated attack collector finds late orders regardless of preview limit and distinguishes Move; over 1024 is inconclusive',async()=>{
    const prefix=Uint8Array.from(Array.from({length:80},()=>[2,1,0,3,0,0,2,0,0,0]).flat());
    const mixed=Buffer.concat([prefix,nativeMoveBytes.subarray(0,-1),nativeAttackBytes]);
    const late=await decoded(mixed);
    expect(late.t.attackOrderCount).toBe(3);expect(late.t.preview).toHaveLength(3);
    expect(bindNativeAttacks(late.s,late.t,attackBindings,generated).otherEvents).toBe(83);
    const moves=await readNativeEvents(blob(mixed),undefined,'move-orders');
    expect(moves.kind==='timeline'&&moves.moveOrderCount).toBe(3);
    const body=[3,2,1,0,52,1,0,4,3,2,0,52,0,0,0,0,0,0,0,0,0,0,0];
    const over=await decoded(Uint8Array.from([...Array.from({length:1025},()=>[2,1,0,4,0,0,...body]).flat(),0]));
    expect(over.t.attackOrderCount).toBe(1025);expect(over.t.preview).toHaveLength(1024);
    expect(()=>bindNativeAttacks(over.s,over.t,attackBindings,generated)).toThrow('complete bounded');
});
test('native-attack-plan CLI emits complete isolated selection/attack pairs; changed map yields no partial plan',async()=>{
    const root=await mkdtemp(join(tmpdir(),'ra2-native-attack-'));
    try{
        const paths=['fixture.yrrp','bindings.json','spawnmap.ini'].map(x=>join(root,x));
        await Promise.all([writeFile(paths[0],tape()),writeFile(paths[1],JSON.stringify(attackBindings)),writeFile(paths[2],generated)]);
        const run=async()=>{
            const p=Bun.spawn([process.execPath,new URL('../../../scripts/qualify-cncnet-replay.ts',import.meta.url).pathname,'native-attack-plan',...paths],{stdout:'pipe',stderr:'pipe'});
            return {code:await p.exited,out:await new Response(p.stdout).text(),err:await new Response(p.stderr).text()};
        };
        const yes=await run();expect(yes.code).toBe(0);
        const parsed=JSON.parse(yes.out);expect(parsed.orders).toHaveLength(3);
        expect(parsed.orders[1].engineActions).toEqual([
            {engineAction:8,enginePlayer:1,engineBytes:[6,0,0,0]},
            {engineAction:9,enginePlayer:1,engineBytes:[2,4,27,0,22,0,0,1,0,0,0]},
        ]);
        await writeFile(paths[2],'changed');
        const bad=await run();expect(bad.code).toBe(2);expect(bad.out).toBe('');expect(bad.err).toContain('Generated map differs');
    }finally{await rm(root,{recursive:true,force:true});}
},15000);
