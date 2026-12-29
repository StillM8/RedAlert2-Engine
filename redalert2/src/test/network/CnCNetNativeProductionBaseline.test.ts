// Fixture-only baseline. Unexecuted at preparation. No native playback claim.
import {expect,test} from 'bun:test';
import {QueueStatus} from '@/game/player/production/ProductionQueue';
import {ActionType} from '@/game/action/ActionType';
import {BuildStatus} from '@/game/gameobject/BuildStatus';
import {generated,launch,fixtureBindings,runLan,runCold} from '../helpers/CnCNetNativeProductionScenario';
import {readNativeEvents} from '@/network/cncnet/CnCNetNativeEvents';
import {readNativeRecording} from '@/network/cncnet/CnCNetNativeReplay';
import {yrRecording} from '../../../scripts/fixtures/yr-recording';
import {deflateRawSync} from 'node:zlib';
import {productionPlaceBytes,productionControlBytes} from '../../../scripts/fixtures/yr-production-events';

// The writer bytes, when produced independently from its pinned source, must be supplied separately.
// This baseline checks ordinary project behavior before changing any native projection runtime.
for(const controls of [false,true])test('baseline ordinary paid structure from actual project actions: '+controls,()=>{
 const result=runLan(controls),after=result.trace.at(-1)!,before=result.trace[120],held=result.trace[100];
 expect(result.trace).toHaveLength(181);expect(runCold(result.encoded)).toEqual(result.trace);
 expect(before.players[1].credits).toBe(880);expect(before.players[0].credits).toBe(1000);
 expect(before.players[1].queue.status).toBe(QueueStatus.Ready);
 expect(before.players[1].queue).toEqual(held.players[1].queue);
 expect(before.players[1].queue.items[0]).toMatchObject({technoTypeName:'PLANT',quantity:1,creditsSpent:120,creditsEach:120,progress:1});
 expect(before.players[1].plants).toEqual([]);expect(before.placements).toEqual([]);
 expect(after.players[1].credits).toBe(880);expect(after.players[1].queue.status).toBe(QueueStatus.Idle);
 expect(after.players[1].plants).toHaveLength(1);
 const built=after.players[1].plants[0];expect(built).toMatchObject({owner:'Blue',price:120,cell:[19,22],status:BuildStatus.Ready,hp:200});
 expect(after.players[0].plants).toEqual([]);expect(after.players[0].credits).toBe(1000);
 expect(after.placements).toEqual([{tick:120,id:built.id,player:'Blue',price:120,cell:[19,22]}]);
 expect(after.players[1].built-before.players[1].built).toBe(1);
 expect(after.nextId).toBe(before.nextId+1);
 expect(after.rejections.map((r:any)=>[r.tick,r.player,r.cell])).toEqual(controls?[[11,'Blue',[19,22]],[80,'Amber',[19,22]],[90,'Blue',[20,22]]]:[]);
 expect(result.records.map(r=>[r.tick,r.player,r.type,r.bytes])).toEqual([
  [10,1,ActionType.UpdateQueue,[0,0,1,0,0,0,2,1,0]],
  ...(controls?[[11,1,ActionType.PlaceBuilding,[1,0,0,0,19,0,22,0]],[80,0,ActionType.PlaceBuilding,[1,0,0,0,19,0,22,0]],[90,1,ActionType.PlaceBuilding,[1,0,0,0,20,0,22,0]]]:[]),
  [120,1,ActionType.PlaceBuilding,[1,0,0,0,19,0,22,0]]
 ]);
 console.log("CNCPROD-BASELINE", JSON.stringify({controls,held:held.players[1],before:before.players[1],after:after.players[1],placements:after.placements,rejections:after.rejections}));
},20000);

// Existing inspector should decode actual independently generated writer bytes; no binder yet.
// CI-safe baseline accepts a separately supplied *authored* raw event tape, not owner files.
// The dedicated later fixture tests can import literal output from the pinned emitter.
export async function inspectExistingProductionWriterBytes(raw:Uint8Array) {
 const b=yrRecording(launch,generated(),{frames:179,speed:5,tail:deflateRawSync(raw)});
 b.writeInt32LE(fixtureBindings.seed,20); // authored header seed, not actual observed native RNG
 const source=new Blob([Uint8Array.from(b)]),setup=await readNativeRecording(source),events=await readNativeEvents(source);
 return {source,setup,events};
}

for(const controls of [false,true])test('baseline actual pinned writer native production bytes are decoded without guessing project index: '+controls, async()=>{
 const {setup,events}=await inspectExistingProductionWriterBytes(controls?productionControlBytes:productionPlaceBytes);
 if(setup.kind!=='setup'||events.kind!=='timeline') throw Error('Expected the exact v1 setup and timeline');
 expect(setup.closedCleanly).toBe(true);expect(setup.frames).toBe(179);
 expect(setup.scenarioKind).toBe('other');expect(setup.launch).toBeDefined();
 expect(setup.packageLabel).toBe(fixtureBindings.package);expect(setup.mapLabel).toBe(fixtureBindings.map);
 expect(setup.seed).toBe(77);expect(setup.recordedStart).toMatchObject({gameMode:4,seed:77,gameSpeed:5});
 expect(setup.effectiveMap).toEqual(generated());
 expect(events).toMatchObject({kind:'timeline',clean:true,firstFrame:0,lastFrame:179,records:180,stateSamples:180,events:controls?5:2,decodedOrders:controls?5:2,otherEvents:0,extensionEvents:0,droppedHouseCount:0,droppedHouses:[]});
 expect(events.preview.map(e=>[e.capture,e.execute,e.house,e.type,e.action])).toEqual([
   [10,10,3,14,{kind:'production',rtti:7,index:42,naval:false}],
   ...(controls?[
     [11,11,3,11,{kind:'production',rtti:7,index:42,naval:false,cell:{x:19,y:22}}],
     [80,80,2,11,{kind:'production',rtti:7,index:42,naval:false,cell:{x:19,y:22}}],
     [90,90,3,11,{kind:'production',rtti:7,index:42,naval:false,cell:{x:20,y:22}}],
   ]:[]),
   [120,120,3,11,{kind:'production',rtti:7,index:42,naval:false,cell:{x:19,y:22}}]
 ]);
 expect(new Set(events.preview.map(e=>e.capture)).size).toBe(events.events);
 // These intentionally different numeric IDs cannot be used as equivalent project actions.
 expect(fixtureBindings.types[0].nativeHeap).not.toBe(fixtureBindings.types[0].engineIndex as number);
 expect(fixtureBindings.houses[0].stock).not.toBe(fixtureBindings.houses[0].engine as number);
 console.log('CNCPROD-WRITER', JSON.stringify({controls,nativeLastFrame:setup.frames,recordedStartSeed:setup.recordedStart?.seed,events:events.preview}));
});
