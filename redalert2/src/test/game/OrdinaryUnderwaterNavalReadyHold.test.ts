import {expect,test} from 'bun:test';
import {runOrdinaryNavalReadyHold as run,type NavalHoldOptions} from '@/test/helpers/OrdinaryNavalReadyHold';
import {verifyNavalHold} from '@/test/helpers/OrdinaryNavalReadyHoldCases';
import {TerrainType} from '@/engine/type/TerrainType';
import {BuildStatus} from '@/game/gameobject/Building';
import {ZoneType} from '@/game/gameobject/unit/ZoneType';
import {MovementZone} from '@/game/type/MovementZone';
import {SpeedType} from '@/game/type/SpeedType';
import {LocomotorType} from '@/game/type/LocomotorType';
import {QueueStatus} from '@/game/player/production/ProductionQueue';
import {Replay} from '@/network/gamestate/Replay';

type Result=ReturnType<typeof run>;
const stock:NavalHoldOptions={edition:'none',limit:7,human:true,mode:'hold',underwater:true};
function report(r:Result,o:NavalHoldOptions) {
    // Do not omit failing transitions. Record exact real allocation/payment,
    // physical occupancy and pre/event/post queue witnesses before asserting.
    const {submarine,...rest}=r;
    console.log('UNDERWATER_PAID_AUTHORED '+JSON.stringify({opts:o,result:rest,submarine:submarine&&{
        ...submarine,hashes:submarine.hashes.filter((x:any)=>x.tick%300===0||x.tick===r.after.tick)}}));
}
function submarineShape(r:Result) {
    expect(r.submarine?.rules).toMatchObject({underwater:true,naval:true,locomotor:LocomotorType.Vehicle,
        speedType:SpeedType.Float,movementZone:MovementZone.Water});
    expect(r.after.yards.every(f=>f.status===BuildStatus.Ready)).toBe(true);
    expect(r.after.births.every(b=>b.submarine.hasTrait&&b.submarine.atBirth===false&&b.submarine.event.status===QueueStatus.Ready&&
        b.submarine.event.paid===300&&b.submarine.event.progress===1&&b.submarine.samePreHead)).toBe(true);
}
function liveSubmerged(r:Result) {
    expect(r.held.owned.length).toBeGreaterThan(0);
    expect(r.held.owned.every(o=>o.hasSubmergible&&o.submerged===true&&o.zone===ZoneType.Water)).toBe(true);
    expect(r.obstacles.disagreements).toEqual([]);
    expect(r.submarine?.probeInvariant).toBe(true);
    expect(r.submarine?.settledObstacles.length).toBe(r.held.owned.length);
    expect(r.submarine?.settledObstacles.every(w=>w.submerged&&w.checked>0&&w.open>0&&w.blocked>0&&w.disagreement.length===0)).toBe(true);
}
test('surface stock same narrow paid hold control',()=>{
    const o={...stock,underwater:false};const r=run(o);verifyNavalHold(r,o);
    expect(r.submarine).toBeUndefined();
},60_000);
test('ordinary paid underwater wide free legal Water control',()=>{
    const o={...stock,mode:'wide'} as const;const r=run(o);report(r,o);
    submarineShape(r);liveSubmerged(r);verifyNavalHold(r,o);
},60_000);
test('ordinary paid underwater blocked Water preserves actual paid head without overlapping births',()=>{
    const r=run(stock);report(r,stock);
    submarineShape(r);liveSubmerged(r);verifyNavalHold(r,stock);
},60_000);
test('ordinary paid underwater zero exterior Water berth holds paid head without off-Water fallback',()=>{
    const o={...stock,mode:'zero'} as const;const r=run(o);report(r,o);submarineShape(r);
    expect(r.submarine?.zeroProbe).toMatchObject({ready:BuildStatus.Ready,legal:null,available:true});
    expect(r.submarine?.zeroProbe?.internal).not.toBeNull();expect(r.submarine?.probeInvariant).toBe(true);
    expect(r.waterCount).toBe(4);
    expect(r.wire.slice(0,2).map(w=>w.size)).toEqual([3,7]);
    expect(r.after.built).toBe(0);expect(r.after.births).toEqual([]);expect(r.after.owned).toEqual([]);
    expect(r.held.queue.status).toBe(QueueStatus.Ready);expect(r.held.queue.size).toBe(7);
    expect(r.held.queue.items[0].creditsSpent).toBe(300);expect(r.held.credits).toBe(2700);
    expect(r.sameHeldTicket).toBe(true);expect(r.after.nextObjectId).toBe(r.initial.nextObjectId);
    const {tick:_before,...before}=r.before,{tick:_after,...after}=r.after;expect(after).toEqual(before);
},60_000);

test('ordinary paid underwater blocked ticket cancels with exactly one genuine refund and no allocation',()=>{
    const o={...stock,mode:'cancel'} as const;const r=run(o);report(r,o);
    submarineShape(r);liveSubmerged(r);verifyNavalHold(r,o);
},60_000);
test('ordinary paid underwater actual normal enemy strike opens berth and consumes same paid ticket exactly once',()=>{
    const o={...stock,mode:'open'} as const;const r=run(o);report(r,o);
    submarineShape(r);liveSubmerged(r);verifyNavalHold(r,o);
    const enemy=r.submarine?.target;
    expect(enemy).toMatchObject({id:r.lost,submerged:true,visible:true,zone:ZoneType.Water,hp:100});
    expect(r.submarine?.shots.some(s=>s.source===enemy.attacker&&s.weapon==='TestProbe')).toBe(true);
    expect(r.submarine?.hits.some(h=>h.target===enemy.id&&h.source===enemy.attacker&&h.weapon==='TestProbe'&&h.prev===100&&h.damage>0)).toBe(true);
    const next=r.afterAction.births.find(b=>b.fromHeldTicket);
    expect(next.submarine.hasTrait).toBe(true);expect(next.submarine.atBirth).toBe(false);
    expect(next.bankAtBirth).toBe(r.held.credits);
    expect(next.submarine.pre).toMatchObject({status:QueueStatus.Ready,size:3,paid:300,progress:1,bank:1500,nextId:next.id,legal:next.at});
    expect(next.submarine.event.nextId).toBe(next.id+1);expect(next.submarine.post.size).toBe(2);
    expect(r.after.owned.find(o=>o.id===next.id)?.submerged).toBe(true);
    const again=run(o);expect(again).toEqual(r);
    const playback=new Replay();playback.unserialize(r.submarine!.replayWire);
    expect(playback.worldState).toBeUndefined();expect(playback.extensionState).toBeUndefined();
    expect(playback.hashCheckpoints.length).toBeGreaterThanOrEqual(2);
    expect(playback.finishedTick).toBe(r.after.tick);
    const viewed=run(o,playback);report(viewed,o);
    expect(viewed).toEqual(r);expect(playback.serialize()).toBe(r.submarine!.replayWire);
},60_000);
test('ordinary paid underwater controlled AI-owned queue retains same paid hold; autonomous ship choices unchanged',()=>{
    const o={...stock,human:false,limit:-7} as const;const r=run(o);report(r,o);
    submarineShape(r);liveSubmerged(r);verifyNavalHold(r,o);expect(r.autonomousShipOrders).toEqual([]);
},60_000);
