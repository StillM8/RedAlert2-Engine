import {expect,test} from 'bun:test';
import {deflateRawSync} from 'node:zlib';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {yrRecording,withAuthoredFrameZeroSpeed} from '../../../scripts/fixtures/yr-recording';
import {productionPlaceBytes,productionControlBytes,productionSelectionTriggerBytes} from '../../../scripts/fixtures/yr-production-events';
import {readNativeRecording} from '@/network/cncnet/CnCNetNativeReplay';
import {readNativeEvents} from '@/network/cncnet/CnCNetNativeEvents';
import {bindNativeProduction,prepareNativeProductionRehearsal,type ProductionBindings} from '@/network/cncnet/CnCNetNativeProductionPlan';
import {fixtureBindings,generated,launch,makeWorld,runLan,runCold} from '../helpers/CnCNetNativeProductionScenario';
import {ActionType} from '@/game/action/ActionType';
import {QueueStatus} from '@/game/player/production/ProductionQueue';

function tape(raw:Uint8Array,frames=179,clean=true){
 const b=yrRecording(launch,generated(),{frames,speed:5,clean,tail:deflateRawSync(raw)});
 b.writeInt32LE(77,20);return b;
}
async function decoded(raw=productionPlaceBytes,frames=179,clean=true){
 const f=new Blob([Uint8Array.from(tape(raw,frames,clean))]);
 const s=await readNativeRecording(f),t=await readNativeEvents(f,undefined,'production-orders');
 if(s.kind!=='setup'||t.kind!=='timeline')throw Error('Unexpected reference version.');
 return {s,t};
}
const i32=(n:number)=>[n&255,n>>>8&255,n>>>16&255,n>>>24&255];
const i16=(n:number)=>i32(n).slice(0,2);
const event=(type:number,who=3,z=0,body=type===14?[...i32(7),...i32(42),...i32(0)]:[...i32(7),...i32(42),...i32(0),...i16(19),...i16(22)])=>[type,who,z,...body];
const record=(events:number[][],blocks:number[][]=[])=>[2,events.length,...blocks.flat(),0,...events.flat()];
const raw=(...records:number[][])=>Uint8Array.from([...records.flat(),0]);
const copy=():ProductionBindings=>structuredClone(fixtureBindings);

for(const controls of [false,true])test('actual native-format production projection replays real paid hold/place through ordinary project LAN and cold replay: '+controls,async()=>{
 const {s,t}=await decoded(withAuthoredFrameZeroSpeed(controls?productionControlBytes:productionPlaceBytes)),oracle=runLan(controls);
 let plans:ReturnType<typeof prepareNativeProductionRehearsal>|undefined;
 const actual=runLan(controls,game=>{
  const hash=game.getHash();
  plans=prepareNativeProductionRehearsal(s,t,fixtureBindings,generated(),game);
  expect(game.currentTick).toBe(0);expect(game.getHash()).toBe(hash);
  return plans.actions.map(a=>({tick:a.scheduledFrame,enginePlayer:a.player,type:a.type,bytes:a.bytes}));
 });
 const p=plans!;
 expect(p.plan.orders).toHaveLength(controls?5:2);
 expect(p.plan.orders[0]).toEqual({kind:'produce-structure',capturedFrame:10,scheduledFrame:10,nativeRtti:7,nativeHeap:42,nativeHouse:3,engineIndex:1,name:'PLANT',enginePlayer:1,playerName:'Blue'});
 expect(p.plan.orders.at(-1)).toMatchObject({kind:'place-structure',capturedFrame:120,scheduledFrame:120,cell:{x:19,y:22}});
 expect(actual.records).toEqual(oracle.records);expect(actual.trace).toEqual(oracle.trace);
 expect(runCold(actual.encoded)).toEqual(oracle.trace);expect(actual.trace).toHaveLength(181);
 const held=actual.trace[100],before=actual.trace[120],after=actual.trace[180];
 expect(held.players[1].queue.status).toBe(QueueStatus.Ready);expect(held.players[1].queue).toEqual(before.players[1].queue);
 expect(before.players[1].credits).toBe(880);expect(before.players[1].plants).toEqual([]);
 expect(after.players[1].credits).toBe(880);expect(after.players[1].plants).toMatchObject([{id:5,owner:'Blue',price:120,cell:[19,22],hp:200}]);
 expect(after.players[0].credits).toBe(1000);expect(after.players[0].plants).toEqual([]);expect(after.nextId).toBe(before.nextId+1);
 expect(after.placements).toEqual([{tick:120,id:5,player:'Blue',price:120,cell:[19,22]}]);
 expect(after.rejections.map((r:any)=>[r.tick,r.player,r.cell])).toEqual(controls?[[11,'Blue',[19,22]],[80,'Amber',[19,22]],[90,'Blue',[20,22]]]:[]);
 console.log('CNCPROD-ACTUAL',JSON.stringify({controls,orders:p.plan.orders,records:actual.records,held:held.players[1].queue,placements:after.placements,rejections:after.rejections,observations:actual.trace.length,cold:true}));
},20000);


test('strict production admits exactly the redundant native frame-zero header speed and preserves the complete plan',async()=>{
 const old=await decoded(productionPlaceBytes);
 const startup=await decoded(withAuthoredFrameZeroSpeed(productionPlaceBytes));
 expect(startup.t).toEqual(old.t);
 expect(bindNativeProduction(startup.s,startup.t,fixtureBindings,generated())).toEqual(
  bindNativeProduction(old.s,old.t,fixtureBindings,generated()));
 // Source header speed is native index 0..6. No conversion is made here.
 for(let speed=0;speed<=6;speed++){
  const b=tape(raw(record([event(14)],[[4,1,speed]])),0);b.writeUInt32LE(speed,1040);
  const t=await readNativeEvents(new Blob([Uint8Array.from(b)]),undefined,'production-orders');
  expect(t).toMatchObject({kind:'timeline',firstFrame:0,productionOrderCount:1,otherEvents:0});
 }
 for(const blocks of [[[4,0]],[[4,2,5,0]],[[4,1,4]],[[4,1,7]],[[4,1,5],[4,1,5]]])
  await expect(decoded(raw(record([event(14)],blocks)),0)).rejects.toThrow();
 for(const bytes of [
  raw(record([event(14)]),record([event(11)],[[4,1,5]])),
  raw(record([event(14)],[[4,1,5]]),record([event(11)],[[4,1,5]])),
  Uint8Array.of(4,...record([event(14)],[[4,1,5]]).slice(1),0) // first record frame1, not frame0
 ]) await expect(decoded(bytes,1)).rejects.toThrow('Unsupported production replay block 4');
 for(const speed of [7,0xffffffff]){
  const bad=tape(raw(record([event(14)],[[4,1,7]])),0);bad.writeUInt32LE(speed,1040);
  await expect(readNativeEvents(new Blob([Uint8Array.from(bad)]),undefined,'production-orders')).rejects.toThrow();
 }
});

test('strict production collector is bounded independently of the ordinary preview and refuses mixed/same-frame/nonzero-delta events',async()=>{
 const many=await decoded(raw(...Array.from({length:1024},()=>record([event(14)]))),1023);
 expect(many.t.productionOrderCount).toBe(1024);expect(many.t.preview).toHaveLength(1024);
 expect(bindNativeProduction(many.s,many.t,fixtureBindings,generated()).orders).toHaveLength(1024);
 await expect(decoded(raw(...Array.from({length:1025},()=>record([event(14)]))),1024)).rejects.toThrow('1024');
 await expect(decoded(raw(record([event(14),event(11)])),0)).rejects.toThrow('at most one');
 for(const type of [0,4,15,16,22,28,49,96])
  await expect(decoded(raw(record([event(14)]),record([event(type,3,0,[])])),1)).rejects.toThrow('Unsupported mixed');
 for(const z of [1,2])
  await expect(decoded(raw(record([event(14,3,z)])),0)).rejects.toThrow('zero-delta');
});

test('strict production collector refuses unknown, selection-trigger, side-channel, changing speed and dropped-house frame blocks; validates known observations',async()=>{
 for(const block of [[3,1,0],[4,1,4],[5,2,1,7],[5,1,0],[9,3,1,3,0],[9,1,0],[200,1,0]])
  await expect(decoded(raw(record([event(14)],[block])),0)).rejects.toThrow('Unsupported production replay block');
 const blockSet=[[1,2,0,0],[2,1,0],[6,85,1,...Array(84).fill(0)],
  [7,13,1,...Array(12).fill(0)],[8,36,...Array(36).fill(0)],[8,36,...Array(36).fill(0)],[10,1,3]];
 const {s,t}=await decoded(raw(record([event(14)],blockSet)),0);
 expect(bindNativeProduction(s,t,fixtureBindings,generated()).orders).toHaveLength(1);
 for(const blocks of [[[1,1,0]],[[2,2,2,0]],[[5,1,0]],[[6,1,0]],[[7,1,0]],[[8,1,0]],[[10,1,4]],[[2,1,0],[2,1,0]]])
  await expect(decoded(raw(record([event(14)],blocks)),0)).rejects.toThrow();
});

test('actual pinned writer tag5 carries unsupported simulation trigger input, not mere selection; ordinary inspection unchanged',async()=>{
 const f=new Blob([Uint8Array.from(tape(productionSelectionTriggerBytes))]);
 const ordinary=await readNativeEvents(f);
 if(ordinary.kind!=='timeline')throw Error('Unexpected reference version.');
 expect(ordinary).toMatchObject({firstFrame:0,lastFrame:179,clean:true,events:2,decodedOrders:2,otherEvents:0});
 expect(ordinary.preview.map(e=>[e.capture,e.type,e.house])).toEqual([[10,14,3],[120,11,3]]);
 const normal=await decoded(productionPlaceBytes);
 expect(normal.t.productionOrderCount).toBe(2);
 // The capture has already seen the first Produce, but may not return a partial plan.
 await expect(readNativeEvents(f,undefined,'production-orders')).rejects.toThrow('Unsupported production replay block 5');
});

test('fully decoded ordinary land type, nonnegative cell and explicit binding required; naval, nonordinary RTTI and unbound IDs rejected',async()=>{
 for(const [type,body] of [
  [14,[...i32(40),...i32(42),...i32(0)]],
  [14,[...i32(7),...i32(42),...i32(-1)]],
  [14,[...i32(7),...i32(-1),...i32(0)]],
  [14,[...i32(7),...i32(41),...i32(0)]],
  [11,[...i32(7),...i32(42),...i32(0),...i16(-1),...i16(22)]],
  [11,[...i32(7),...i32(42),...i32(0),...i16(512),...i16(22)]],
  [11,[...i32(7),...i32(42),...i32(0),...i16(21),...i16(22)]]
 ] as [number,number[]][]){
  const {s,t}=await decoded(raw(record([event(type,3,0,body)])),0);
  expect(()=>bindNativeProduction(s,t,fixtureBindings,generated())).toThrow();
 }
 const {s,t}=await decoded(raw(record([event(14,7)])),0);
 expect(()=>bindNativeProduction(s,t,fixtureBindings,generated())).toThrow('Missing exact');
});

test('fail closed incomplete/unclean/startup/map/roster and ambiguous manifest',async()=>{
 const {s,t}=await decoded();
 const bind=(b:ProductionBindings=copy(),setup=s,timeline=t,map=generated())=>bindNativeProduction(setup,timeline,b,map);
 expect(()=>bind(copy(),s,t,Uint8Array.of(0))).toThrow('Generated map differs');
 expect(()=>bind(copy(),{...s,closedCleanly:false})).toThrow('cleanly');
 expect(()=>bind(copy(),{...s,recordedStart:undefined})).toThrow('startup');
 expect(()=>bind(copy(),{...s,launch:{...s.launch!,aiCount:1}})).toThrow('human house');
 expect(()=>bind(copy(),{...s,launch:{...s.launch!,players:s.launch!.players.map((p,i)=>({...p,spectator:i===0}))}})).toThrow('human house');
 expect(()=>bind(copy(),{...s,scenarioKind:'campaign'})).toThrow('multiplayer');
 expect(()=>bind(copy(),{...s,frames:178})).toThrow('coverage');
 expect(()=>bind(copy(),s,{...t,productionOrderCount:undefined})).toThrow('complete bounded');
 expect(()=>bind(copy(),s,{...t,preview:t.preview.slice(1)})).toThrow('complete bounded');
 expect(()=>bind(copy(),s,{...t,droppedHouseCount:1})).toThrow('dropped-house');
 const base=copy(),table=Array.from(base.recordedStart.randomizerTable);table[249]=1;
 for(const b of [{...base,recordedStart:{...base.recordedStart,randomizerTable:table}},
  {...base,recordedStart:{...base.recordedStart,uniqueIdCounter:1}},
  {...base,recordedStart:{...base.recordedStart,gameSpeed:3}}])
  expect(()=>bind(b)).toThrow('startup');
 for(const b of [
  {...base,houses:[base.houses[0],{...base.houses[1],stock:3}]},
  {...base,houses:[base.houses[0],{...base.houses[1],engine:1}]},
  {...base,houses:[base.houses[0],{...base.houses[1],name:'blue'}]},
  {...base,types:[...base.types,{...base.types[0],nativeHeap:43}]},
  {...base,types:[...base.types,{...base.types[0],nativeHeap:43,engineIndex:2,name:'plant'}]},
  {...base,cells:[...base.cells,base.cells[0]]}
 ] as ProductionBindings[])expect(()=>bind(b)).toThrow();
});

test('actual loaded world independently rechecks names, indices, roster and ground before exposing bytes, with no mutation',async()=>{
 const {s,t}=await decoded(),w=makeWorld();
 try{
  const before=w.observe(),b=copy();
  const invoke=(binding:ProductionBindings,timeline=t,setup=s)=>prepareNativeProductionRehearsal(setup,timeline,binding,generated(),w.game);
  expect(()=>invoke({...b,houses:b.houses.map(h=>({...h,engine:1-h.engine}))})).toThrow('house identity');
  expect(()=>invoke({...b,types:[{...b.types[0],engineIndex:0}]})).toThrow('type differs');
  expect(()=>invoke({...b,types:[{...b.types[0],name:'DEPOT',engineIndex:0}]})).toThrow('not an ordinary');
  const bad=await decoded(raw(record([event(11,3,0,[...i32(7),...i32(42),...i32(0),...i16(511),...i16(511)])])),0);
  expect(()=>invoke({...b,cells:[{x:511,y:511,ordinaryGround:true}]},bad.t,bad.s)).toThrow('not ordinary ground');
  expect(w.observe()).toEqual(before);
 }finally{w.game.dispose()}
});

test('read-only CLI emits complete bound plan and no project bytes, and fails closed on mixed events or mismatched map without partial output',async()=>{
 const root=await mkdtemp(join(tmpdir(),'cnc-native-production-'));
 try{
  const paths=['fixture.yrrp','bindings.json','spawnmap.ini'].map(p=>join(root,p));
  await Promise.all([writeFile(paths[0],tape(withAuthoredFrameZeroSpeed(productionPlaceBytes))),writeFile(paths[1],JSON.stringify(fixtureBindings)),writeFile(paths[2],generated())]);
  const run=async()=>{
   const p=Bun.spawn([process.execPath,new URL('../../../scripts/qualify-cncnet-replay.ts',import.meta.url).pathname,'native-production-plan',...paths],{stdout:'pipe',stderr:'pipe'});
   const [out,err,exit]=await Promise.all([new Response(p.stdout).text(),new Response(p.stderr).text(),p.exited]);return {out,err,exit};
  };
  const yes=await run();expect(yes.exit).toBe(0);const parsed=JSON.parse(yes.out);
  const inspect=async()=>{
   const p=Bun.spawn([process.execPath,new URL('../../../scripts/qualify-cncnet-replay.ts',import.meta.url).pathname,'native-events',paths[0]],{stdout:'pipe',stderr:'pipe'});
   const [out,err,exit]=await Promise.all([new Response(p.stdout).text(),new Response(p.stderr).text(),p.exited]);
   expect(exit).toBe(0);expect(err).toBe('');return out;
  };
  const startupInspection=await inspect();
  await writeFile(paths[0],tape(productionPlaceBytes));
  expect(await inspect()).toEqual(startupInspection);
  expect(startupInspection).toContain('Frame 10 / scheduled 10 / house 3: Produce');
  await writeFile(paths[0],tape(withAuthoredFrameZeroSpeed(productionPlaceBytes)));
  expect(parsed.orders).toHaveLength(2);expect(parsed.orders[1]).toMatchObject({name:'PLANT',engineIndex:1,nativeHeap:42,cell:{x:19,y:22}});
  expect(yes.out).not.toContain('engineBytes');
  await writeFile(paths[2],'changed');
  const invalidMap=await run();expect(invalidMap.exit).toBe(2);expect(invalidMap.out).toBe('');expect(invalidMap.err).toContain('Generated map differs');
  await writeFile(paths[2],generated());await writeFile(paths[0],tape(raw(record([event(14)]),record([event(15)])),1));
  const mixed=await run();expect(mixed.exit).toBe(2);expect(mixed.out).toBe('');expect(mixed.err).toContain('Unsupported mixed production');
  await writeFile(paths[0],tape(withAuthoredFrameZeroSpeed(productionPlaceBytes,4)));
  const speed=await run();expect(speed.exit).toBe(2);expect(speed.out).toBe('');expect(speed.err).toContain('Unsupported production replay block 4');
  await writeFile(paths[0],tape(productionSelectionTriggerBytes));
  const trigger=await run();expect(trigger.exit).toBe(2);expect(trigger.out).toBe('');expect(trigger.err).toContain('Unsupported production replay block 5');
 }finally{await rm(root,{recursive:true,force:true})}
},15000);
