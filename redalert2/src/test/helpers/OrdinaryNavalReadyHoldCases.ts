import assert from 'node:assert/strict';
import {TerrainType} from '@/engine/type/TerrainType';
import {QueueStatus} from '@/game/player/production/ProductionQueue';
import {BuildStatus} from '@/game/gameobject/Building';
import {UpdateType} from '@/game/action/UpdateQueueAction';
import type {NavalHoldOptions,runOrdinaryNavalReadyHold} from './OrdinaryNavalReadyHold';
type Result=ReturnType<typeof runOrdinaryNavalReadyHold>;
type Snapshot=Result['held'];
export const navalHoldCases:NavalHoldOptions[]=[];
for(const edition of ['none','extended-169'] as const)for(const phobos of [false,true])for(const limit of [7,-7]){
    navalHoldCases.push({edition,phobos,limit,mode:'hold'});
}
for(const edition of ['none','extended-169'] as const)for(const limit of [7,-7]){
    navalHoldCases.push({edition,limit,mode:'hold',factories:1});
    navalHoldCases.push({edition,limit,mode:'hold',human:true});
}
// Signed quota controls do not change when the NPatch switch is disabled.
navalHoldCases.push({edition:'extended-169',limit:-7,mode:'hold',limitSwitch:false});
for(const edition of ['none','extended-169'] as const){
    for(const mode of ['open','cancel','switch'] as const)navalHoldCases.push({edition,limit:-7,mode});
    navalHoldCases.push({edition,limit:7,mode:'cancel',human:true});
    navalHoldCases.push({edition,limit:7,mode:'wide',gate:true});
}
navalHoldCases.push({edition:'extended-169',phobos:true,limit:-7,mode:'open'});
navalHoldCases.push({edition:'none',phobos:true,limit:-7,mode:'wide'});
function stable(a:Snapshot,b:Snapshot){const {tick:_a,...before}=a,{tick:_b,...after}=b;assert.deepEqual(after,before);}
function physical(r:Result,o:NavalHoldOptions){
    assert.equal(r.ai,!o.human);assert.deepEqual(r.autonomousShipOrders,[]);
    assert.equal(r.initial.yards.length,o.factories??2);assert.equal(r.initial.credits,3000);assert.equal(r.initial.built,0);assert.equal(r.initial.history,0);
    assert.deepEqual(r.wire.slice(0,2).map(w=>[w.kind,w.quantity,w.size]),[[UpdateType.Add,3,3],[UpdateType.AddNext,9,7]]);
    const a=r.after;assert(a.yards.every(f=>f.status===BuildStatus.Ready&&f.health===10000));
    assert.equal(a.built,a.births.length);assert.equal(a.history,o.limit<0?a.built:0);
    assert.equal(new Set(a.births.map(b=>b.id)).size,a.built);
    assert(a.births.every(b=>b.paid===300&&b.value===300&&b.terrain===TerrainType.Water&&b.passableSpeed>0&&b.obstacleIds.length===0&&b.actualFactory===b.primary));
    assert(a.owned.every(u=>u.spawned&&u.terrain===TerrainType.Water));
    assert.equal(new Set(a.owned.map(u=>u.at.join(','))).size,a.owned.length);
    assert.equal(a.owned.length,a.built-a.deaths.length);assert.equal(a.credits,3000-300*a.built-(a.queue.items[0]?.creditsSpent??0));
    assert(r.obstacles.checked>0&&r.obstacles.blocked>0&&r.obstacles.open>0&&r.obstacles.static>0);
    assert.deepEqual(r.obstacles.disagreements,[]);
    if(o.gate){assert(r.obstacles.gate>0);assert(r.obstacles.reserved>0);}
}
export function verifyNavalHold(r:Result,o:NavalHoldOptions){
    physical(r,o);
    if(o.mode==='wide'){
        assert.equal(r.after.built,7);assert.equal(r.after.credits,900);assert.equal(r.after.queue.size,0);assert.equal(r.after.queue.status,QueueStatus.Idle);
        assert.equal(r.after.births.filter(b=>b.fromHeldTicket).length,0);return;
    }
    const n=o.factories===1?5:4,h=r.held;
    assert.equal(r.waterCount,o.mode==='switch'?9:8);assert.equal(h.built,n);assert.equal(h.owned.length,n);assert.equal(h.credits,3000-300*(n+1));
    assert.equal(h.history,o.limit<0?n:0);assert.equal(h.queue.size,7-n);assert.equal(h.queue.status,QueueStatus.Ready);
    assert.equal(h.queue.items[0].creditsEach,300);assert.equal(h.queue.items[0].creditsSpent,300);assert.equal(h.queue.items[0].progress,1);
    assert.equal(h.queue.items.slice(1).reduce((sum,i)=>sum+i.creditsSpent,0),0);
    assert.equal(r.sameHeldTicket,true);assert.equal(h.tick-r.before.tick,100);stable(r.before,h);
    assert.equal(h.primary,r.initial.primary);assert(h.births.every(b=>b.actualFactory===h.primary&&!b.fromHeldTicket));
    if(o.mode==='hold'){stable(h,r.after);return;}
    assert.equal(r.sameBeforeActionTicket,true);
    const a=r.afterAction;
    if(o.mode==='cancel'){
        assert.deepEqual(r.wire.slice(2).map(w=>[w.kind,w.quantity,w.size]),[[UpdateType.Cancel,7-n,0]]);
        assert.equal(a.built,n);assert.equal(a.history,h.history);assert.equal(a.credits,h.credits+300);assert.equal(a.queue.size,0);assert.equal(a.queue.status,QueueStatus.Idle);
        assert.deepEqual(a.owned,h.owned);assert.deepEqual(a.births,h.births);assert.equal(a.nextObjectId,h.nextObjectId);stable(a,r.after);return;
    }
    assert.equal(a.built,n+1);assert.equal(a.queue.size,6-n);assert.equal(r.after.built,n+1);
    const newBirth=a.births[n];assert(newBirth.fromHeldTicket);assert.equal(newBirth.bankAtBirth,h.credits);assert.equal(r.after.births.filter(b=>b.fromHeldTicket).length,1);
    assert.equal(a.history,o.limit<0?n+1:0);assert.equal(r.after.queue.status,QueueStatus.Ready);assert.equal(r.after.queue.items[0].creditsSpent,300);
    assert.equal(r.after.credits,h.credits-300);assert.equal(r.after.nextObjectId,a.nextObjectId);
    if(o.mode==='open'){
        assert(r.lost!==null);assert(h.owned.some(u=>u.id===r.lost));assert.equal(a.enemyKills,1);assert.equal(a.deaths.length,1);assert.equal(a.deaths[0].id,r.lost);
        assert(newBirth.tick>=a.deaths[0].tick);assert.deepEqual(newBirth.at,h.owned.find(u=>u.id===r.lost)!.at);
        assert.equal(newBirth.actualFactory,h.primary);assert.equal(a.primary,h.primary);
    }else{
        assert.equal(a.deaths.length,0);assert.equal(a.primary,h.yards.find(f=>f.name==='FIELD_B')!.id);assert.notEqual(a.primary,h.primary);
        assert.equal(newBirth.actualFactory,a.primary);assert.equal(newBirth.factoryName,'FIELD_B');assert.deepEqual(newBirth.at,[34,26]);assert.equal(newBirth.id,h.nextObjectId);assert.equal(a.nextObjectId,h.nextObjectId+1);
    }
}
