import assert from 'node:assert/strict';
import {LocomotorType} from '@/game/type/LocomotorType';
import {BuildStatus} from '@/game/gameobject/Building';
import {TerrainType} from '@/engine/type/TerrainType';
import {QueueStatus} from '@/game/player/production/ProductionQueue';
import {UpdateType} from '@/game/action/UpdateQueueAction';
import type {observeOrdinaryNavalBuildUpPlacement, NavalBuildUpResearchOptions} from './OrdinaryNavalBuildUpPlacementResearch';

type Result=ReturnType<typeof observeOrdinaryNavalBuildUpPlacement>;
type Snapshot=Result['final'];
function paidHead(s:Snapshot,quantity:number,bank:number) {
    assert.equal(s.queue.status,QueueStatus.Ready);
    assert.equal(s.queue.size,quantity);
    assert.equal(s.headQuantity,quantity);
    assert.equal(s.samePaidItem,true);
    assert.equal(s.credits,bank);
    const item=s.queue.items[0];
    assert.deepEqual([item.technoTypeName,item.quantity,item.creditsEach,item.creditsSpent,item.progress],['SKIFF',quantity,300,300,1]);
}
function equalProduction(a:Snapshot,b:Snapshot) {
    for(const k of ['built','history','credits','nextId','queue','births','spawns','createCues','paidCues','deaths','owned'] as const)
        assert.deepEqual(a[k],b[k],k);
}
export function verifyNavalBuildUp(r:Result,o:NavalBuildUpResearchOptions) {
    const c=r.capture, h=c.held, p=c.placed, f=r.final, mode=o.mode;
    const a=p.a!,b=p.b!;
    assert.deepEqual(r.errors,[]); assert.deepEqual(r.autonomousOrders,[]);
    assert.equal(r.ai,!o.human);
    if(o.shipLocomotor)assert.equal(r.parsedShipLocomotor,LocomotorType.Ship);
    assert.deepEqual(r.wire.slice(0,2).map(w=>[w.kind,w.quantity,w.size,w.max]),[[UpdateType.Add,3,3,7],[UpdateType.AddNext,9,7,7]]);
    paidHead(h,2,1200); equalProduction(c.beforeHold,h);
    assert.equal(h.built,5); assert.equal(h.history,o.limit<0?5:0);assert.equal(h.owned.length,5);
    const structure=c.constructionReady.structures.items[0];
    assert.deepEqual([structure.technoTypeName,structure.quantity,structure.creditsSpent,structure.progress],['FIELD_B',1,200,1]);
    paidHead(p,2,1000);assert.equal(p.nextId,h.nextId+1);assert.equal(b.id,h.nextId);assert.equal(p.primary,a.id);
    assert.equal(b.owner,r.actor);assert.equal(b.custom,false);assert.equal(b.explicit,mode==='explicit-control');assert.equal(b.status,BuildStatus.BuildUp);
    assert.deepEqual(r.placementEvents,[{id:b.id,tick:925,owner:r.actor,status:BuildStatus.BuildUp,at:[34,26]}]);
    if(mode==='keep-primary'){assert.deepEqual(r.primaryEvents,[]);assert.equal(c.keptA.primary,a.id);}
    else {
        assert.deepEqual(r.primaryEvents[0],{id:b.id,tick:926,owner:r.actor,status:BuildStatus.BuildUp});
        assert.equal(c.selectedB.primary,b.id);
    }
    if(mode!=='cancel-buildup')assert.deepEqual(r.statusEvents,[{id:b.id,tick:1600,status:BuildStatus.Ready}]);
    else assert.deepEqual(r.statusEvents,[]);
    assert.equal(r.waterTiles,mode==='legal-open'?11:9);
    const legal=p.legalB!;
    assert.deepEqual(legal.internal,[33,26]);assert.deepEqual(legal.legal,mode==='legal-open'?[33,26]:null);
    assert.equal(f.built,r.births.length);assert.equal(f.history,o.limit<0?f.built:0);
    assert.equal(new Set(r.births.map(u=>u.id)).size,f.built);
    assert(r.births.every(u=>u.paid&&u.cost===300&&u.value===300&&u.terrain===TerrainType.Water&&u.passable>0&&u.obstacles.length===0&&u.actualFactory));
    if(o.underwater){assert(r.births.every(u=>u.submergible&&u.submergedAtBirth===false));assert(f.owned.every(u=>u.submerged===true));}
    assert.equal(f.owned.length,f.built-r.deaths.length);assert(f.owned.every(u=>u.terrain===TerrainType.Water));
    assert.equal(new Set(f.owned.map(u=>u.at.join(','))).size,f.owned.length);
    assert.deepEqual(r.spawns,r.births.map(u=>({id:u.id,tick:u.tick,at:u.at})));
    assert.deepEqual(r.createCues,r.births.flatMap(u=>[r.actor,r.enemy].map(listener=>({listener,key:'AuthoredNavalCreateCue',id:u.id,tick:u.tick}))));
    assert.deepEqual(r.paidCues,o.phobos?r.births.map(u=>({listener:r.actor,key:'AuthoredNavalPaidCue',tick:u.tick})):[]);
    assert(Object.values(c).every(s=>s.selectedBudget===null&&s.groupBudget===null));
    const early=r.births.slice(5);
    if(mode==='legal-open'){
        assert.equal(legal.terrain,TerrainType.Water);assert.equal(legal.passable,1);
        assert.deepEqual(early.map(u=>[u.id,u.tick,u.at,u.actualFactory.id,u.actualFactory.status,u.headQuantity,u.fromOriginalHeldQuantity,u.bankAtBirth]),
            [[p.nextId,926,[33,26],b.id,BuildStatus.BuildUp,2,true,1000],[p.nextId+1,981,[33,26],b.id,BuildStatus.BuildUp,1,false,700]]);
        assert.equal(f.queue.status,QueueStatus.Idle);assert.equal(f.credits,700);return;
    }
    // No new allocation, owner registration or cues while the actual winner is blocked.
    const selected=c.selectedB??c.keptA;equalProduction(selected,p);paidHead(selected,2,1000);
    if(c.transitionWindow){equalProduction(c.transitionWindow,p);paidHead(c.transitionWindow,2,1000);}
    if(mode==='hold'||mode==='keep-primary'||mode==='explicit-control'){
        for(const s of [c.completed,c.afterCompletionHold,f]){equalProduction(s,p);paidHead(s,2,1000);}
        assert.equal(f.primary,mode==='keep-primary'?a.id:b.id);assert.equal(f.legalB!.legal,null);
        assert.equal(f.routed,mode==='explicit-control');assert.equal(f.routedWinner,mode==='explicit-control'?a.id:null);return;
    }
    if(mode==='cancel-buildup'||mode==='cancel-ready'){
        if(mode==='cancel-ready'){equalProduction(c.completed,p);paidHead(c.completed,2,1000);}
        assert.equal(c.cancelled.b!.status,mode==='cancel-ready'?BuildStatus.Ready:BuildStatus.BuildUp);
        assert.deepEqual(r.wire.slice(2).map(w=>[w.kind,w.quantity,w.size]),[[UpdateType.Cancel,2,0]]);
        assert.equal(f.credits,1300);assert.equal(f.nextId,p.nextId);assert.equal(f.queue.status,QueueStatus.Idle);assert.equal(f.built,5);
        equalProduction(c.cancelled,f);
        for(const k of ['owned','births','spawns','createCues','paidCues','history','deaths'] as const)assert.deepEqual(f[k],p[k]);
        return;
    }
    // An actual hostile kill frees one cell. Its projectile may legitimately allocate an ID.
    assert.equal(r.deaths.length,1);assert.equal(r.deaths[0].id,r.lost);assert.equal(f.enemyKills,1);
    assert.equal(early.length,1);assert(r.openingBirthObserved);assert.equal(f.built,6);
    if(mode==='alternate'){
        paidHead(c.blockedBeforeAlternate,2,1000); assert.equal(c.blockedBeforeAlternate.births.length,5);
        assert.equal(c.blockedBeforeAlternate.legalB!.legal,null);assert.equal(c.selectedA.primary,a.id);
    }
    if(mode==='loss-ready'){equalProduction(c.completed,p);paidHead(c.completed,2,1000);}
    const birth=early[0];assert.equal(birth.actualFactory.id,mode==='alternate'?a.id:b.id);
    assert.equal(birth.actualFactory.status,mode==='loss-buildup'?BuildStatus.BuildUp:BuildStatus.Ready);
    assert.equal(birth.fromOriginalHeldQuantity,true);assert.equal(birth.headQuantity,2);assert.equal(birth.bankAtBirth,1000);
    assert.deepEqual(r.lossCell,mode==='alternate'?[25,26]:[29,26]);assert.deepEqual(birth.at,r.lossCell);
    assert(birth.tick>=r.deaths[0].tick);paidHead(f,1,700);assert.equal(f.nextId,c.afterOpening.nextId);
}
