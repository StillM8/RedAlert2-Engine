import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {runShrapnelParadrop,type Case} from '../helpers/NpatchShrapnelParadrop';

const cases:Case[]=[
 {edition:"extended-169",route:"child",phase:"falling",healing:"verses"},
 {edition:"extended-169",route:"child",phase:"falling",healing:"falloff"},
 {edition:"extended-169",route:"child",phase:"falling",elevated:true},
 {edition:"extended-169",route:"child",phase:"landed",elevated:true},
 {edition:"extended-169",route:"child",phase:"falling",zeroBody:true},
];
for(const o of cases)test('hold signed healing or unqualified elevated child '+JSON.stringify(o),()=>{
 const r=runShrapnelParadrop(o);
 console.log("B48_BOUNDARY_WORLD "+JSON.stringify(r));
 const {orders,records,cold,coldRecords,...live}=r;
 assert.deepEqual(cold,live);assert.deepEqual(coldRecords,records);
 assert.equal(r.spawns.length,1);assert.deepEqual([r.spawns[0].tick,r.spawns[0].unit.id,r.spawns[0].unit.cell],[110,9,[24,18]]);
 assert.equal(r.shots.length,1);assert.deepEqual(r.bullets.map(b=>[b.id,b.weapon,b.shrapnel,b.targetId,b.owner]),
  [[10,'ParentHit',false,4,'Amber'],[11,'ChildHit',true,5,'Amber']]);
 const tick=o.phase==='falling'?130:144;
 assert.deepEqual(r.detonations.map(d=>[d.tick,d.warhead,d.cell]),[[tick,'ParentWH',[25,18]],[tick,'ChildWH',[24,19]]]);
 assert.deepEqual(records.map(a=>[a.tick,a.player,a.type]),[[30,0,12],[tick,1,8],[tick,1,9]]);
 const parent=r.detonations[0].subject,child=r.detonations[1].subject;
 assert.equal(parent.fall,o.phase==='falling');assert.equal(child.fall,parent.fall);
 assert.equal(r.final.lander.fall,false);assert.equal(r.final.lander.stance,0);assert.equal(r.final.lander.dead,false);
 if(o.healing){
  // Genuine conventional parent damage first (not a fixture HP mutation).
  // The existing signed child path then heals that actual descending body.
  assert.equal(parent.hp,80);assert.equal(parent.stance,r.paradrop);assert(parent.alt>95&&parent.alt<97);
  assert.deepEqual(r.damage.filter(h=>h.name==='LANDER').map(h=>[h.tick,h.weapon,h.amount]),[[tick,'ParentHit',20]]);
  const changes=r.healthTransitions!;
  assert.equal(changes.length,2,'existing actual signed heal must not be filtered');
  assert.deepEqual([changes[0].prev,changes[0].current,changes[1].prev],[100,80,80]);
  assert.equal(changes[1].current,100);
  assert(changes.every(h=>h.tick===tick&&h.state.fall&&h.state.stance===r.paradrop&&h.state.alt>95));
  assert.equal(child.hp,changes[1].current);assert.equal(r.final.lander.hp,child.hp);
  return;
 }
 if(o.zeroBody){
  assert.equal(parent.hp,100);assert.equal(child.hp,100);
  assert.equal(parent.flashFrames,0);assert.equal(child.flashFrames,7);
  assert.equal(r.final.lander.hp,100);assert.equal(r.final.lander.flashFrames,0);
  assert.deepEqual(r.damage.filter(h=>h.name==='LANDER'),[]);
  return;
 }
 assert.equal(o.elevated,true);assert.equal(parent.tileZ,1);assert.equal(child.tileZ,1);assert.equal(child.onBridge,false);
 assert.equal(r.final.lander.tileZ,1);assert.equal(r.final.lander.relativeY,0);assert(r.final.lander.alt>100);
 assert(o.phase==='falling'?child.relativeY>95&&child.relativeY<97:child.relativeY===0);
 assert.equal(child.hp,80,'unqualified elevated terrain remains on prior route');
 assert.equal(r.final.lander.hp,80);
 assert.deepEqual(r.damage.filter(h=>h.name==='LANDER').map(h=>[h.tick,h.weapon,h.amount]),[[tick,'ChildHit',20]]);
},20000);
