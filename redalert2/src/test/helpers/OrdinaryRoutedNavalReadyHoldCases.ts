import assert from 'node:assert/strict';
import {LocomotorType} from '@/game/type/LocomotorType';
import {TerrainType} from '@/engine/type/TerrainType';
import {QueueStatus} from '@/game/player/production/ProductionQueue';
import {BuildStatus} from '@/game/gameobject/Building';
import {UpdateType} from '@/game/action/UpdateQueueAction';
import type {RoutedNavalHoldOptions,runOrdinaryRoutedNavalReadyHold} from './OrdinaryRoutedNavalReadyHold';
type Result=ReturnType<typeof runOrdinaryRoutedNavalReadyHold>;
type Snapshot=Result['held'];
export const routedNavalCases:RoutedNavalHoldOptions[]=[];
for(const edition of ['none','extended-169'] as const)for(const phobos of [false,true]){
    routedNavalCases.push({edition,phobos,limit:-7,mode:'hold'});
    routedNavalCases.push({edition,phobos,limit:7,mode:'open'});
}
for(const edition of ['none','extended-169'] as const){
    routedNavalCases.push({edition,human:true,limit:7,mode:'hold'});
    routedNavalCases.push({edition,human:true,limit:-7,mode:'cancel'});
}
routedNavalCases.push({edition:'extended-169',limit:-7,limitSwitch:false,mode:'open'});
routedNavalCases.push({edition:'none',limit:-7,mode:'cancel'});
routedNavalCases.push({edition:'none',phobos:true,limit:-7,mode:'cancel'});
function production(s:Snapshot){return {credits:s.credits,built:s.built,history:s.history,nextId:s.nextId,owned:s.owned,queue:s.queue,births:s.births,spawns:s.spawns,createCues:s.createCues,paidCues:s.paidCues,deaths:s.deaths,enemyKills:s.enemyKills};}
routedNavalCases.push({edition:'none',limit:7,human:true,mode:'hold',underwater:true});
for(const underwater of [false,true])for(const mode of ['hold','open','cancel'] as const)routedNavalCases.push({edition:'none',human:true,limit:7,mode,underwater,shipLocomotor:true});
function physical(r:Result,o:RoutedNavalHoldOptions){
 const a=r.after;assert.equal(r.ai,!o.human);
 if(o.shipLocomotor)assert.equal(r.parsedShipLocomotor,LocomotorType.Ship);assert.deepEqual(r.autonomousOrders,[]);
 assert.deepEqual(r.wire.slice(0,2).map(w=>[w.kind,w.quantity,w.size,w.max]),[[UpdateType.Add,3,3,7],[UpdateType.AddNext,9,7,7]]);
 assert.equal(a.built,a.births.length);assert.equal(a.history,o.limit<0?a.built:0);assert.equal(a.credits,3000-300*a.built-(a.queue.items[0]?.creditsSpent??0));
 assert.equal(a.a.status,BuildStatus.Ready);assert.equal(a.b.status,BuildStatus.Ready);assert.equal(a.a.health,10000);assert.equal(a.b.health,10000);
 assert.equal(new Set(a.births.map(b=>b.id)).size,a.built);assert.equal(new Set(a.owned.map(u=>u.at.join(','))).size,a.owned.length);
 assert(a.owned.every(u=>u.terrain===TerrainType.Water));assert.equal(a.owned.length,a.built-a.deaths.length);
 assert(a.births.every(b=>b.terrain===TerrainType.Water&&b.passable>0&&b.obstacles.length===0&&b.paid&&b.cost===300&&b.value===300&&b.actualFactory===a.a.id&&b.actualFactoryStatus===BuildStatus.Ready));
 if(o.underwater){assert(a.births.every(b=>b.submergible&&b.submergedAtBirth===false));assert(a.owned.every(u=>u.submerged===true));}
 assert.deepEqual(a.spawns,a.births.map(b=>({id:b.id,tick:b.tick,at:b.at})));
 // The actual production/spawn SoundHandler callbacks emit symbolic keys;
 // never assert PCM, device playback or audible native parity.
 assert.deepEqual(a.createCues,a.births.flatMap(b=>[r.actor,r.enemy].map(listener=>({listener,key:'AuthoredNavalCreateCue',id:b.id,tick:b.tick}))));
 assert.deepEqual(a.paidCues,o.phobos?a.births.map(b=>({listener:r.actor,key:'AuthoredNavalPaidCue',tick:b.tick})):[]);
 for(const s of [r.initial,r.admitted,r.before,r.held,r.transferred,r.beforePrimary,r.selected,r.routedHold,r.afterAction,a])assert.equal(s.selectedBudget,null);
}
export function verifyRoutedNavalHold(r:Result,o:RoutedNavalHoldOptions){
 physical(r,o);
 const h=r.held,t=r.transferred,p=r.selected,held=r.routedHold,a=r.afterAction;
 assert.equal(r.initial.a.owner,r.actor);assert.equal(r.initial.b.owner,r.enemy);assert(!r.initial.a.explicit&&!r.initial.a.custom);assert(r.initial.b.explicit&&!r.initial.b.custom);
 assert.equal(h.credits,1500);assert.equal(h.built,4);assert.equal(h.owned.length,4);assert.equal(h.history,o.limit<0?4:0);assert.equal(h.queue.size,3);assert.equal(h.queue.status,QueueStatus.Ready);assert.equal(h.queue.items[0].creditsSpent,300);assert.equal(h.queue.items[0].progress,1);assert(h.sameHeld);
 assert.deepEqual(production(r.before),production(h));
 assert.deepEqual(r.ownerEvents,[{id:h.b.id,tick:900,previous:r.enemy,owner:r.actor,status:BuildStatus.Ready}]);assert.equal(t.flag,true);assert.equal(t.b.owner,r.actor);assert.equal(t.primary,h.a.id);assert.equal(t.routed,true);assert.equal(t.winner,h.a.id);
 assert.equal(r.primaryEvents.length,1);assert.equal(r.primaryEvents[0].id,h.b.id);assert.equal(r.primaryEvents[0].owner,r.actor);assert.equal(r.primaryEvents[0].status,BuildStatus.Ready);
 assert.equal(p.primary,h.b.id);assert.equal(p.routed,true);assert.equal(p.winner,h.a.id);assert.equal(held.winner,h.a.id);assert.equal(held.primary,h.b.id);
 for(const s of [t,r.beforePrimary,p,held]){assert(s.sameHeld);assert.deepEqual(production(s),production(h));}
 if(o.mode==='hold'){assert.deepEqual(production(r.after),production(held));return;}
 if(o.mode==='cancel'){
    assert.deepEqual(r.wire.slice(2).map(w=>[w.kind,w.quantity,w.size,w.max]),[[UpdateType.Cancel,3,0,7]]);
    assert.equal(a.credits,1800);assert.equal(a.queue.status,QueueStatus.Idle);assert.equal(a.queue.size,0);assert.equal(a.nextId,held.nextId);assert.equal(a.built,4);assert.equal(a.history,held.history);
    for(const k of ['births','spawns','createCues','paidCues','owned','deaths'] as const)assert.deepEqual(a[k],held[k]);assert.deepEqual(production(r.after),production(a));return;
 }
 assert(r.lost!==null);assert.equal(a.enemyKills,1);assert.equal(a.deaths.length,1);assert.equal(a.deaths[0].id,r.lost);
 const birth=a.births[4];assert.equal(a.built,5);assert.equal(r.after.built,5);assert.equal(r.after.history,o.limit<0?5:0);
 assert.equal(birth.actualFactory,h.a.id);assert.equal(birth.primary,h.b.id);assert.equal(birth.routed,true);assert(birth.fromHeldTicket);assert.equal(birth.bankAtBirth,held.credits);assert.deepEqual(birth.at,r.lossCell);
 assert(birth.tick>=a.deaths[0].tick);assert.equal(r.after.births.filter(b=>b.fromHeldTicket).length,1);assert.equal(r.after.nextId,a.nextId);assert.equal(r.after.queue.size,2);assert.equal(r.after.queue.status,QueueStatus.Ready);assert.equal(r.after.queue.items[0].creditsSpent,300);assert.equal(r.after.credits,1200);
 assert.equal(r.after.primary,h.b.id);assert.equal(r.after.winner,h.a.id);
}
