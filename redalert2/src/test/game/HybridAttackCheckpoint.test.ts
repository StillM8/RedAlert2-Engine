import {expect,test} from "bun:test";
import {hybridAttackCheckpoint} from "@/test/helpers/AuthoredHybridAttackCheckpoint";
import {Replay} from "@/network/gamestate/Replay";

test("one shield burst, zero-ammo fallback and reload survive a cold save without another attack order",()=>{
    const live=hybridAttackCheckpoint();let cold:ReturnType<typeof hybridAttackCheckpoint>|undefined;
    try {
        expect(live.state()).toMatchObject({bodyHp:200,shieldHp:30,ammo:3});
        live.shoot();
        for(let i=0;i<20&&live.state().shieldHp===30;i++)live.step();
        const atSave=live.state();
        expect(atSave).toMatchObject({bodyHp:200,shieldHp:20,ammo:2,weapon:"CheckpointShieldShot",
            task:{type:"attack",weapon:{owner:live.host.id,slot:0,name:"CheckpointShieldShot"},target:{object:live.depot.id}}});
        expect(atSave.primary.burstsLeft).toBe(2);
        expect(live.replay.actionRecords.length).toBeGreaterThan(0);
        const recordedOrders=live.replay.actionRecords.length;
        const saved=new Replay();saved.unserialize(live.checkpoint());cold=hybridAttackCheckpoint(saved);cold.step(saved.finishedTick);
        expect(cold.state()).toEqual(atSave);
        let drained=false,bodyHit=false,reloaded=false;
        for(let n=0;n<145;n++) {
            live.step();cold.step();const expected=live.state();
            expect(cold.state()).toEqual(expected);
            if(expected.shieldHp===0&&expected.ammo===0)drained=true;
            if(expected.bodyHp<200){expect(expected.shieldHp).toBe(0);bodyHit=true;expect(expected.weapon).toBe("CheckpointHullShot");}
            if(drained&&expected.ammo===3&&bodyHit)reloaded=true;
        }
        expect(drained).toBe(true);expect(bodyHit).toBe(true);expect(reloaded).toBe(true);
        expect(live.replay.actionRecords.length).toBe(recordedOrders);
        expect(live.state().bodyHp).toBeLessThan(193);
        expect(live.state().bodyHp).toBeGreaterThan(0);
    } finally{live.dispose();cold?.dispose();}
},30000);
