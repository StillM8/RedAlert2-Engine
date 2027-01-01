import {expect,test} from 'bun:test';
import {deflateRawSync} from 'node:zlib';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {QueueStatus} from '@/game/player/production/ProductionQueue';
import {ActionType} from '@/game/action/ActionType';
import {readNativeRecording} from '@/network/cncnet/CnCNetNativeReplay';
import {readNativeEvents,type NativeTimeline} from '@/network/cncnet/CnCNetNativeEvents';
import {bindNativeMixedGround,prepareNativeMixedGroundRehearsal,type MixedGroundBindings} from '@/network/cncnet/CnCNetNativeMixedGroundPlan';
import {yrRecording,withAuthoredFrameZeroSpeed} from '../../../scripts/fixtures/yr-recording';
import {mixedRaw,type WriterMode} from '../../../scripts/fixtures/yr-mixed-ground-events';
import {fixtureBindings,generated,launch,makeWorld,mapText,runLan,runCold} from '../helpers/CnCNetNativeMixedGroundScenario';

function tape(raw:Uint8Array,frames=179,clean=true,map=generated()){
 const b=yrRecording(launch,map,{frames,speed:5,clean,tail:deflateRawSync(raw)});
 b.writeInt32LE(77,20);return b;
}
async function decoded(raw=mixedRaw('ordinary'),frames=179,clean=true,map=generated()){
 const f=new Blob([Uint8Array.from(tape(raw,frames,clean,map))]);
 const s=await readNativeRecording(f),t=await readNativeEvents(f,undefined,'mixed-ground-orders');
 if(s.kind!=='setup'||t.kind!=='timeline')throw Error('Unexpected native fixture version.');
 return {s,t};
}
const copy=():MixedGroundBindings=>structuredClone(fixtureBindings);
const i32=(n:number)=>[n&255,n>>>8&255,n>>>16&255,n>>>24&255];
const i16=(n:number)=>i32(n).slice(0,2);
const produce=[14,3,0,...i32(7),...i32(42),...i32(0)];
const place=[11,3,0,...i32(7),...i32(42),...i32(0),...i16(19),...i16(22)];
const move=[4,3,0,...i32(66051),52,2,0,...i32(0),0,...i32(22023),11,...i32(0),0,0];
const record=(events:number[][],blocks:number[][]=[])=>[2,events.length,...blocks.flat(),0,...events.flat()];
const raw=(...records:number[][])=>Uint8Array.from([...records.flat(),0]);
const tuples=(t:NativeTimeline)=>t.preview.map(o=>[o.capture,o.execute,o.house,o.type]);

for(const mode of ['ordinary','placement-controls'] as const)test('strict actual mixed ground native-format plan reproduces independent paid structure and foot selection LAN/cold world: '+mode,async()=>{
 const {s,t}=await decoded(withAuthoredFrameZeroSpeed(mixedRaw(mode))),oracle=runLan(mode);
 expect(t).toMatchObject({mixedGroundOrderCount:mode==='ordinary'?4:7,firstFrame:0,lastFrame:179,otherEvents:0,extensionEvents:0});
 expect(t.productionOrderCount).toBeUndefined();expect(t.moveOrderCount).toBeUndefined();
 let prepared:ReturnType<typeof prepareNativeMixedGroundRehearsal>|undefined;
 const actual=runLan(mode,game=>{
  const hash=game.getHash();
  expect([game.id,game.startTimestamp,game.nextObjectId.value,hash]).toEqual([77,1,8,917382078]);
  prepared=prepareNativeMixedGroundRehearsal(s,t,fixtureBindings,generated(),game);
  expect(game.currentTick).toBe(0);expect(game.getHash()).toBe(hash);expect(game.nextObjectId.value).toBe(8);
  return prepared.actions.map(a=>({tick:a.scheduledFrame,enginePlayer:a.player,type:a.type,bytes:a.bytes}));
 });
 const p=prepared!;
 expect(p.plan.otherEvents).toBe(0);
 expect(p.plan.orders.map(o=>[o.capturedFrame,o.scheduledFrame,o.nativeHouse])).toEqual(tuples(t).map(x=>x.slice(0,3)));
 expect(p.plan.orders.map(o=>o.kind)).toEqual(mode==='ordinary'?[
  'produce-structure','move-ground','place-structure','move-ground'
 ]:['produce-structure','place-structure','move-ground','place-structure','place-structure','place-structure','move-ground']);
 expect(p.plan.orders[0]).toEqual({kind:'produce-structure',capturedFrame:10,scheduledFrame:10,nativeHouse:3,nativeRtti:7,nativeHeap:42,
  name:'PLANT',engineIndex:1,enginePlayer:1,playerName:'Blue'});
 const moves=p.plan.orders.filter(o=>o.kind==='move-ground');
 expect(moves.map(o=>[o.capturedFrame,o.nativeMission,o.nativeRtti,o.nativeObject,o.nativeCell,o.engineObject,o.enginePlayer,o.playerName,o.unitName,o.startCell,o.destination])).toEqual([
  [30,2,52,66051,22023,3,1,'Blue','SCOUT',{x:22,y:21},{x:23,y:22}],
  [140,2,52,66051,22022,3,1,'Blue','SCOUT',{x:22,y:21},{x:22,y:22}]
 ]);
 expect(p.actions.filter(a=>a.scheduledFrame===30).map(a=>[a.type,[...a.bytes]])).toEqual([
  [ActionType.SelectUnits,[3,0,0,0]],[ActionType.OrderUnits,[/* Move */0,5,23,0,22,0,0,0,0,0,0,1]]
 ]);
 expect(actual.records).toEqual(oracle.records);expect(actual.trace).toEqual(oracle.trace);
 expect(runCold(actual.encoded)).toEqual(oracle.trace);expect(actual.trace).toHaveLength(181);
 const held=actual.trace[100],before=actual.trace[120],after=actual.trace[180];
 expect(held.players[1].queue.status).toBe(QueueStatus.Ready);expect(held.players[1].queue).toEqual(before.players[1].queue);
 expect(before.players[1].credits).toBe(880);expect(before.players[1].plants).toEqual([]);
 expect(before.players[1].queue.items[0]).toMatchObject({technoTypeName:'PLANT',creditsSpent:120,quantity:1,progress:1});
 expect(after.players[1].credits).toBe(880);expect(after.players[1].plants).toMatchObject([{id:8,owner:'Blue',price:120,cell:[19,22],hp:200}]);
 expect(after.placements).toEqual([{tick:120,id:8,player:'Blue',price:120,cell:[19,22]}]);
 expect(after.rejections.map((r:any)=>[r.tick,r.player,r.cell])).toEqual(mode==='ordinary'?[]:[[11,'Blue',[19,22]],[80,'Amber',[19,22]],[90,'Blue',[20,22]]]);
 expect(actual.trace[0].scouts[0].cell).toEqual([22,21]);expect(before.scouts[0].cell).toEqual([23,22]);expect(after.scouts[0].cell).toEqual([22,22]);
 expect(actual.trace.every(x=>String(x.scouts[1].cell)==='24,22'&&String(x.scouts[2].cell)==='26,24')).toBe(true);
 console.log('CNC-MIXED-ACTUAL',JSON.stringify({mode,nativeEvents:t.preview,plan:p.plan,records:actual.records,trace:actual.trace,cold:true}));
},20000);

test('writer-authored mixed unsafe variants and genuine selection-trigger sideband fail closed',async()=>{
 for(const [mode,error] of [['same-frame','at most one'],['delta','zero-delta'],['formation','Unsupported mixed ground replay event 5'],
  ['trigger','Unsupported mixed ground replay block 5']] as [WriterMode,string][])
  await expect(decoded(mixedRaw(mode))).rejects.toThrow(error);
 for(const mode of ['planning','follow','stop','foreign-owner'] as const){
  const {s,t}=await decoded(mixedRaw(mode)),b=copy(),w=makeWorld();
  try{
   const before=w.observe();
   expect(()=>bindNativeMixedGround(s,t,b,generated())).toThrow(mode==='foreign-owner'?'foreign native Move house':'Unsupported or unbound standard ordinary native Move');
   expect(()=>prepareNativeMixedGroundRehearsal(s,t,b,generated(),w.game)).toThrow();
   expect(w.observe()).toEqual(before);
  }finally{w.game.dispose();}
 }
});


test('strict mixed ground admits one header-identical native frame-zero speed marker and nothing later',async()=>{
 const old=await decoded(mixedRaw('ordinary'));
 const startup=await decoded(withAuthoredFrameZeroSpeed(mixedRaw('ordinary')));
 expect(startup.t).toEqual(old.t);
 expect(bindNativeMixedGround(startup.s,startup.t,fixtureBindings,generated())).toEqual(
  bindNativeMixedGround(old.s,old.t,fixtureBindings,generated()));
 for(const blocks of [[[4,0]],[[4,2,5,0]],[[4,1,4]],[[4,1,7]],[[4,1,5],[4,1,5]]])
  await expect(decoded(raw(record([produce],blocks),record([move]),record([place])),2)).rejects.toThrow();
 for(const bytes of [
  raw(record([produce]),record([move],[[4,1,5]]),record([place])),
  raw(record([produce],[[4,1,5]]),record([move],[[4,1,5]]),record([place])),
  Uint8Array.of(4,...record([produce],[[4,1,5]]).slice(1),...record([move]),0)
 ]) await expect(decoded(bytes,2)).rejects.toThrow('Unsupported mixed ground replay block 4');
 const f=tape(raw(record([produce],[[4,1,7]]),record([move]),record([place])),2);
 f.writeUInt32LE(7,1040);
 await expect(readNativeEvents(new Blob([Uint8Array.from(f)]),undefined,'mixed-ground-orders')).rejects.toThrow();
});

test('strict mixed collector bounds and refuses unknown/speed/lifecycle/selection blocks and commands on all frames',async()=>{
 for(const tag of [3,4,5,9,200]){
  await expect(decoded(raw(record([produce]),record([move],[[tag,1,0]]),record([place])),2)).rejects.toThrow('Unsupported mixed ground replay block '+tag);
 }
 for(const type of [0,9,15,16,22,28,49,96])
  await expect(decoded(raw(record([produce]),record([move]),record([[type,3,0]]),record([place])),3)).rejects.toThrow('Unsupported mixed ground replay event '+type);
 const many=await decoded(raw(record([move]),...Array.from({length:1023},()=>record([produce]))),1023);
 expect(many.t.mixedGroundOrderCount).toBe(1024);
 expect(bindNativeMixedGround(many.s,many.t,fixtureBindings,generated()).orders).toHaveLength(1024);
 await expect(decoded(raw(record([move]),...Array.from({length:1024},()=>record([produce]))),1024)).rejects.toThrow('1024');
 // Inert and bounded observation blocks remain read-only, as in the production-only gate.
 const safe=await decoded(raw(record([produce],[[1,2,0,0],[2,1,0]]),record([move]),record([place])),2);
 expect(bindNativeMixedGround(safe.s,safe.t,fixtureBindings,generated()).orders).toHaveLength(3);
 for(const bytes of [raw(record([produce]),record([place])),raw(record([move]),record([move]))]){
  const one=await decoded(bytes,1);expect(()=>bindNativeMixedGround(one.s,one.t,fixtureBindings,generated())).toThrow('both ordinary production and Move');
 }
 for(const invalid of [[[2,2,2,0]],[[2,1,0],[2,1,0]],[[6,1,0]],[[7,1,0]],[[8,1,0]],[[10,1,4]]])
  await expect(decoded(raw(record([produce]),record([move],invalid),record([place])),2)).rejects.toThrow();
});

test('native complete tape, startup, map, house, type, cell and mover identity contradictions are rejected for the whole plan',async()=>{
 const {s,t}=await decoded(),b=copy();
 const bind=(binding:MixedGroundBindings=b,setup=s,timeline=t,map=generated())=>bindNativeMixedGround(setup,timeline,binding,map);
 expect(()=>bind(b,s,t,Uint8Array.of(1))).toThrow('Generated map differs');
 expect(()=>bind(b,{...s,closedCleanly:false})).toThrow('cleanly');
 expect(()=>bind(b,{...s,frames:178})).toThrow('coverage');
 expect(()=>bind(b,{...s,scenarioKind:'campaign'})).toThrow('multiplayer');
 expect(()=>bind(b,{...s,recordedStart:undefined})).toThrow('startup');
 expect(()=>bind(b,{...s,launch:{...s.launch!,aiCount:1}})).toThrow('human house');
 expect(()=>bind(b,{...s,launch:{...s.launch!,gameMode:'Other'}})).toThrow('Battle');
 expect(()=>bind(b,s,{...t,mixedGroundOrderCount:undefined})).toThrow('complete bounded');
 expect(()=>bind(b,s,{...t,preview:t.preview.slice(1)})).toThrow('complete bounded');
 expect(()=>bind(b,s,{...t,droppedHouseCount:1})).toThrow('dropped-house');
 expect(()=>bind(b,s,{...t,histogram:t.histogram.slice(1)})).toThrow('histogram');
 expect(()=>bind({...b,projectStart:undefined})).toThrow('project startup');
 expect(()=>bind({...b,recordedStart:{...b.recordedStart,randomNext2:9}})).toThrow('startup');
 expect(()=>bind({...b,types:[{...b.types[0],nativeHeap:41}]})).toThrow('production house or native heap');
 expect(()=>bind({...b,houses:[b.houses[0],{...b.houses[1],engine:1}]})).toThrow('production house identity');
 expect(()=>bind({...b,objects:[]})).toThrow('exactly one');
 expect(()=>bind({...b,objects:[...b.objects,b.objects[0]]})).toThrow('exactly one');
 expect(()=>bind({...b,objects:[{...b.objects[0],nativeHandle:66052}]})).toThrow('unbound standard');
 expect(()=>bind({...b,objects:[{...b.objects[0],engineId:8}]})).toThrow('mover identity');
 expect(()=>bind({...b,objects:[{...b.objects[0],playerName:'Amber'}]})).toThrow('foreign');
 expect(()=>bind({...b,objects:[{...b.objects[0],startCell:{x:512,y:21}}]})).toThrow('startup cell');
 expect(()=>bind({...b,groundCells:[...b.groundCells,b.groundCells[0]]})).toThrow('duplicate');
 expect(()=>bind({...b,groundCells:[]})).toThrow('ground Move cells');
 expect(()=>bind({...b,groundCells:[null as any]})).toThrow('Invalid, duplicate or overlapping');
 expect(()=>bind({...b,groundCells:[...b.groundCells,b.cells[0]]})).toThrow('overlapping');
 expect(()=>bind({...b,groundCells:b.groundCells.slice(1)})).toThrow('identified ordinary ground Move cell');
 const event=t.preview.find(o=>o.type===4)!;
 for(const action of [
  {...event.action,unit:{id:66051,rtti:51}},{...event.action,target:{id:1,rtti:52}},
  {...event.action,destination:{id:22023,rtti:52}},{...event.action,destination:{id:512,rtti:11}},
  {...event.action,planning:undefined},{...event.action,follow:undefined}
 ]){
  const altered={...t,preview:t.preview.map(o=>o===event?{...o,action} as any:o)};
  expect(()=>bind(b,s,altered)).toThrow(/Unsupported or unbound|Missing exact independently/);
 }
});

test('actual loaded wrong decoy, foreign actor, missing and nonordinary unit types, invalid cells and seed fail before action bytes or world mutation',async()=>{
 const {s,t}=await decoded(),b=copy(),w=makeWorld();
 try{
  const before=w.observe();
  const invoke=(binding:MixedGroundBindings)=>prepareNativeMixedGroundRehearsal(s,t,binding,generated(),w.game);
  for(const obj of [
   {...b.objects[0],engineId:4}, // same name/owner but distinct actual initial cell
   {...b.objects[0],engineId:5}, // foreign-owned actual object
   {...b.objects[0],engineId:1}, // actual structure, not an infantry
   {...b.objects[0],engineId:7}, // unknown/other startup object
   {...b.objects[0],name:'OTHER'},
  ])expect(()=>invoke({...b,objects:[obj]})).toThrow();
  expect(()=>invoke({...b,groundCells:[...b.groundCells,{x:511,y:511,ordinaryGround:true}]})).toThrow('not flat ordinary ground');
  expect(()=>invoke({...b,projectStart:{...b.projectStart,hash:0}})).toThrow('project startup identity');
  expect(()=>invoke({...b,projectStart:{...b.projectStart,seedSequence:2}})).toThrow('project startup identity');
  expect(w.observe()).toEqual(before);
  expect(invoke(b).actions).toHaveLength(6);
  expect(w.observe()).toEqual(before);
 }finally{w.game.dispose();}
 for(const rulesPatch of [
  '[SCOUT]\nEngineer=yes',
  '[SCOUT]\nDeployer=yes',
  '[SCOUT]\nSpeed=0',
  '[SCOUT]\nPrimary=RelayToken\n[RelayToken]\nDamage=11\nROF=20\nRange=4\nSpeed=100\nProjectile=RelayVisual\nWarhead=DAMAGE\n[RelayVisual]\nInviso=yes\nAG=yes',
  '[SCOUT]\nCanPassiveAquire=yes',
  '[SCOUT]\nTrainable=yes',
 ]){
  const other=makeWorld({rulesPatch});
  try{
   const before=other.observe();
   expect(()=>prepareNativeMixedGroundRehearsal(s,t,b,generated(),other.game)).toThrow('ordinary');
   expect(other.observe()).toEqual(before);
  }finally{other.game.dispose();}
 }
 const other=makeWorld({seed:78});
 try{const before=other.observe();expect(()=>prepareNativeMixedGroundRehearsal(s,t,b,generated(),other.game)).toThrow('project startup identity');expect(other.observe()).toEqual(before);}
 finally{other.game.dispose();}
 // Even an independently identified generated map containing authored tags
 // is outside this ordinary nontrigger actual-world rehearsal.
 const tagged=new TextEncoder().encode(mapText()+'[CellTags]\n22023=AUTHOR_TAG\n');
 const rec=await decoded(mixedRaw('ordinary'),179,true,tagged),tagWorld=makeWorld({mapBytes:tagged});
 try{const before=tagWorld.observe();expect(()=>prepareNativeMixedGroundRehearsal(rec.s,rec.t,b,tagged,tagWorld.game)).toThrow('authored map triggers/tags');expect(tagWorld.observe()).toEqual(before);}
 finally{tagWorld.game.dispose();}
},20000);

test('read-only CLI emits full bound mixed plan or exit2 with zero stdout, never engine bytes',async()=>{
 const root=await mkdtemp(join(tmpdir(),'cnc-native-mixed-ground-'));
 try{
  const paths=['fixture.yrrp','bindings.json','spawnmap.ini'].map(p=>join(root,p));
  await Promise.all([writeFile(paths[0],tape(withAuthoredFrameZeroSpeed(mixedRaw('ordinary')))),writeFile(paths[1],JSON.stringify(fixtureBindings)),writeFile(paths[2],generated())]);
  const run=async()=>{
   const p=Bun.spawn([process.execPath,new URL('../../../scripts/qualify-cncnet-replay.ts',import.meta.url).pathname,'native-mixed-ground-plan',...paths],{stdout:'pipe',stderr:'pipe'});
   const [out,err,exit]=await Promise.all([new Response(p.stdout).text(),new Response(p.stderr).text(),p.exited]);return {out,err,exit};
  };
  const yes=await run();expect(yes.exit).toBe(0);const parsed=JSON.parse(yes.out);
  expect(parsed.orders).toHaveLength(4);expect(parsed.orders[1]).toMatchObject({nativeObject:66051,engineObject:3,unitName:'SCOUT',nativeCell:22023});
  expect(yes.out).not.toContain('engineBytes');expect(yes.out).not.toContain('engineActions');
  for(const mode of ['foreign-owner','trigger'] as const){
   await writeFile(paths[0],tape(mixedRaw(mode)));
   const no=await run();expect(no.exit).toBe(2);expect(no.out).toBe('');
  }
  await writeFile(paths[0],tape(withAuthoredFrameZeroSpeed(mixedRaw('ordinary'),4)));
  const speed=await run();expect(speed.exit).toBe(2);expect(speed.out).toBe('');expect(speed.err).toContain('Unsupported mixed ground replay block 4');
  await writeFile(paths[0],tape(withAuthoredFrameZeroSpeed(mixedRaw('ordinary'))));await writeFile(paths[2],'changed');
  const invalid=await run();expect(invalid.exit).toBe(2);expect(invalid.out).toBe('');expect(invalid.err).toContain('Generated map differs');
 }finally{await rm(root,{recursive:true,force:true});}
},20000);
