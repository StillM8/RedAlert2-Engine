import assert from 'node:assert/strict';
import type {Case,runShrapnelParadrop} from './NpatchShrapnelParadrop';
export const shrapnelParadropCases:Case[]=[
 {edition:"extended-169",route:"child",phase:"falling"},
 {edition:"extended-169",route:"child",phase:"landed"},
 {edition:"extended-169",route:"direct",phase:"falling"},
 {edition:"none",route:"child",phase:"falling"},
 {edition:"none",route:"child",phase:"landed"},
 {edition:"extended-169",route:"child",phase:"falling",mixed:true},
 {edition:"extended-169",route:"child",phase:"falling",ripple:true},
 {edition:"extended-169",route:"child",phase:"falling",late:true},
];
export function verifyShrapnelParadrop(r:ReturnType<typeof runShrapnelParadrop>){
 const {orders,records,cold,coldRecords,...live}=r,o=r.o,child=o.route==='child',fall=o.phase==='falling';
 assert.deepEqual(cold,live);assert.deepEqual(coldRecords,records);
 assert.equal(r.profile,o.edition);assert.equal(r.phobosProfile,o.mixed?'0.4.0.2':'none');
 assert.deepEqual(r.launches,[{tick:30,owner:'Blue',cell:[24,22]}]);
 const s=r.spawns[0];assert.equal(r.spawns.length,1);assert.equal(s.tick,110);
 assert.deepEqual([s.unit.id,s.unit.name,s.unit.cell,s.unit.hp,s.unit.stance],[9,'LANDER',[24,18],100,r.paradrop]);assert(s.unit.alt>255);
 const a=orders[0],tick=fall?(o.late?142:130):144;
 assert.equal(orders.length,1);assert.equal(a.tick,tick);assert.equal(a.subject.fall,fall);
 assert.equal(a.subject.stance,fall?r.paradrop:0);assert.equal(a.subject.hp,100);
 assert.deepEqual(records.map(x=>[x.tick,x.player,x.type,x.data]),[
  [30,0,12,[0,2,24,0,22,0]],
  [tick,1,8,[3,0,0,0]],
  [tick,1,9,[2,4,child?25:24,0,child?18:19,0,0,child?4:5,0,0,0]]]);
 assert.equal(r.shots.length,1);assert.equal(r.shots[0].tick,tick);assert.equal(r.shots[0].weapon,child?'ParentHit':'DirectHit');
 assert.equal(r.bullets.length,child?2:1);assert.equal(r.bullets[0].source,r.watcher);assert.equal(r.bullets[0].shrapnel,false);
 assert.equal(r.bullets[0].id,10);assert.equal(r.bullets[0].owner,'Amber');
 if(child){
  const b=r.bullets[1];assert.deepEqual([b.id,b.tick,b.weapon,b.source,b.owner,b.shrapnel,b.targetId,b.targetCell],[11,tick,'ChildHit',null,'Amber',true,5,[24,19]]);
  assert.deepEqual([r.bullets[0].targetId,r.bullets[0].targetCell],[4,[25,18]]);
  assert.deepEqual(r.detonations.map(d=>[d.tick,d.warhead,d.cell]),[[tick,'ParentWH',[25,18]],[tick,'ChildWH',[24,19]]]);
  assert.deepEqual(r.damage.filter(d=>d.name!=='LANDER').map(d=>[d.name,d.amount,d.weapon]),[['CENTER',1,'ParentHit'],['NEIGHBOR',20,'ChildHit'],['CENTER',20,'ChildHit']]);
  assert.equal(r.final.center.hp,279);
 }else{
  assert.deepEqual([r.bullets[0].targetId,r.bullets[0].weapon],[5,'DirectHit']);
  assert.deepEqual(r.detonations.map(d=>[d.tick,d.warhead,d.cell]),[[tick,'ChildWH',[24,19]]]);
  assert.deepEqual(r.damage.filter(d=>d.name!=='LANDER').map(d=>[d.name,d.amount,d.weapon]),[['NEIGHBOR',20,'DirectHit'],['CENTER',20,'DirectHit']]);
  assert.equal(r.final.center.hp,280);
 }
 assert.equal(r.final.neighbor.hp,280);
 assert.equal(r.detonations.at(-1)!.subject.fall,fall);
 assert.equal(r.detonations.at(-1)!.subject.stance,fall?r.paradrop:0);
 const height=r.detonations.at(-1)!.subject.alt;
 assert(fall?(o.late?height>0&&height<1:height>95&&height<97):height===0);
 if(o.ripple)assert.deepEqual(r.detonations.map(d=>d.rippleRadius),[0,5]);
 const protect=child&&fall&&o.edition==='extended-169'&&!o.mixed&&!o.ripple;
 const hits=r.damage.filter(d=>d.name==='LANDER');
 assert.equal(hits.length,protect?0:1,'actual child damage during canonical falling state');
 if(!protect){const h=hits[0];assert.deepEqual([h.weapon,h.amount,h.owner,h.state.fall,h.state.stance],[child?'ChildHit':'DirectHit',20,'Amber',fall,fall?r.paradrop:0]);}
 assert.equal(r.final.lander.hp,protect?100:80);
 assert.equal(r.final.lander.alt,0);assert.equal(r.final.lander.stance,0);assert.equal(r.final.lander.fall,false);assert.equal(r.final.lander.dead,false);
 assert.equal(r.final.next,child?12:11);
}
