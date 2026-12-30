import {expect,test} from 'bun:test';
import {runOrdinaryNavalReadyHold as run,type NavalHoldOptions} from '@/test/helpers/OrdinaryNavalReadyHold';
import {verifyNavalHold} from '@/test/helpers/OrdinaryNavalReadyHoldCases';
import {BuildStatus} from '@/game/gameobject/Building';
import {QueueStatus} from '@/game/player/production/ProductionQueue';
import {LocomotorType} from '@/game/type/LocomotorType';
import {SpeedType} from '@/game/type/SpeedType';
import {MovementZone} from '@/game/type/MovementZone';
import {ZoneType} from '@/game/gameobject/unit/ZoneType';
import {Replay} from '@/network/gamestate/Replay';

type Result=ReturnType<typeof run>;
const base:NavalHoldOptions={edition:'none',limit:7,human:true,mode:'hold',shipLocomotor:true};
function report(r:Result,o:NavalHoldOptions){
    const {submarine,...rest}=r;
    // Keep the genuine pre/event/post witnesses even on a red test; no fake
    // object allocation, payment, terrain, visibility or forced state.
    console.log('PAID_SHIP_LOCOMOTOR_AUTHORED '+JSON.stringify({opts:o,result:rest,placement:submarine&&{
        ...submarine,hashes:submarine.hashes.filter((x:any)=>x.tick%300===0||x.tick===r.after.tick)}}));
}
function parsed(r:Result,o:NavalHoldOptions){
    expect(r.submarine?.rules).toMatchObject({naval:true,underwater:o.underwater??false,
        locomotor:LocomotorType.Ship,locomotorClsId:'{2BEA74E1-7CCA-11d3-BE14-00104B62A16C}',
        speedType:SpeedType.Float,movementZone:MovementZone.Water,organic:false,spawns:''});
    expect(r.initial.credits).toBe(3000);
    expect(r.initial.yards.every(f=>f.status===BuildStatus.Ready)).toBe(true);
    expect(r.wire.slice(0,2).map(w=>w.size)).toEqual([3,7]);
    expect(r.after.births.every(b=>b.submarine.zone===ZoneType.Water&&b.submarine.hasTrait===!!o.underwater&&
        b.submarine.event.status===QueueStatus.Ready&&b.submarine.event.paid===300&&
        b.submarine.event.progress===1&&b.submarine.samePreHead)).toBe(true);
    expect(r.submarine?.probeInvariant).toBe(true);
    expect(r.obstacles.disagreements).toEqual([]);
    expect(r.submarine?.settledObstacles.length).toBe(r.held.owned.length);
    expect(r.submarine?.settledObstacles.every(w=>w.submerged===(o.underwater?true:null)&&w.checked>0&&w.open>0&&w.blocked>0&&w.disagreement.length===0)).toBe(true);
}
for(const underwater of [false,true]){
    const shape=underwater?'underwater':'surface';
    test(`ordinary paid Ship-locomotor ${shape} wide free legal Water control`,()=>{
        const o={...base,underwater,mode:'wide'} as const,r=run(o);report(r,o);parsed(r,o);verifyNavalHold(r,o);
        if(underwater)expect(r.after.owned.every(u=>u.hasSubmergible&&u.submerged)).toBe(true);
    },60_000);
    test(`ordinary paid Ship-locomotor ${shape} blocked Water preserves exact paid Ready ticket without overlapping births`,()=>{
        const o={...base,underwater} as const,r=run(o);report(r,o);parsed(r,o);
        expect(r.after.births.filter(b=>b.obstacleIds.length||b.passableSpeed<=0)).toEqual([]);
        verifyNavalHold(r,o);
        if(underwater)expect(r.held.owned.every(u=>u.hasSubmergible&&u.submerged)).toBe(true);
    },60_000);
    test(`ordinary paid Ship-locomotor ${shape} zero exterior berth preserves paid Ready head without off-Water birth`,()=>{
        const o={...base,underwater,mode:'zero'} as const,r=run(o);report(r,o);parsed(r,o);
        expect(r.submarine?.zeroProbe).toMatchObject({ready:BuildStatus.Ready,legal:null,available:true});
        expect(r.submarine?.zeroProbe?.internal).not.toBeNull();expect(r.waterCount).toBe(4);
        expect(r.after.births).toEqual([]);expect(r.after.owned).toEqual([]);expect(r.after.built).toBe(0);
        expect(r.after.nextObjectId).toBe(r.initial.nextObjectId);
        expect(r.held.queue.status).toBe(QueueStatus.Ready);expect(r.held.queue.size).toBe(7);
        expect(r.held.queue.items[0].creditsSpent).toBe(300);expect(r.held.queue.items[0].progress).toBe(1);
        expect(r.held.credits).toBe(2700);expect(r.sameHeldTicket).toBe(true);
        const {tick:_b,...before}=r.before,{tick:_a,...after}=r.after;expect(after).toEqual(before);
    },60_000);
    test(`ordinary paid Ship-locomotor ${shape} Ready cancellation refunds exact prepaid head without allocation`,()=>{
        const o={...base,underwater,mode:'cancel'} as const,r=run(o);report(r,o);parsed(r,o);verifyNavalHold(r,o);
    },60_000);
    test(`ordinary paid Ship-locomotor ${shape} actual visible hostile loss reopens same paid head once; record-only replay`,()=>{
        const o={...base,underwater,mode:'open'} as const,r=run(o);report(r,o);parsed(r,o);verifyNavalHold(r,o);
        const enemy=r.submarine?.target;
        expect(enemy).toMatchObject({id:r.lost,submerged:underwater?true:null,visible:true,zone:ZoneType.Water,hp:100});
        expect(r.submarine?.shots.some(s=>s.source===enemy.attacker&&s.weapon==='TestProbe')).toBe(true);
        expect(r.submarine?.hits.some(h=>h.target===enemy.id&&h.source===enemy.attacker&&h.weapon==='TestProbe'&&h.prev===100&&h.damage>0)).toBe(true);
        const next=r.afterAction.births.find(b=>b.fromHeldTicket);
        expect(next.submarine.pre).toMatchObject({status:QueueStatus.Ready,size:3,paid:300,progress:1,bank:1500,nextId:next.id,legal:next.at});
        expect(next.submarine.event.nextId).toBe(next.id+1);expect(next.submarine.post.size).toBe(2);
        expect(next.bankAtBirth).toBe(r.held.credits);expect(next.submarine.hasTrait).toBe(underwater);
        if(underwater)expect(r.after.owned.find(u=>u.id===next.id)?.submerged).toBe(true);
        const again=run(o);expect(again).toEqual(r);
        const playback=new Replay();playback.unserialize(r.submarine!.replayWire);
        expect(playback.worldState).toBeUndefined();expect(playback.extensionState).toBeUndefined();
        expect(playback.hashCheckpoints.length).toBeGreaterThanOrEqual(2);expect(playback.finishedTick).toBe(r.after.tick);
        const viewed=run(o,playback);report(viewed,o);expect(viewed).toEqual(r);expect(playback.serialize()).toBe(r.submarine!.replayWire);
    },60_000);
}

for(const underwater of [false,true])test("ordinary manually committed Ship-locomotor AI-owned paid hold, signed history and no discretionary naval orders: "+underwater,()=>{
    const o={...base,underwater,human:false,limit:-7} as const,r=run(o);report(r,o);parsed(r,o);verifyNavalHold(r,o);
    expect(r.autonomousShipOrders).toEqual([]);expect(r.held.history).toBe(4);
},60_000);
