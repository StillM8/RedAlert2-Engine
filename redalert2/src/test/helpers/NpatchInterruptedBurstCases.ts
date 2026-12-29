import assert from "node:assert/strict";
import {ActionType} from "@/game/action/ActionType";
import {OrderType} from "@/game/order/OrderType";
import {AttackState} from "@/game/gameobject/trait/AttackTrait";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import type {InterruptedBurstKind,InterruptedBurstMode,runInterruptedBurst} from "./NpatchInterruptedBurst";
export type BurstCase={stock:boolean;kind:InterruptedBurstKind;mode:InterruptedBurstMode};
export const interruptedCases:BurstCase[]=[];
for(const stock of [false,true])for(const kind of ["vehicle","infantry"] as const)
    for(const mode of ["stop","self-kill","other-kill","continue","other-stop"] as const)
        interruptedCases.push({stock,kind,mode});
export type BurstResult=ReturnType<typeof runInterruptedBurst>;
type Sample=BurstResult["after"];
const checkIdle=(s:Sample)=>{
    assert.equal(s.state,AttackState.Idle);assert.equal(s.firing,false);assert.equal(s.activeTarget,null);
    assert.equal(s.weapon.burstsLeft,0);assert.equal(s.weapon.burstIndex,0);
};
const checkSettled=(s:Sample)=>{
    checkIdle(s);assert.equal(s.task,null);assert.deepEqual(s.tasks.tasks,[]);assert.deepEqual(s.tasks.orders,[]);
};
const checkShots=(actual:any[],ticks:number[],target:number,source:number)=>{
    assert.deepEqual(actual.map(f=>f.tick),ticks);
    assert(actual.every(f=>f.source===source&&f.target===target&&f.weapon==="BURSTPROBE"&&f.owner==="Blue"));
    assert.deepEqual(actual.map((f,i)=>[f.burst.burstsLeft,f.burst.burstIndex,f.burst.cooldownTicks]),
        ticks.map((_,i)=>[[4,0,10],[3,1,9],[2,2,8],[1,3,7],[0,0,30]][i%5]));
};
export function checkInterruptedBurst(c:BurstCase,r:BurstResult){
    const {source,finisher,target,other}=r.ids,mode=c.mode,infantry=c.kind==="infantry",
        uninterrupted=mode==="continue"||mode==="other-stop",killed=mode==="self-kill"||mode==="other-kill";
    const initial=mode==="self-kill"?25:mode==="other-kill"?60:1000;
    assert.equal(r.stock,c.stock);assert.equal(r.mode,mode);assert.equal(r.kind,c.kind);
    assert.deepEqual(r.meta,{sourceOwner:"Blue",finisherOwner:"Blue",targetOwner:"Amber",otherOwner:"Amber",
        infantry,vehicle:!infantry,burst:5,rof:30,delays:[10,9,8,7],primary:"BURSTPROBE",passive:false,
        initialHp:[initial,1000],zone:ZoneType.Ground});
    assert.equal(r.firstOrderAt,35);assert.equal(r.interruptedAt,46);assert.equal(r.live.tick,46);
    assert.deepEqual(r.activeSelection,[source]);assert.equal(r.live.emitted,2);assert.equal(r.live.impacts,2);
    assert.equal(r.live.state,AttackState.JustFired);assert.equal(r.live.firing,true);
    assert.equal(r.live.activeTarget,target);assert.equal(r.live.task,"AttackTask");
    assert.deepEqual([r.live.weapon.burstsLeft,r.live.weapon.burstIndex,r.live.weapon.cooldownTicks],[3,1,8]);
    assert.deepEqual(r.live.target,{hp:initial-20,spawned:true,destroyed:false});
    assert.equal(r.post.state.tick,47);assert.deepEqual(r.post.canonical,mode==="other-stop"||mode==="other-kill"?[finisher]:[source]);
    if(mode==="stop"){
        checkIdle(r.post.state);
        assert.equal(r.post.state.weapon.cooldownTicks,29);
    }else{
        assert.equal(r.post.state.activeTarget,target);assert.equal(r.post.state.weapon.burstsLeft,3);
    }
    const count=uninterrupted?10:mode==="self-kill"?3:2;
    const oldTicks=[35,45,54,62,69,99,109,118,126,133].slice(0,count);
    const oldShots=r.shots.filter(f=>f.source===source&&f.target===target),newShots=r.shots.filter(f=>f.source===source&&f.target===other);
    checkShots(oldShots,oldTicks,target,source);
    const oldHits=r.hits.filter(h=>h.source===source&&h.target===target);
    assert.deepEqual(oldHits,oldTicks.map((tick,i)=>({tick,source,target,weapon:"BURSTPROBE",damage:10,hp:Math.max(0,initial-(i+1)*10)})));
    const finishShots=r.shots.filter(f=>f.source===finisher);
    if(mode==="other-kill"){
        assert.equal(finishShots.length,1);assert.deepEqual([finishShots[0].tick,finishShots[0].source,finishShots[0].target,finishShots[0].weapon],[49,finisher,target,"FINISHPROBE"]);
        assert.deepEqual(r.hits.filter(h=>h.source===finisher),[{tick:49,source:finisher,target,weapon:"FINISHPROBE",damage:60,hp:0}]);
    }else{assert.deepEqual(finishShots,[]);assert.deepEqual(r.hits.filter(h=>h.source===finisher),[]);}
    if(killed){
        const death=mode==="self-kill"?54:49;
        assert.deepEqual(r.deaths,[{tick:death,target,killer:mode==="self-kill"?source:finisher}]);
        const deathSample=r.trace.find(s=>s.tick===death+1)!;
        assert.deepEqual(deathSample.target,{hp:0,spawned:false,destroyed:true});
        // Real target removal happened while the source still had unfinished
        // burst state; the normal following task tick clears it.
        assert.equal(deathSample.weapon.burstsLeft,mode==="self-kill"?2:3);
    }else assert.deepEqual(r.deaths,[]);
    const stoppedTick=uninterrupted?149:mode==="self-kill"?56:mode==="other-kill"?51:48;
    assert.equal(r.stopped.tick,stoppedTick);checkSettled(r.stopped);
    assert.equal(r.observed.tick,uninterrupted?147:stoppedTick+100);
    assert.equal(r.observed.emitted,count);assert.equal(r.observed.impacts,count);
    assert.deepEqual(r.observed.target,{hp:killed?0:initial-count*10,spawned:!killed,destroyed:killed});
    if(uninterrupted){
        assert.equal(r.observed.activeTarget,target);
        assert.equal(r.observed.task,"AttackTask");
        // The second complete burst has ended normally, not through Stop, and
        // the still-live attack may begin a third only if we let it continue.
        assert.equal(r.observed.weapon.burstsLeft,0);
    }else{
        assert.equal(r.stopped.weapon.cooldownTicks,mode==="stop"?28:29);
        const silent=r.trace.filter(s=>s.tick>stoppedTick&&s.tick<=r.observed.tick);
        assert.equal(silent.length,100);
        for(const s of silent){checkSettled(s);assert.equal(s.emitted,count);assert.equal(s.impacts,count);assert.deepEqual(s.at,[22,22]);}
        assert.equal(r.observed.weapon.cooldownTicks,0);
    }
    assert.equal(r.moveAt,uninterrupted?stoppedTick:r.observed.tick);checkSettled(r.preMove);
    assert.equal(r.moved.tick,r.moveAt+(infantry?29:62));
    assert.deepEqual(r.preMove.at,[22,22]);assert.deepEqual(r.moved.at,[22,24]);checkSettled(r.moved);
    const moving=r.trace.filter(s=>s.tick>r.moveAt&&s.tick<=r.moved.tick);
    assert(moving.some(s=>s.task==="MoveTask"));
    for(const s of moving){checkIdle(s);assert.equal(s.emitted,count);assert.equal(s.impacts,count);}
    assert.equal(r.moved.weapon.cooldownTicks,0);assert.equal(r.nextAt,r.moved.tick);assert.equal(r.nextStart,count);
    const freshStart=r.nextAt+(infantry?0:4),nextTicks=[0,10,19,27,34].map(d=>freshStart+d);
    checkShots(newShots,nextTicks,other,source);
    assert.deepEqual(r.hits.filter(h=>h.source===source&&h.target===other),nextTicks.map((tick,i)=>({
        tick,source,target:other,weapon:"BURSTPROBE",damage:10,hp:1000-(i+1)*10})));
    assert.equal(r.fresh.tick,freshStart+35);assert.equal(r.fresh.emitted,count+5);
    assert.deepEqual(r.fresh.other,{hp:950,spawned:true,destroyed:false});
    assert.equal(r.finalStop.tick,r.fresh.tick+2);checkSettled(r.finalStop);
    assert.equal(r.after.tick,r.finalStop.tick+70);assert.equal(r.trace.length,r.after.tick);
    for(const s of r.trace.filter(s=>s.tick>r.finalStop.tick)){checkSettled(s);assert.equal(s.emitted,count+5);assert.equal(s.impacts,count+5);}
    assert.equal(r.after.weapon.cooldownTicks,0);
    assert(r.trace.every(s=>s.hp===300));
    // All input records come from the ordinary queue after actual canonical
    // issuing-house assignment, including target identity and selection.
    const expected:any[]=[];
    const order=(tick:number,actor:number,orderType:OrderType,text:string,tail:number[])=>{
        expected.push({tick,who:"Blue",type:ActionType.SelectUnits,print:`Select unit(s) [${actor}]`,bytes:[actor,0,0,0]});
        expected.push({tick,who:"Blue",type:ActionType.OrderUnits,print:text,bytes:[orderType,...tail]});
    };
    order(35,source,OrderType.Attack,"Attack order [obj: MARKER, tile: 27,22]",[4,27,0,22,0,0,target,0,0,0]);
    if(mode==="stop")order(46,source,OrderType.Stop,"Stop order ",[0]);
    if(mode==="other-stop")order(46,finisher,OrderType.Stop,"Stop order ",[0]);
    if(mode==="other-kill")order(46,finisher,OrderType.Attack,"Attack order [obj: MARKER, tile: 27,22]",[4,27,0,22,0,0,target,0,0,0]);
    if(uninterrupted)order(147,source,OrderType.Stop,"Stop order ",[0]);
    order(r.moveAt,source,OrderType.Move,"Move order [obj: <none>, tile: 22,24]",[2,22,0,24,0]);
    order(r.nextAt,source,OrderType.Attack,"Attack order [obj: OTHER, tile: 27,25]",[4,27,0,25,0,0,other,0,0,0]);
    order(r.fresh.tick,source,OrderType.Stop,"Stop order ",[0]);
    assert.deepEqual(r.records,expected);
}
export function checkInterruptedPair(c:BurstCase,a:BurstResult,b:BurstResult){
    checkInterruptedBurst(c,a);checkInterruptedBurst(c,b);assert.deepEqual(b,a);
    return a.trace.length;
}
