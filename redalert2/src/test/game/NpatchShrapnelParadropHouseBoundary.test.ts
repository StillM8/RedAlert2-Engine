import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {runShrapnelParadrop,type Case} from '../helpers/NpatchShrapnelParadrop';
const cases:Case[]=[
 {edition:"extended-169",route:"child",phase:"falling",house:"enemies"},
 {edition:"extended-169",route:"child",phase:"falling",house:"npatch-mask"},
 {edition:"extended-169",route:"child",phase:"falling",house:"owner"},
 {edition:"extended-169",route:"child",phase:"falling",house:"ally"},
];
for(const o of cases)test('retain actual shrapnel house-filter flash-only route '+o.house,()=>{
 const r=runShrapnelParadrop(o);
 console.log("B48_HOUSE_WORLD "+JSON.stringify(r));
 const {orders,records,cold,coldRecords,...live}=r;
 assert.deepEqual(cold,live);assert.deepEqual(coldRecords,records);
 const allied=o.house==='ally',own=o.house==='owner',masked=o.house==='enemies'||o.house==='npatch-mask';
 const owner=own?'Amber':'Blue',source=allied?'Azure':'Amber';
 assert.deepEqual(r.launches,[{tick:30,owner,cell:[24,22]}]);assert.equal(r.spawns.length,1);
 assert.deepEqual([r.spawns[0].tick,r.spawns[0].unit.owner,r.spawns[0].unit.cell,r.spawns[0].unit.id],[110,owner,[24,18],allied?10:9]);
 assert.deepEqual(records.map(x=>[x.tick,x.player,x.type]),[[30,own?1:0,12],[130,allied?2:1,8],[130,allied?2:1,9]]);
 assert.deepEqual(r.bullets.map(b=>[b.tick,b.weapon,b.owner,b.shrapnel,b.targetId,b.targetCell]),
  [[130,'ParentHit',source,false,4,[25,18]],[130,'ChildHit',source,true,5,[24,19]]]);
 assert.equal(r.bullets[1].source,null);assert.equal(r.shots.length,1);
 assert.deepEqual(r.detonations.map(d=>[d.tick,d.warhead,d.owner,d.cell]),[[130,'ParentWH',source,[25,18]],[130,'ChildWH',source,[24,19]]]);
 const parent=r.detonations[0],child=r.detonations[1];
 assert.deepEqual(child.houseWitness,{source,victim:owner,allied,reverseAllied:allied,canAffect:!masked});
 assert.equal(child.subject.owner,owner);assert.equal(child.subject.fall,true);assert.equal(child.subject.stance,r.paradrop);assert(child.subject.alt>95&&child.subject.alt<97);
 assert.equal(parent.subject.hp,100);assert.equal(child.subject.hp,100);
 assert.equal(parent.subject.flashFrames,0);assert.equal(child.subject.flashFrames,7,'preserve preexisting flash-only house-filter impact');
 assert.equal(r.final.lander.hp,100);assert.equal(r.final.lander.flashFrames,0);assert.equal(r.final.lander.fall,false);
 assert.deepEqual(r.damage.filter(h=>h.name==='LANDER'),[]);
 assert.equal(r.final.center.hp,masked?299:279);assert.equal(r.final.neighbor.hp,masked?300:280);
},20000);
