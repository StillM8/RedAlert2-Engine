import {expect,test} from "bun:test";
import {Replay} from "@/network/gamestate/Replay";
import {burstEffectCheckpoint} from "@/test/helpers/AuthoredBurstEffectCheckpoint";
import {authoredBaseFlh,authoredAlternateFlhs} from "@/test/helpers/NpatchAlternateFlhScenario";

test("ROF-delay burst refreshes one timed effect on actual impacts, cold resumes the order, and a precise projectile is unaffected by ScatterRadius",()=>{
    const live=burstEffectCheckpoint(),reference=burstEffectCheckpoint(undefined,false);let cold:ReturnType<typeof burstEffectCheckpoint>|undefined;
    try{
        live.shoot();reference.shoot();for(let n=0;n<20&&live.state().hp===4000;n++){live.step();reference.step();expect(live.state()).toEqual(reference.state());}
        const at=live.state();expect(at.hp).toBe(3980);expect(at.weapon.burstsLeft).toBe(4);expect(live.shots[0].cooldown).toBe(12);expect(at.weapon.cooldownTicks).toBe(11);
        expect(at.phase.external).toEqual([{name:"TimedExposure",original:16}]);expect(at.phase.times).toHaveLength(1);
        const orders=live.replay.actionRecords.length;const r=new Replay();r.unserialize(live.checkpoint());cold=burstEffectCheckpoint(r);cold.step(r.finishedTick);
        expect(cold.state()).toEqual(at);let refreshed=0,lastHp=at.hp,lastDuration=at.phase.times[0].duration;
        for(let n=0;n<83;n++){
            live.step();reference.step();cold.step();const expected=live.state();expect(cold.state()).toEqual(expected);expect(reference.state()).toEqual(expected);
            if(expected.hp<lastHp){expect(lastHp-expected.hp).toBe(20);expect(expected.phase.times).toHaveLength(1);expect(expected.phase.times[0].duration).toBeGreaterThan(lastDuration);refreshed++;}
            lastHp=expected.hp;lastDuration=expected.phase.times[0].duration;
        }
        expect(refreshed).toBeGreaterThanOrEqual(5);expect(live.replay.actionRecords.length).toBe(orders);
        const firingTicks=live.shots.map(s=>s.tick);expect(firingTicks.length).toBeGreaterThanOrEqual(6);
        expect(firingTicks.slice(1).map((tick,i)=>tick-firingTicks[i])).toEqual(Array(firingTicks.length-1).fill(12));
        expect(live.state().hp).toBeLessThan(3900);
    }finally{live.dispose();reference.dispose();cold?.dispose();}
},30000);


test("actual alternate FLH barrel origins, ROF-timed Phobos armor refresh and precision survive a cold checkpoint before burst wrap",()=>{
    const live=burstEffectCheckpoint(undefined,true,true),control=burstEffectCheckpoint(undefined,false,true);
    let cold:ReturnType<typeof burstEffectCheckpoint>|undefined;
    try{
        live.shoot();control.shoot();for(let i=0;i<90&&live.origins.length<4;i++){live.step();control.step();expect(live.state()).toEqual(control.state());}
        const at=live.state(),prior=live.origins.slice();expect(prior).toHaveLength(4);expect(at.hp).toBe(3920);
        expect(at.weapon.burstIndex).toBe(3);expect(at.weapon.burstsLeft).toBe(1);
        const r=new Replay();r.unserialize(live.checkpoint());cold=burstEffectCheckpoint(r,true,true);cold.step(r.finishedTick);
        expect(cold.state()).toEqual(at);expect(cold.origins).toEqual(prior);
        const orders=live.replay.actionRecords.length;
        for(let i=0;i<60;i++){
            live.step();control.step();cold.step();expect(cold.state()).toEqual(live.state());expect(control.state()).toEqual(live.state());
        }
        expect(live.replay.actionRecords.length).toBe(orders);expect(cold.origins).toEqual(live.origins);expect(control.origins).toEqual(live.origins);
        expect(live.origins.length).toBeGreaterThanOrEqual(9);
        expect(new Set(live.origins.slice(0,5).map(s=>s.origin.join(","))).size).toBe(5);
        expect(live.origins[0].origin).toEqual(live.origins[5].origin);
        const [f,l,h]=authoredBaseFlh.primary;
        for(const [i,s] of live.origins.entries()){
            const [af,al,ah]=authoredAlternateFlhs[i%5],angle=Math.floor(s.facing)*Math.PI/180;
            const expected=[s.source[0]+(l+al)*Math.cos(angle)-(f+af)*Math.sin(angle),s.source[1]+h+ah,s.source[2]-((l+al)*Math.sin(angle)+(f+af)*Math.cos(angle))];
            for(let axis=0;axis<3;axis++)expect(Math.abs(s.origin[axis]-expected[axis])).toBeLessThan(0.75);
        }
        expect(live.shots.slice(1).map((s,i)=>s.tick-live.shots[i].tick)).toEqual(Array(live.shots.length-1).fill(12));
        expect(live.state().phase.times).toHaveLength(1);expect(live.state().hp).toBe(4000-20*live.origins.length);
    }finally{live.dispose();control.dispose();cold?.dispose();}
},30000);
