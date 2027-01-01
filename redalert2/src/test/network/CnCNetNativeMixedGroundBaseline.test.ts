// Exact B45 fixture-only baseline: mixed strict projection is intentionally absent.
import {expect,test} from 'bun:test';
import {deflateRawSync} from 'node:zlib';
import {ActionType} from '@/game/action/ActionType';
import {QueueStatus} from '@/game/player/production/ProductionQueue';
import {OrderType} from '@/game/order/OrderType';
import {readNativeEvents} from '@/network/cncnet/CnCNetNativeEvents';
import {readNativeRecording} from '@/network/cncnet/CnCNetNativeReplay';
import {bindNativeMoves,encodeBoundMoveActions,type MoveBindings} from '@/network/cncnet/CnCNetNativeMovePlan';
import {yrRecording} from '../../../scripts/fixtures/yr-recording';
import {mixedRaw, type WriterMode} from '../../../scripts/fixtures/yr-mixed-ground-events';
import {fixtureBindings,generated,launch,makeWorld,runLan,runCold,type Mode} from '../helpers/CnCNetNativeMixedGroundScenario';

function nativeTape(mode:WriterMode){
 const b=yrRecording(launch,generated(),{frames:179,speed:5,tail:deflateRawSync(mixedRaw(mode))});
 b.writeInt32LE(77,20);return new Blob([Uint8Array.from(b)]);
}
function independentMoves():MoveBindings{
 // Independently observed B45 startup fixed the explicit manifest ID at 3.
 // Recheck that manifest on fresh actual authored startup, never derive it from the tape.
 const world=makeWorld();
 try {
  const [scout,blueDecoy,amberDecoy]=world.observe().scouts;
  console.log('CNC-MIXED-STARTUP',JSON.stringify({scout,blueDecoy,amberDecoy,houseNames:world.players.map(p=>p.name),
   actualPlantIndex:world.game.rules.getBuilding('PLANT').index,nativeHouse3:1,nativeHeap42:1,nativeMover:66051}));
  const known=fixtureBindings.objects[0];
  expect(scout.id).toBe(known.engineId);expect(scout.name).toBe(known.name);expect(scout.owner).toBe(known.playerName);
  expect(scout.cell).toEqual([known.startCell.x,known.startCell.y]);
  expect([blueDecoy.id,amberDecoy.id]).toEqual([4,5]);
  expect(scout.id).not.toBe(66051);expect(new Set([scout.id,blueDecoy.id,amberDecoy.id]).size).toBe(3);
  expect(world.game.rules.getBuilding('PLANT').index).toBe(1);
  expect(world.players.map(p=>p.name)).toEqual(['Amber','Blue']);
  return {format:'ra2-native-ground-moves-1',package:fixtureBindings.package,map:fixtureBindings.map,seed:77,
   houses:fixtureBindings.houses.map(({stock,engine})=>({stock,engine})),
   objects:[{stock:known.nativeHandle,engine:known.engineId,ordinaryGroundMover:true}],
   groundCells:fixtureBindings.groundCells.map(c=>({...c}))};
 }finally{world.game.dispose();}
}
const baseEvents=[[10,10,3,14],[30,30,3,4],[120,120,3,11],[140,140,3,4]];
const expectedFor=(mode:Mode)=>mode==='ordinary'?baseEvents:mode==='placement-controls'?
 [[10,10,3,14],[11,11,3,11],[30,30,3,4],[80,80,2,11],[90,90,3,11],[120,120,3,11],[140,140,3,4]]:
 [[10,10,3,14],[30,30,3,4],[70,70,2,4],[120,120,3,11],[140,140,3,4]];
const eventTuple=(e:any)=>[e.capture,e.execute,e.house,e.type];

for(const mode of ['ordinary','placement-controls','foreign-owner'] as const)test('independent actual mixed paid structure and ground movement, old projection incomplete: '+mode,async()=>{
 const source=nativeTape(mode),s=await readNativeRecording(source),t=await readNativeEvents(source);
 if(s.kind!=='setup'||t.kind!=='timeline')throw Error('Expected exact v1 author tape');
 expect(s.closedCleanly).toBe(true);expect(s.frames).toBe(179);expect(s.effectiveMap).toEqual(generated());
 expect(s.recordedStart).toEqual(fixtureBindings.recordedStart);expect(s.mapLabel).toBe(fixtureBindings.map);
 expect(t).toMatchObject({kind:'timeline',clean:true,firstFrame:0,lastFrame:179,records:180,stateSamples:180,
  events:expectedFor(mode).length,decodedOrders:expectedFor(mode).length,otherEvents:0,extensionEvents:0,droppedHouseCount:0,droppedHouses:[]});
 expect(t.preview.map(eventTuple)).toEqual(expectedFor(mode));
 // Preserve exact writer-source identity/cell payloads; do not infer index equality.
 expect(t.preview.filter(o=>o.type===14).map(o=>o.action)).toEqual([{kind:'production',rtti:7,index:42,naval:false}]);
 const motions=t.preview.filter(o=>o.type===4).map(o=>o.action);
 expect(motions.map((a:any)=>[a.mission,a.unit.id,a.unit.rtti,a.target.id,a.follow.id,a.planning,a.destination.rtti,a.destination.id])).toEqual([
  [2,66051,52,0,0,0,11,22023],
  ...(mode==='foreign-owner'?[[2,66051,52,0,0,0,11,25025]]:[]),
  [2,66051,52,0,0,0,11,22022]
 ]);
 await expect(readNativeEvents(source,undefined,'production-orders')).rejects.toThrow('Unsupported mixed production replay event 4');
 const mt=await readNativeEvents(source,undefined,'move-orders');
 if(mt.kind!=='timeline')throw Error('Wrong fixture version');
 const binding=independentMoves(),loose=bindNativeMoves(s,mt,binding,generated());
 expect(loose.orders).toHaveLength(mode==='foreign-owner'?3:2);
 expect(loose.otherEvents).toBe(mode==='placement-controls'?5:2);
 const oracle=runLan(mode),after=oracle.trace[180],held=oracle.trace[100],before=oracle.trace[120];
 expect(oracle.trace).toHaveLength(181);expect(runCold(oracle.encoded)).toEqual(oracle.trace);
 expect(oracle.trace[0].scouts[0].id).toBe(binding.objects[0].engine);
 expect(oracle.trace[30].scouts[0].cell).toEqual([22,21]);
 expect(oracle.trace.slice(31,120).some(x=>String(x.scouts[0].cell)==='23,22')).toBe(true);
 expect(oracle.trace[120].scouts[0].cell).toEqual([23,22]);
 expect(after.scouts[0].cell).toEqual([22,22]);
 expect(oracle.trace.every(x=>String(x.scouts[1].cell)==='24,22'&&String(x.scouts[2].cell)==='26,24')).toBe(true);
 expect(held.players[1].queue.status).toBe(QueueStatus.Ready);expect(held.players[1].queue).toEqual(before.players[1].queue);
 expect(before.players[1].queue.items[0]).toMatchObject({technoTypeName:'PLANT',quantity:1,creditsSpent:120,creditsEach:120,progress:1});
 expect(before.players[1].credits).toBe(880);expect(before.players[1].plants).toEqual([]);expect(before.placements).toEqual([]);
 expect(after.players[1].credits).toBe(880);expect(after.players[1].queue.status).toBe(QueueStatus.Idle);
 expect(after.players[1].plants).toHaveLength(1);expect(after.players[1].plants[0]).toMatchObject({owner:'Blue',price:120,cell:[19,22],hp:200});
 expect(after.players[0].plants).toEqual([]);expect(after.players[0].credits).toBe(1000);
 expect(after.placements).toEqual([{tick:120,id:after.players[1].plants[0].id,player:'Blue',price:120,cell:[19,22]}]);
 expect(after.nextId).toBe(before.nextId+1);
 expect(after.rejections.map((r:any)=>[r.tick,r.player,r.cell])).toEqual(mode==='placement-controls'?[[11,'Blue',[19,22]],[80,'Amber',[19,22]],[90,'Blue',[20,22]]]:[]);
 const existingMoveBytes=loose.orders.flatMap(o=>encodeBoundMoveActions(o).map(a=>({tick:o.scheduledFrame,player:a.player,type:a.type,bytes:[...a.bytes]})));
 expect(oracle.records.filter(r=>r.type===ActionType.SelectUnits||r.type===ActionType.OrderUnits)).toEqual(existingMoveBytes);
 expect(oracle.records.filter(r=>r.type===ActionType.OrderUnits).every(r=>r.bytes[0]===OrderType.Move)).toBe(true);
 // Real existing loose projection only moves; even if it is a valid subset, it loses the paid world.
 if(mode==='ordinary'){
  const wires=existingMoveBytes.map(a=>({tick:a.tick,enginePlayer:a.player,type:a.type,bytes:Uint8Array.from(a.bytes)}));
  const old=runLan(mode,wires),end=old.trace.at(-1)!;
  expect(runCold(old.encoded)).toEqual(old.trace);
  expect(old.records).toEqual(existingMoveBytes);
  expect(old.trace.map(f=>f.scouts)).toEqual(oracle.trace.map(f=>f.scouts));
  expect(end.players[1].credits).toBe(1000);expect(end.players[1].plants).toEqual([]);
  expect(end.placements).toEqual([]);expect(end.hash).not.toBe(after.hash);
  console.log('CNC-MIXED-LOOSE-LOSS',JSON.stringify({records:old.records,trace:old.trace}));
 }
 console.log('CNC-MIXED-BASELINE',JSON.stringify({mode,nativeEvents:t.preview,loose:{orders:loose.orders,otherEvents:loose.otherEvents},records:oracle.records,trace:oracle.trace,cold:true}));
},20000);

test('explicit authored foreign-owner attempt does not redirect the scout or decoys through normal project ActionsApi',()=>{
 const ordinary=runLan('ordinary'),foreign=runLan('foreign-owner');
 expect(foreign.trace.map(x=>x.scouts)).toEqual(ordinary.trace.map(x=>x.scouts));
 const attempted=foreign.records.filter(r=>r.tick===70);
 expect(attempted.map(r=>[r.player,r.type])).toEqual([[0,ActionType.SelectUnits],[0,ActionType.OrderUnits]]);
 expect(foreign.trace.at(-1)!.players[1]).toEqual(ordinary.trace.at(-1)!.players[1]);
 expect(runCold(foreign.encoded)).toEqual(foreign.trace);
},20000);

for(const mode of ['same-frame','delta','planning','follow','formation','stop','trigger'] as const)test('writer-authored unsupported gap controls remain permissive inspection only: '+mode,async()=>{
 const source=nativeTape(mode),s=await readNativeRecording(source),t=await readNativeEvents(source);
 if(s.kind!=='setup'||t.kind!=='timeline')throw Error('Expected v1 negative control');
 expect(t.firstFrame).toBe(0);expect(t.lastFrame).toBe(179);
 expect(t.events).toBe(mode==='stop'?5:4);
 if(mode==='same-frame')expect(t.preview.filter(o=>o.capture===10)).toHaveLength(2);
 if(mode==='delta')expect(t.preview.find(o=>o.capture===30)?.execute).toBe(31);
 if(mode==='planning')expect(t.preview.find(o=>o.capture===30)?.action).toMatchObject({planning:1});
 if(mode==='follow')expect(t.preview.find(o=>o.capture===30)?.action).toMatchObject({follow:{id:1,rtti:52}});
 if(mode==='formation')expect(t.preview.find(o=>o.capture===30)).toMatchObject({type:5,action:{kind:'formation-mission',mission:2}});
 if(mode==='stop')expect(t.preview.find(o=>o.capture===80)?.action).toMatchObject({kind:'mission',mission:13});
 await expect(readNativeEvents(source,undefined,'production-orders')).rejects.toThrow();
 // The ordinary move projection still does not prove all-input coverage.
 // Writer-authored tag5 now explicitly refuses this unsupported simulation input.
 const moves=await readNativeEvents(source,undefined,'move-orders');
 if(moves.kind!=='timeline')throw Error('Expected move preview');
 if(mode==='trigger'){
  expect(moves.selectionTriggerCount).toBeGreaterThan(0);
  expect(()=>bindNativeMoves(s,moves,independentMoves(),generated())).toThrow('selection-trigger');
 }else{
  expect(moves.selectionTriggerCount).toBe(0);
  if(['planning','follow','formation'].includes(mode))
   expect(()=>bindNativeMoves(s,moves,independentMoves(),generated())).toThrow('Unsupported native Move variant');
  else expect(bindNativeMoves(s,moves,independentMoves(),generated()).otherEvents).toBe(mode==='stop'?3:2);
 }
 console.log('CNC-MIXED-UNSUPPORTED',JSON.stringify({mode,events:t.preview}));
});

test('loose Move binding validates manifest numbers but lacks actual loaded identity scope',async()=>{
 const source=nativeTape('ordinary'),s=await readNativeRecording(source),t=await readNativeEvents(source,undefined,'move-orders');
 if(s.kind!=='setup'||t.kind!=='timeline')throw Error('Expected v1 Move preview');
 const b=independentMoves(),w=makeWorld();
 try {
  const [scout,decoy]=w.observe().scouts;
  expect(scout.id).toBe(b.objects[0].engine);
  expect(decoy.owner).toBe(scout.owner);expect(decoy.name).toBe(scout.name);
  expect(decoy.cell).not.toEqual(scout.cell);
  const wrong={...b,objects:[{...b.objects[0],engine:decoy.id}]};
  // The existing loose binder trusts this asserted role: it has no Game
  // and no independently named startup object, owner or start-cell check.
  expect(bindNativeMoves(s,t,wrong,generated()).orders.every(o=>o.engineObject===decoy.id)).toBe(true);
  expect(()=>bindNativeMoves(s,t,{...b,objects:[...b.objects,b.objects[0]]},generated())).toThrow('duplicate');
  expect(()=>bindNativeMoves(s,t,{...b,objects:[{...b.objects[0],stock:66052}]},generated())).toThrow('Missing explicit');
  expect(()=>bindNativeMoves(s,t,b,Uint8Array.of(1))).toThrow('Generated map differs');
  console.log('CNC-MIXED-IDENTITY-GAP',JSON.stringify({native:66051,observed:scout,other:decoy,looseBound:bindNativeMoves(s,t,wrong,generated()).orders}));
 }finally{w.game.dispose();}
});
