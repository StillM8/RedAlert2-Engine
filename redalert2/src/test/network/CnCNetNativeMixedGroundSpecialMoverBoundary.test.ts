import {expect,test} from 'bun:test';
import {deflateRawSync} from 'node:zlib';
import {readNativeRecording} from '@/network/cncnet/CnCNetNativeReplay';
import {readNativeEvents} from '@/network/cncnet/CnCNetNativeEvents';
import {bindNativeMixedGround,prepareNativeMixedGroundRehearsal} from '@/network/cncnet/CnCNetNativeMixedGroundPlan';
import {ZoneType} from '@/game/gameobject/unit/ZoneType';
import {yrRecording} from '../../../scripts/fixtures/yr-recording';
import {mixedRaw} from '../../../scripts/fixtures/yr-mixed-ground-events';
import {fixtureBindings,generated,launch,makeWorld} from '../helpers/CnCNetNativeMixedGroundScenario';

async function decoded(){
 const buffer=yrRecording(launch,generated(),{frames:179,speed:5,tail:deflateRawSync(mixedRaw('ordinary'))});
 buffer.writeInt32LE(77,20);
 const source=new Blob([Uint8Array.from(buffer)]),s=await readNativeRecording(source),t=await readNativeEvents(source,undefined,'mixed-ground-orders');
 if(s.kind!=='setup'||t.kind!=='timeline')throw Error('Expected v1 ordinary mixed writer fixture.');
 return {s,t};
}
const cases=[
 {text:'CanDrive=yes',canDrive:true,vehicleThief:false},
 {text:'VehicleThief=yes',canDrive:false,vehicleThief:true},
 {text:'CanDrive=no\nVehicleThief=no',canDrive:false,vehicleThief:false}
] as const;
for(const o of cases)test('actual direct Ares infantry role boundary, no action bytes before whole-world admission: '+o.text.replace('\n',' '),async()=>{
 const {s,t}=await decoded();
 const w=makeWorld({rulesPatch:'[SCOUT]\n'+o.text});
 try{
  const ordinary=bindNativeMixedGround(s,t,fixtureBindings,generated());
  expect(ordinary.orders).toHaveLength(4); // static manifest evidence still has no loaded world.
  const actor=w.movers[0],r=actor.rules,before=w.observe();
  const proof={name:actor.name,id:actor.id,owner:actor.owner.name,cell:[actor.tile.rx,actor.tile.ry],
   infantry:actor.isInfantry(),zone:actor.zone,canDrive:r.canDrive,vehicleThief:r.vehicleThief,
   primary:r.primary??null,secondary:r.secondary??null,weaponCount:r.weaponCount,
   genericAres:!!r.ares,genericUnit:!!r.aresUnit,genericAntares:!!r.aresAntaresType,
   projectStart:{gameId:w.game.id,seedSequence:w.game.startTimestamp,nextObjectId:w.game.nextObjectId.value,hash:w.game.getHash()}};
  expect(proof).toMatchObject({name:'SCOUT',id:3,owner:'Blue',cell:[22,21],infantry:true,zone:ZoneType.Ground,
   canDrive:o.canDrive,vehicleThief:o.vehicleThief,primary:null,secondary:null,weaponCount:0,
   genericAres:false,genericUnit:false,genericAntares:false});
  // The role flag is actually parsed from authored rules; no fake object,
  // rule-state injection, owner reassignment, health or game-state mutation.
  // It intentionally exposes the same initial simulation hash as plain SCOUT.
  let result:{admitted:true;actions:{type:number;player:number;bytes:number[]}[]}|
       {admitted:false;error:string};
  try{
   const p=prepareNativeMixedGroundRehearsal(s,t,fixtureBindings,generated(),w.game);
   result={admitted:true,actions:p.actions.map(a=>({type:a.type,player:a.player,bytes:[...a.bytes]}))};
  }catch(e){result={admitted:false,error:String((e as Error).message)};}
  const after=w.observe();
  console.log('CNC-MIXED-SPECIAL-MOVER '+JSON.stringify({tag:o.text,proof,result,unchanged:JSON.stringify(before)===JSON.stringify(after)}));
  expect(proof.projectStart).toEqual(fixtureBindings.projectStart);
  expect(after).toEqual(before);
  if(o.canDrive||o.vehicleThief){
   expect(result.admitted).toBe(false);
   if(!result.admitted)expect(result.error).toContain('not an ordinary selectable unarmed foot infantry');
  }else{
   expect(result.admitted).toBe(true);
   if(result.admitted)expect(result.actions).toHaveLength(6);
  }
 }finally{w.game.dispose();}
});
