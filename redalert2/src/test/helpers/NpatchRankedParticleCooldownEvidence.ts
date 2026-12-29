import assert from "node:assert/strict";
import {AttackState} from "@/game/gameobject/trait/AttackTrait";
import {OrderType} from "@/game/order/OrderType";
import {ActionType} from "@/game/action/ActionType";
import type {AuthoredRank,RankedAttachment,runRankedParticleCooldownProbe} from "./NpatchRankedParticleCooldownProbe";
export type RankedResult=ReturnType<typeof runRankedParticleCooldownProbe>;
export type RankedControl={stock:boolean;rank:AuthoredRank;bonus:boolean};
export const rankedControls:RankedControl[]=[];
for(const stock of [false,true]){
    for(const rank of [0,1,2] as const)rankedControls.push({stock,rank,bonus:true});
    for(const rank of [1,2] as const)rankedControls.push({stock,rank,bonus:false});
}
export const authoredAttachments=["short-system","long-system","short-maxec","long-maxec"] as const;
function checkAuthored(r:RankedResult){
    const m=r.meta,attached=r.attachment!=="none",long=r.attachment.startsWith("long"),system=r.attachment.endsWith("system");
    assert.equal(m.actualRank,r.rank);assert.equal(m.sourceOwner,"Blue");assert.equal(m.targetOwner,"Amber");
    assert.equal(m.rankMultiplier,r.rank&&r.bonus?0.5:1);
    assert.equal(m.baseRof,30);assert.equal(m.fireUp,4);
    assert.equal(m.rawAttached,attached?"MarkerSystem":null);
    assert.equal(m.weaponRuleIdentity,true);
    assert.equal(m.projectileAttached,null);assert.equal(m.useSparkParticles,false);
    assert.equal(m.systemId,"MarkerSystem");assert.equal(m.held,"MarkerParticle");
    assert.equal(m.systemBehavior,"Spark");assert.equal(m.particleBehavior,"Spark");assert.equal(m.registryTypes,1);
    assert.equal(m.lifetime,system?(long?60:5):null);
    assert.equal(m.maxEC,long?60:5);
}
function checkNoRuntimeParticles(r:RankedResult){
    // nextId is also inspected, so an emitted and expired particle cannot
    // vanish between the simulation samples without detection.
    for(const t of r.trace){
        assert.deepEqual(t.particles,{version:1,nextId:1,particles:[]});
        assert.deepEqual(t.particleDamage,[]);
    }
}
function checkOrdinaryTiming(r:RankedResult){
    const m=r.meta,rof=r.rank&&r.bonus?15:30,ticks=Array.from({length:4},(_,i)=>40+i*(rof+5));
    assert.equal(m.effectiveRof,rof);
    assert.equal(r.before.tick,35);assert.equal(r.before.hp,1000);
    assert.deepEqual(r.before.at,[22,22]);assert.equal(r.before.state,AttackState.Idle);
    assert.deepEqual(r.shots,ticks.map(tick=>({tick,source:m.actor,rank:r.rank,rof,cooldown:rof,name:"VISUALPROBE",target:m.target})));
    assert.deepEqual(r.impacts,ticks.map(tick=>({tick,at:[27,22]})));
    assert.deepEqual(r.hits,ticks.map(tick=>({tick,target:m.target,damage:10})));
    for(const tick of ticks){
        const warm=r.trace.filter(t=>t.tick>=tick-4&&t.tick<=tick);
        assert.equal(warm.length,5);assert.deepEqual(warm.map(t=>t.wait),[4,3,2,1,0]);
        assert(warm.every(t=>t.state===AttackState.FireUp&&t.target===m.target&&t.task==="AttackTask"&&t.cancellable===false&&t.weapon.cooldownTicks===0));
        if(tick!==ticks.at(-1)!){
            const cooldown=r.trace.filter(t=>t.tick>tick&&t.tick<=tick+rof);
            assert.deepEqual(cooldown.map(t=>t.weapon.cooldownTicks),Array.from({length:rof},(_,i)=>rof-i-1));
        }
    }
    assert.equal(r.lastShot.tick,ticks.at(-1)!+1);assert.equal(r.lastShot.hp,960);
    assert.equal(r.stopped.tick,r.lastShot.tick+2);assert.equal(r.after.tick,r.stopped.tick+70);
    assert.equal(r.trace.length,r.after.tick);
    assert(r.trace.every(t=>t.actorHp===300&&t.rank===r.rank&&t.at[0]===22&&t.at[1]===22));
    assert(r.trace.filter(t=>t.tick>=r.stopped.tick).every(t=>t.state===AttackState.Idle&&t.target===null&&t.task===null&&t.hp===960));
    assert.equal(r.after.weapon.cooldownTicks,0);
    const expected=[
        {tick:35,who:"Blue",type:ActionType.SelectUnits,print:`Select unit(s) [${m.actor}]`,bytes:[m.actor,0,0,0]},
        {tick:35,who:"Blue",type:ActionType.OrderUnits,print:"Attack order [obj: DEPOT, tile: 27,22]",bytes:[OrderType.Attack,4,27,0,22,0,0,m.target,0,0,0]},
        {tick:r.lastShot.tick,who:"Blue",type:ActionType.SelectUnits,print:`Select unit(s) [${m.actor}]`,bytes:[m.actor,0,0,0]},
        {tick:r.lastShot.tick,who:"Blue",type:ActionType.OrderUnits,print:"Stop order ",bytes:[OrderType.Stop,0]},
    ];
    assert.deepEqual(r.records,expected);
}
/** Positive, ordinary no-attachment regression. This is included in the
 * normal suite; it does not encode the missing B59 path as desired behavior. */
export function checkNonParticleRankControl(c:RankedControl,r:RankedResult){
    assert.equal(r.stock,c.stock);assert.equal(r.rank,c.rank);assert.equal(r.bonus,c.bonus);assert.equal(r.attachment,"none");
    checkAuthored(r);checkOrdinaryTiming(r);checkNoRuntimeParticles(r);
    return r.trace.length;
}
/** Standalone gap diagnostic only, deliberately NOT in normal regression
 * tests. When weapon-attached particle runtime support is implemented,
 * replace this absence diagnostic with actual B59 lifecycle qualification
 * rather than preserving the current missing feature. */
export function observeCurrentB59Gap(control:RankedResult,r:RankedResult,attachment:Exclude<RankedAttachment,"none">){
    assert.equal(r.stock,control.stock);assert.equal(r.rank,control.rank);assert.equal(r.bonus,true);
    assert.equal(control.attachment,"none");assert.equal(r.attachment,attachment);
    checkAuthored(r);
    assert.equal(r.meta.typedAttached,null);
    assert(attachment.startsWith("long")?r.meta.maxEC!>r.meta.baseRof:r.meta.maxEC!<r.meta.effectiveRof);
    checkOrdinaryTiming(r);checkNoRuntimeParticles(r);
    assert.deepEqual(r.trace,control.trace);
    assert.deepEqual(r.records,control.records);assert.deepEqual(r.shots,control.shots);
    assert.deepEqual(r.impacts,control.impacts);assert.deepEqual(r.hits,control.hits);
    return {classification:"unqualified-missing-weapon-attached-particle-lifecycle",matchedTicks:r.trace.length};
}
